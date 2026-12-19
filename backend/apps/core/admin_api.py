"""
Obscured Superuser-Only Custom Admin CRM Backend Engine.
Drives full Django Admin parity via django.contrib.admin.site._registry metadata:
- Sequential grouped schema + django_admin_log Recent Actions
- Changelist search, sorting, facet filters, date-hierarchy, Quick Edit, CSV/JSON export
- Full Add/Change forms with nested inlines and per-object History timeline
- NestedObjects cascade-deletion tree preview and bulk actions
- Specialized Booking Conflict Accept/Cancel, Notification Bell, Skill Batch Add, and Password Reset
"""

import csv
import datetime
import json
from io import StringIO

from django.contrib import admin
from django.contrib.admin.models import ADDITION, CHANGE, DELETION, LogEntry
from django.contrib.admin.utils import NestedObjects
from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.models import Permission
from django.contrib.auth.password_validation import validate_password
from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import FieldDoesNotExist, ValidationError
from django.db import router, transaction
from django.db.models import FileField, ForeignKey, ImageField, ManyToManyField, Q
from django.db.models.fields.files import FieldFile
from django.http import HttpResponse
from django.middleware.csrf import get_token
from django.utils import timezone
from django.utils.dateparse import parse_date, parse_datetime, parse_time
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.admin_mixins import APP_MODEL_ORDERS, SingletonAdminMixin, log_admin_action
from apps.common.validators import validate_document_file, validate_image_file
from apps.common.authentication import clear_jwt_cookies, decrypt_cookie_token, revoke_user_refresh_tokens, set_jwt_cookies
from apps.common.email_utils import dispatch_email
from apps.common.models import SingletonModel
from apps.common.permissions import IsStrictSuperuser
from apps.common.sanitizers import sanitize_plain_text
from apps.common.throttles import AuthRateThrottle

from .models import (
    ContactMessage,
    CoreSiteSettings,
    ProjectTechnology,
    Review,
    ServiceBooking,
    SiteVisitorTrack,
    SkillCategory,
    SkillItem,
)

User = get_user_model()

MANAGED_APPS = {'core', 'blog', 'lms', 'auth'}
REDACTED_MODEL_FIELDS = {'password', 'otp_code_hash', 'password_hash', 'code_hash'}


def _get_registered_entry(app_label: str, model_name: str):
    """Look up a registered Django Model & ModelAdmin safely inside managed business apps."""
    if app_label not in MANAGED_APPS:
        return None, None
    for model, model_admin in admin.site._registry.items():
        if model._meta.app_label == app_label and model._meta.model_name == model_name.lower():
            return model, model_admin
    return None, None


def _field_type_label(field) -> str:
    if isinstance(field, ManyToManyField):
        return 'many_to_many'
    if isinstance(field, ForeignKey):
        return 'foreign_key'
    if isinstance(field, ImageField):
        return 'image'
    internal = field.get_internal_type()
    mapping = {
        'BooleanField': 'boolean',
        'NullBooleanField': 'boolean',
        'DateField': 'date',
        'DateTimeField': 'datetime',
        'TimeField': 'time',
        'IntegerField': 'integer',
        'PositiveIntegerField': 'integer',
        'PositiveSmallIntegerField': 'integer',
        'BigIntegerField': 'integer',
        'DecimalField': 'decimal',
        'FloatField': 'decimal',
        'TextField': 'text',
        'JSONField': 'json',
        'EmailField': 'email',
        'URLField': 'url',
        'SlugField': 'slug',
        'FileField': 'file',
        'UUIDField': 'uuid',
    }
    return mapping.get(internal, 'string')


def _serialize_field_value(obj, field, request=None):
    val = getattr(obj, field.name, None)
    if val is None:
        return None
    if isinstance(field, ForeignKey):
        related = getattr(obj, field.name, None)
        return {'id': related.pk, 'label': str(related)} if related else None
    if isinstance(field, ManyToManyField):
        return [{'id': item.pk, 'label': str(item)} for item in val.all()]
    if isinstance(val, FieldFile):
        if not val.name:
            return None
        return request.build_absolute_uri(val.url) if request else val.url
    if isinstance(val, (datetime.datetime, datetime.date, datetime.time)):
        return val.isoformat()
    return val


def _serialize_object(obj, model, model_admin, request=None, include_inlines: bool = False) -> dict:
    data = {'id': obj.pk, '__str__': str(obj)}
    readonly = set(getattr(model_admin, 'readonly_fields', ()))
    for field in model._meta.fields:
        if field.name in REDACTED_MODEL_FIELDS:
            continue
        data[field.name] = _serialize_field_value(obj, field, request=request)
    for m2m in model._meta.many_to_many:
        if m2m.name in REDACTED_MODEL_FIELDS:
            continue
        data[m2m.name] = _serialize_field_value(obj, m2m, request=request)

    if model is ServiceBooking:
        data['conflict_count'] = obj.get_conflicting_bookings().count()
    if model is SiteVisitorTrack:
        data['user_email'] = obj.user.email if obj.user_id else None
    if model._meta.app_label == 'lms' and model._meta.model_name == 'promocode':
        from apps.lms.services import compute_course_pricing

        if getattr(obj, 'course_id', None):
            pricing = compute_course_pricing(obj.course, promo=obj)
            data['course_fee_display'] = f'{pricing["currency"]} {pricing["base_fee"]}'
            data['final_fee_display'] = f'{pricing["currency"]} {pricing["final_after_promo"]}'
        else:
            data['course_fee_display'] = 'All Paid Courses'
            data['final_fee_display'] = f'-{obj.discount_percentage}%'

    if include_inlines:
        inlines_data = {}
        for inline_cls in getattr(model_admin, 'inlines', []):
            inline_model = inline_cls.model
            fk_name = inline_cls.fk_name
            if not fk_name:
                for f in inline_model._meta.fields:
                    if isinstance(f, ForeignKey) and f.related_model == model:
                        fk_name = f.name
                        break
            if not fk_name:
                continue
            qs = inline_model.objects.filter(**{fk_name: obj})
            inline_rows = []
            for row in qs:
                row_dict = {'id': row.pk, '__str__': str(row)}
                for inf in inline_model._meta.fields:
                    if inf.name == fk_name or inf.name in REDACTED_MODEL_FIELDS:
                        continue
                    row_dict[inf.name] = _serialize_field_value(row, inf, request=request)
                inline_rows.append(row_dict)
            inlines_data[inline_model._meta.model_name] = inline_rows
        data['_inlines'] = inlines_data
        data['_readonly'] = list(readonly)
    return data


def _describe_fields(model, model_admin, exclude_fk_to=None) -> list[dict]:
    readonly = set(getattr(model_admin, 'readonly_fields', ()))
    descriptors = []
    if model._meta.app_label == 'lms' and model._meta.model_name == 'accesscode':
        descriptors.append({
            'name': 'raw_code_input',
            'label': 'Raw Access Code',
            'type': 'string',
            'required': False,
            'read_only': False,
            'max_length': 64,
            'help_text': 'Enter raw unlock code (HMAC-SHA256 hashed on save). Leave blank when editing to preserve existing code.',
            'choices': None,
        })
    for field in list(model._meta.fields) + list(model._meta.many_to_many):
        if field.name in ('id', exclude_fk_to) or field.name in REDACTED_MODEL_FIELDS:
            continue
        is_m2m = isinstance(field, ManyToManyField)
        is_fk = isinstance(field, ForeignKey)
        auto_now = getattr(field, 'auto_now', False) or getattr(field, 'auto_now_add', False)
        is_ro = field.name in readonly or not getattr(field, 'editable', True) or auto_now
        entry = {
            'name': field.name,
            'label': str(getattr(field, 'verbose_name', field.name)).title(),
            'type': _field_type_label(field),
            'required': not getattr(field, 'blank', False) and not getattr(field, 'null', False) and not is_ro and not is_m2m,
            'read_only': is_ro,
            'max_length': getattr(field, 'max_length', None),
            'help_text': str(getattr(field, 'help_text', '') or ''),
            'choices': [{'value': k, 'label': str(v)} for k, v in field.choices] if getattr(field, 'choices', None) else None,
        }
        if (is_fk or is_m2m) and field.related_model:
            entry['related_target'] = f'{field.related_model._meta.app_label}/{field.related_model._meta.model_name}'
        descriptors.append(entry)
    return descriptors


def _coerce_value(field, raw_val):
    if raw_val == '' and getattr(field, 'null', False):
        return None
    ftype = _field_type_label(field)
    if ftype == 'boolean':
        if isinstance(raw_val, bool):
            return raw_val
        return str(raw_val).lower() in ('true', '1', 'yes', 'on')
    if ftype == 'integer':
        if raw_val in ('', None):
            return None if field.null else 0
        return int(raw_val)
    if ftype == 'decimal':
        from decimal import Decimal

        if raw_val in ('', None):
            return None if field.null else Decimal('0.00')
        return Decimal(str(raw_val))
    if ftype == 'date' and isinstance(raw_val, str):
        return parse_date(raw_val) if raw_val else None
    if ftype == 'datetime' and isinstance(raw_val, str):
        return parse_datetime(raw_val) if raw_val else None
    if ftype == 'time' and isinstance(raw_val, str):
        return parse_time(raw_val) if raw_val else None
    if ftype == 'json' and isinstance(raw_val, str):
        return json.loads(raw_val or '{}')
    if isinstance(field, ForeignKey):
        if isinstance(raw_val, dict):
            return raw_val.get('id')
        return raw_val or None
    return raw_val


def _save_object_from_payload(model, model_admin, instance, data: dict, files, user, is_create: bool):
    readonly = set(getattr(model_admin, 'readonly_fields', ()))
    for field in model._meta.fields:
        if field.name in ('id',) or field.name in readonly or field.name in REDACTED_MODEL_FIELDS:
            continue
        if not getattr(field, 'editable', True):
            continue
        if field.name in files:
            uploaded = files[field.name]
            try:
                if isinstance(field, ImageField):
                    validate_image_file(uploaded)
                elif isinstance(field, FileField):
                    validate_document_file(uploaded)
            except ValidationError as exc:
                raise ValidationError({field.name: exc.messages})
            setattr(instance, field.name, uploaded)
            continue
        if field.name not in data:
            continue
        raw_val = data.get(field.name)
        coerced = _coerce_value(field, raw_val)
        if isinstance(field, ForeignKey):
            setattr(instance, f'{field.name}_id', coerced)
        else:
            setattr(instance, field.name, coerced)

    if hasattr(instance, 'created_by') and is_create and not getattr(instance, 'created_by_id', None):
        instance.created_by = user
    if hasattr(instance, 'updated_by'):
        instance.updated_by = user

    if model._meta.app_label == 'core' and model._meta.model_name == 'project':
        if is_create and not getattr(instance, 'settings_id', None):
            instance.settings = CoreSiteSettings.get_solo()
        for link_attr in ('live_link', 'repo_link'):
            raw_link = str(getattr(instance, link_attr, '') or '').strip()
            if raw_link and not raw_link.startswith(('http://', 'https://')):
                setattr(instance, link_attr, f'https://{raw_link}')

    if model._meta.app_label == 'blog' and model._meta.model_name == 'blogpost':
        if is_create and not getattr(instance, 'author_id', None):
            instance.author = user

    if model._meta.app_label == 'lms' and model._meta.model_name == 'accesscode':
        from apps.lms.models import hash_access_code

        raw_code_input = str(data.get('raw_code_input', '') or '').strip()
        if raw_code_input:
            cleaned_code = raw_code_input.upper()
            instance.code_hash = hash_access_code(cleaned_code)
            instance.code_hint = f'****{cleaned_code[-4:]}' if len(cleaned_code) >= 4 else '****'
        elif is_create and not getattr(instance, 'code_hash', ''):
            raise ValidationError({'raw_code_input': ['Enter a raw access code to create this access code.']})

    instance.full_clean()
    instance.save()

    for m2m in model._meta.many_to_many:
        if m2m.name in data and hasattr(m2m.remote_field, 'through') and m2m.remote_field.through._meta.auto_created:
            ids = data.get(m2m.name) or []
            getattr(instance, m2m.name).set(ids)
        elif (
            m2m.name == 'tags'
            and m2m.name in data
            and model._meta.app_label == 'blog'
            and model._meta.model_name == 'blogpost'
        ):
            from apps.blog.models import BlogPostTag

            ids = [int(i) for i in (data.get('tags') or []) if str(i).isdigit()]
            BlogPostTag.objects.filter(post=instance).exclude(tag_id__in=ids).delete()
            existing_tag_ids = set(
                BlogPostTag.objects.filter(post=instance).values_list('tag_id', flat=True)
            )
            for tid in ids:
                if tid not in existing_tag_ids:
                    BlogPostTag.objects.create(post=instance, tag_id=tid)
        elif (
            m2m.name == 'technologies'
            and m2m.name in data
            and model._meta.app_label == 'core'
            and model._meta.model_name == 'project'
        ):
            ids = [int(i) for i in (data.get('technologies') or []) if str(i).isdigit()]
            ProjectTechnology.objects.filter(project=instance).exclude(technology_id__in=ids).delete()
            existing_tech_ids = set(
                ProjectTechnology.objects.filter(project=instance).values_list('technology_id', flat=True)
            )
            for tid in ids:
                if tid not in existing_tech_ids:
                    ProjectTechnology.objects.create(project=instance, technology_id=tid)

    # Save nested inline updates if provided
    inlines_payload = data.get('_inlines')
    if isinstance(inlines_payload, str):
        inlines_payload = json.loads(inlines_payload or '{}')
    if isinstance(inlines_payload, dict):
        for inline_cls in getattr(model_admin, 'inlines', []):
            inline_model = inline_cls.model
            mname = inline_model._meta.model_name
            if mname not in inlines_payload:
                continue
            fk_name = inline_cls.fk_name
            if not fk_name:
                for f in inline_model._meta.fields:
                    if isinstance(f, ForeignKey) and f.related_model == model:
                        fk_name = f.name
                        break
            if not fk_name:
                continue

            rows = inlines_payload.get(mname) or []
            kept_ids = []
            for row_idx, row_data in enumerate(rows):
                if row_data.get('_delete'):
                    if row_data.get('id'):
                        inline_model.objects.filter(pk=row_data['id'], **{fk_name: instance}).delete()
                    continue
                row_id = row_data.get('id')
                child = inline_model.objects.filter(pk=row_id, **{fk_name: instance}).first() if row_id else inline_model()
                if not child:
                    child = inline_model()
                setattr(child, fk_name, instance)
                for inf in inline_model._meta.fields:
                    if inf.name in ('id', fk_name) or not getattr(inf, 'editable', True) or inf.name in REDACTED_MODEL_FIELDS:
                        continue
                    inline_file_key = f'__inline_{mname}_{row_idx}_{inf.name}'
                    if inline_file_key in files:
                        uploaded = files[inline_file_key]
                        try:
                            if isinstance(inf, ImageField):
                                validate_image_file(uploaded)
                            elif isinstance(inf, FileField):
                                validate_document_file(uploaded)
                        except ValidationError as exc:
                            raise ValidationError({f'{mname}.{inf.name}': exc.messages})
                        setattr(child, inf.name, uploaded)
                        continue
                    if inf.name in row_data:
                        val = _coerce_value(inf, row_data[inf.name])
                        if isinstance(inf, ForeignKey):
                            setattr(child, f'{inf.name}_id', val)
                        else:
                            setattr(child, inf.name, val)
                child.full_clean()
                child.save()
                kept_ids.append(child.pk)


def _collect_cascade_tree(objects) -> list[dict]:
    """Mirror Django Admin's NestedObjects deletion summary safely."""
    collector = NestedObjects(using=router.db_for_write(objects[0].__class__))
    collector.collect(objects)

    def _flatten(node):
        summary = []
        for item in node:
            if isinstance(item, list):
                summary.extend(_flatten(item))
            else:
                summary.append({
                    'app_label': item._meta.app_label,
                    'model': item._meta.model_name,
                    'verbose_name': str(item._meta.verbose_name),
                    'id': item.pk,
                    'label': str(item),
                })
        return summary

    return _flatten(collector.nested())


class SuperuserAdminLoginView(APIView):
    """Dedicated hidden superuser authentication endpoint for Custom Admin CRM."""

    permission_classes = [AllowAny]
    throttle_classes = [AuthRateThrottle]

    def post(self, request):
        identifier = str(request.data.get('identifier', '')).strip()
        password = str(request.data.get('password', ''))
        user = authenticate(request=request, username=identifier, password=password)
        if not user or not user.is_active:
            return Response({'detail': 'Invalid administrator credentials.'}, status=status.HTTP_401_UNAUTHORIZED)
        if not (user.is_superuser and user.is_staff):
            return Response({'detail': 'Superuser clearance required.'}, status=status.HTTP_403_FORBIDDEN)

        user.last_login = timezone.now()
        user.save(update_fields=['last_login'])

        response = Response(
            {
                'detail': 'Administrator session authenticated.',
                'admin_user': {
                    'id': user.pk,
                    'username': user.username,
                    'email': user.email,
                    'is_superuser': True,
                },
            },
            status=status.HTTP_200_OK,
        )
        set_jwt_cookies(response, user)
        get_token(request)
        return response


class SuperuserSessionVerifyView(APIView):
    """Confirms active superuser JWT session without leaking admin details to non-superusers."""

    permission_classes = [IsStrictSuperuser]

    def get(self, request):
        return Response(
            {
                'authenticated': True,
                'admin_user': {
                    'id': request.user.pk,
                    'username': request.user.username,
                    'email': request.user.email,
                },
            },
            status=status.HTTP_200_OK,
        )


class SuperuserAdminLogoutView(APIView):
    """Clears superuser HttpOnly JWT cookies cleanly for Custom Admin CRM."""

    permission_classes = [AllowAny]

    def post(self, request):
        from rest_framework_simplejwt.exceptions import TokenError
        from rest_framework_simplejwt.tokens import RefreshToken

        refresh_raw = request.COOKIES.get('pv2_refresh')
        decrypted_refresh = decrypt_cookie_token(refresh_raw)
        if decrypted_refresh:
            try:
                RefreshToken(decrypted_refresh).blacklist()
            except (TokenError, AttributeError):
                pass
        response = Response({'detail': 'Administrator signed out cleanly.'}, status=status.HTTP_200_OK)
        clear_jwt_cookies(response)
        return response


def _build_filter_specs(model, model_admin) -> list[dict]:
    """Generate facet filter dropdown options from Django ModelAdmin list_filter."""
    specs = []
    for raw_filter in getattr(model_admin, 'list_filter', ()):
        if not isinstance(raw_filter, str) or '__' in raw_filter:
            continue
        try:
            field = model._meta.get_field(raw_filter)
        except FieldDoesNotExist:
            continue
        ftype = _field_type_label(field)
        options = []
        if getattr(field, 'choices', None):
            options = [{'value': str(v), 'label': str(lbl)} for v, lbl in field.choices]
        elif ftype == 'boolean':
            options = [{'value': 'true', 'label': 'Yes'}, {'value': 'false', 'label': 'No'}]
        elif isinstance(field, ForeignKey):
            rel_qs = field.related_model.objects.all()[:50]
            options = [{'value': str(item.pk), 'label': str(item)} for item in rel_qs]
        if options:
            specs.append({
                'name': field.name,
                'label': str(getattr(field, 'verbose_name', field.name)).title(),
                'type': ftype,
                'options': options,
            })
    return specs


class AdminSchemaIndexView(APIView):
    """Returns sequential Django Admin model schemas, record counts, and Recent Actions."""

    permission_classes = [IsStrictSuperuser]

    def get(self, request):
        groups = {}
        for model, model_admin in admin.site._registry.items():
            app_label = model._meta.app_label
            if app_label not in MANAGED_APPS:
                continue

            is_singleton = issubclass(model, SingletonModel) or isinstance(model_admin, SingletonAdminMixin)
            inlines_meta = []
            for inline_cls in getattr(model_admin, 'inlines', []):
                infk = inline_cls.fk_name
                if not infk:
                    for f in inline_cls.model._meta.fields:
                        if isinstance(f, ForeignKey) and f.related_model == model:
                            infk = f.name
                            break
                inlines_meta.append({
                    'model_name': inline_cls.model._meta.model_name,
                    'verbose_name_plural': str(inline_cls.model._meta.verbose_name_plural),
                    'fk_name': infk,
                    'fields': _describe_fields(inline_cls.model, inline_cls, exclude_fk_to=infk),
                })

            model_meta = {
                'app_label': app_label,
                'model_name': model._meta.model_name,
                'object_name': model.__name__,
                'verbose_name': str(model._meta.verbose_name),
                'verbose_name_plural': str(model._meta.verbose_name_plural),
                'count': model.objects.count(),
                'is_singleton': is_singleton,
                'list_display': list(getattr(model_admin, 'list_display', ())),
                'list_editable': list(getattr(model_admin, 'list_editable', ())),
                'search_fields': list(getattr(model_admin, 'search_fields', ())),
                'list_filter': [str(f) for f in getattr(model_admin, 'list_filter', ())],
                'filter_specs': _build_filter_specs(model, model_admin),
                'date_hierarchy': getattr(model_admin, 'date_hierarchy', None),
                'fields': _describe_fields(model, model_admin),
                'inlines': inlines_meta,
                'actions': [
                    a if isinstance(a, str) else getattr(a, '__name__', '')
                    for a in getattr(model_admin, 'actions', ())
                ],
                'sort_order': APP_MODEL_ORDERS.get(app_label, {}).get(model.__name__, 999),
            }
            groups.setdefault(app_label, []).append(model_meta)

        for app_label, items in groups.items():
            items.sort(key=lambda x: x['sort_order'])

        return Response({'apps': groups, 'recent_actions': []}, status=status.HTTP_200_OK)


class AdminActivityHistoryView(APIView):
    """On-demand filtered Activity History lookup scoped by date range, topic/app/model, and action type."""

    permission_classes = [IsStrictSuperuser]

    def get(self, request):
        from datetime import date as dt_date

        qs = LogEntry.objects.select_related('user', 'content_type').order_by('-action_time')

        date_from_raw = str(request.query_params.get('date_from', '')).strip()
        date_to_raw = str(request.query_params.get('date_to', '')).strip()
        topic = str(request.query_params.get('topic', '')).strip().lower()
        action_raw = str(request.query_params.get('action', '')).strip()
        q = str(request.query_params.get('q', '')).strip()

        if date_from_raw:
            try:
                parsed_from = dt_date.fromisoformat(date_from_raw)
                qs = qs.filter(action_time__date__gte=parsed_from)
            except ValueError:
                return Response({'detail': 'Invalid date_from format. Expected YYYY-MM-DD.'}, status=status.HTTP_400_BAD_REQUEST)

        if date_to_raw:
            try:
                parsed_to = dt_date.fromisoformat(date_to_raw)
                qs = qs.filter(action_time__date__lte=parsed_to)
            except ValueError:
                return Response({'detail': 'Invalid date_to format. Expected YYYY-MM-DD.'}, status=status.HTTP_400_BAD_REQUEST)

        if topic and topic != 'all':
            if '.' in topic:
                app_part, model_part = topic.split('.', 1)
                qs = qs.filter(content_type__app_label=app_part, content_type__model=model_part)
            elif topic == 'core':
                qs = qs.filter(content_type__app_label__in=['core', 'auth'])
            else:
                qs = qs.filter(content_type__app_label=topic)

        if action_raw in {'1', '2', '3'}:
            qs = qs.filter(action_flag=int(action_raw))

        if q:
            qs = qs.filter(Q(object_repr__icontains=q) | Q(change_message__icontains=q))

        try:
            page = max(1, int(request.query_params.get('page', 1)))
        except (TypeError, ValueError):
            page = 1
        try:
            page_size = min(100, max(1, int(request.query_params.get('page_size', 25))))
        except (TypeError, ValueError):
            page_size = 25

        total_count = qs.count()
        offset = (page - 1) * page_size
        entries = qs[offset:offset + page_size]

        results = [
            {
                'id': entry.pk,
                'action_time': entry.action_time.isoformat(),
                'user': entry.user.email if entry.user_id else '',
                'action_flag': entry.action_flag,
                'action_label': 'Addition' if entry.action_flag == ADDITION else 'Change' if entry.action_flag == CHANGE else 'Deletion',
                'model': f'{entry.content_type.app_label}.{entry.content_type.model}',
                'object_id': entry.object_id,
                'object_repr': entry.object_repr,
                'change_message': entry.change_message,
            }
            for entry in entries
        ]

        return Response(
            {'count': total_count, 'page': page, 'page_size': page_size, 'results': results},
            status=status.HTTP_200_OK,
        )


class AdminModelListCreateView(APIView):
    """Generic DRY Django Admin Changelist + Add handler with filters, search, sorting, and CSV/JSON export."""

    permission_classes = [IsStrictSuperuser]

    def get(self, request, app_label: str, model_name: str):
        model, model_admin = _get_registered_entry(app_label, model_name)
        if not model:
            return Response({'detail': 'Model not found.'}, status=status.HTTP_404_NOT_FOUND)

        qs = model.objects.all()

        # Search query
        q = request.query_params.get('q', '').strip()
        search_fields = getattr(model_admin, 'search_fields', ())
        if q and search_fields:
            query_obj = Q()
            for sf in search_fields:
                clean_sf = sf.lstrip('^=@')
                query_obj |= Q(**{f'{clean_sf}__icontains': q})
            qs = qs.filter(query_obj)

        # Facet list_filter params
        for filter_field in getattr(model_admin, 'list_filter', ()):
            fname = filter_field if isinstance(filter_field, str) else None
            if fname and fname in request.query_params:
                raw_fval = request.query_params.get(fname, '').strip()
                if raw_fval != '':
                    try:
                        field_obj = model._meta.get_field(fname)
                    except FieldDoesNotExist:
                        continue
                    if raw_fval.lower() in ('true', 'false'):
                        qs = qs.filter(**{fname: raw_fval.lower() == 'true'})
                    elif isinstance(field_obj, ForeignKey) or field_obj.get_internal_type() in (
                        'IntegerField', 'PositiveIntegerField', 'PositiveSmallIntegerField', 'BigIntegerField', 'AutoField',
                    ):
                        if not raw_fval.lstrip('-').isdigit():
                            return Response({'detail': f'Invalid numeric filter for {fname}.'}, status=status.HTTP_400_BAD_REQUEST)
                        qs = qs.filter(**{fname: int(raw_fval)})
                    else:
                        qs = qs.filter(**{fname: raw_fval})

        # Date hierarchy drill-down
        dh_field = getattr(model_admin, 'date_hierarchy', None)
        if dh_field:
            year = request.query_params.get('year')
            month = request.query_params.get('month')
            day = request.query_params.get('day')
            if year and year.isdigit():
                qs = qs.filter(**{f'{dh_field}__year': int(year)})
            if month and month.isdigit():
                qs = qs.filter(**{f'{dh_field}__month': int(month)})
            if day and day.isdigit():
                qs = qs.filter(**{f'{dh_field}__day': int(day)})

        # Multi-column sorting (?o=field,-other_field)
        ordering = request.query_params.get('o', '').strip()
        if ordering:
            order_cols = [col.strip() for col in ordering.split(',') if col.strip()]
            valid_names = {f.name for f in model._meta.fields}
            safe_cols = [c for c in order_cols if c.lstrip('-') in valid_names]
            if safe_cols:
                qs = qs.order_by(*safe_cols)

        # Export CSV or JSON matching current changelist queryset
        export_fmt = request.query_params.get('export', '').lower()
        if export_fmt == 'json':
            rows = [_serialize_object(obj, model, model_admin, request=request) for obj in qs]
            resp = HttpResponse(json.dumps(rows, indent=2), content_type='application/json')
            resp['Content-Disposition'] = f'attachment; filename="{model._meta.model_name}.json"'
            return resp
        if export_fmt == 'csv':
            def _csv_safe(val):
                s = str(val if val is not None else '')
                return f"'{s}" if s[:1] in ('=', '+', '-', '@', '\t', '\r') else s

            buffer = StringIO()
            writer = csv.writer(buffer)
            col_names = [f.name for f in model._meta.fields if f.name not in REDACTED_MODEL_FIELDS]
            writer.writerow(col_names)
            for obj in qs:
                writer.writerow([_csv_safe(getattr(obj, col, '')) for col in col_names])
            resp = HttpResponse(buffer.getvalue(), content_type='text/csv')
            resp['Content-Disposition'] = f'attachment; filename="{model._meta.model_name}.csv"'
            return resp

        total_count = qs.count()
        try:
            page = max(1, int(request.query_params.get('page', '1')))
            page_size = min(100, max(1, int(request.query_params.get('page_size', '25'))))
        except ValueError:
            page, page_size = 1, 25

        offset = (page - 1) * page_size
        results = [_serialize_object(obj, model, model_admin, request=request) for obj in qs[offset: offset + page_size]]

        return Response(
            {
                'count': total_count,
                'page': page,
                'page_size': page_size,
                'results': results,
            },
            status=status.HTTP_200_OK,
        )

    def post(self, request, app_label: str, model_name: str):
        model, model_admin = _get_registered_entry(app_label, model_name)
        if not model:
            return Response({'detail': 'Model not found.'}, status=status.HTTP_404_NOT_FOUND)

        if issubclass(model, SingletonModel) and model.objects.exists():
            instance = model.get_solo()
            is_create = False
        else:
            instance = model()
            is_create = True

        payload = request.data
        if '_payload' in request.data and isinstance(request.data.get('_payload'), str):
            payload = json.loads(request.data['_payload'])

        try:
            with transaction.atomic():
                _save_object_from_payload(model, model_admin, instance, payload, request.FILES, request.user, is_create=is_create)
                log_admin_action(request.user, instance, ADDITION if is_create else CHANGE)
        except ValidationError as exc:
            return Response({'errors': exc.message_dict if hasattr(exc, 'message_dict') else exc.messages}, status=status.HTTP_400_BAD_REQUEST)

        return Response(
            _serialize_object(instance, model, model_admin, request=request, include_inlines=True),
            status=status.HTTP_201_CREATED if is_create else status.HTTP_200_OK,
        )


class AdminModelDetailView(APIView):
    """Generic DRY Change, History timeline, Cascade Preview, and Delete endpoint."""

    permission_classes = [IsStrictSuperuser]

    def get(self, request, app_label: str, model_name: str, pk: int):
        model, model_admin = _get_registered_entry(app_label, model_name)
        if not model:
            return Response({'detail': 'Model not found.'}, status=status.HTTP_404_NOT_FOUND)
        obj = model.objects.filter(pk=pk).first()
        if not obj:
            return Response({'detail': 'Record not found.'}, status=status.HTTP_404_NOT_FOUND)

        if request.query_params.get('cascade_preview') == '1':
            return Response({'cascade_objects': _collect_cascade_tree([obj])}, status=status.HTTP_200_OK)

        payload = _serialize_object(obj, model, model_admin, request=request, include_inlines=True)
        ct = ContentType.objects.get_for_model(model, for_concrete_model=False)
        history = LogEntry.objects.filter(content_type=ct, object_id=str(obj.pk)).select_related('user').order_by('-action_time')[:30]
        payload['_history'] = [
            {
                'id': h.pk,
                'action_time': h.action_time.isoformat(),
                'user': h.user.email if h.user_id else '',
                'action_flag': h.action_flag,
                'change_message': h.change_message,
            }
            for h in history
        ]
        return Response(payload, status=status.HTTP_200_OK)

    def patch(self, request, app_label: str, model_name: str, pk: int):
        model, model_admin = _get_registered_entry(app_label, model_name)
        if not model:
            return Response({'detail': 'Model not found.'}, status=status.HTTP_404_NOT_FOUND)
        obj = model.objects.filter(pk=pk).first()
        if not obj:
            return Response({'detail': 'Record not found.'}, status=status.HTTP_404_NOT_FOUND)

        payload = request.data
        if '_payload' in request.data and isinstance(request.data.get('_payload'), str):
            payload = json.loads(request.data['_payload'])

        try:
            with transaction.atomic():
                _save_object_from_payload(model, model_admin, obj, payload, request.FILES, request.user, is_create=False)
                log_admin_action(request.user, obj, CHANGE)
        except ValidationError as exc:
            return Response({'errors': exc.message_dict if hasattr(exc, 'message_dict') else exc.messages}, status=status.HTTP_400_BAD_REQUEST)

        return Response(_serialize_object(obj, model, model_admin, request=request, include_inlines=True), status=status.HTTP_200_OK)

    def put(self, request, app_label: str, model_name: str, pk: int):
        return self.patch(request, app_label, model_name, pk)

    def delete(self, request, app_label: str, model_name: str, pk: int):
        model, model_admin = _get_registered_entry(app_label, model_name)
        if not model:
            return Response({'detail': 'Model not found.'}, status=status.HTTP_404_NOT_FOUND)
        if issubclass(model, SingletonModel) or isinstance(model_admin, SingletonAdminMixin):
            return Response({'detail': 'Singleton settings cannot be deleted.'}, status=status.HTTP_400_BAD_REQUEST)

        obj = model.objects.filter(pk=pk).first()
        if not obj:
            return Response({'detail': 'Record not found.'}, status=status.HTTP_404_NOT_FOUND)

        with transaction.atomic():
            log_admin_action(request.user, obj, DELETION)
            obj.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminBulkQuickEditView(APIView):
    """Mirrors Django Admin changelist inline Quick Edit batch save."""

    permission_classes = [IsStrictSuperuser]

    def post(self, request, app_label: str, model_name: str):
        model, model_admin = _get_registered_entry(app_label, model_name)
        if not model:
            return Response({'detail': 'Model not found.'}, status=status.HTTP_404_NOT_FOUND)

        editable_allowed = set(getattr(model_admin, 'list_editable', ()))
        rows = request.data.get('rows', [])
        if not isinstance(rows, list) or not editable_allowed:
            return Response({'detail': 'No editable fields or invalid rows payload.'}, status=status.HTTP_400_BAD_REQUEST)

        updated_count = 0
        with transaction.atomic():
            for row in rows:
                pk = row.get('id')
                obj = model.objects.filter(pk=pk).first()
                if not obj:
                    continue
                changed_fields = []
                for fname, raw_val in row.items():
                    if fname in editable_allowed:
                        try:
                            field = model._meta.get_field(fname)
                        except FieldDoesNotExist:
                            continue
                        setattr(obj, fname, _coerce_value(field, raw_val))
                        changed_fields.append(fname)
                if changed_fields:
                    obj.save(update_fields=changed_fields)
                    log_admin_action(request.user, obj, CHANGE, f'Quick-edited fields: {", ".join(changed_fields)}')
                    updated_count += 1

        return Response({'updated_count': updated_count}, status=status.HTTP_200_OK)


class AdminBulkActionView(APIView):
    """Supports cross-page bulk deletion with Cascade Tree Preview and registered admin actions."""

    permission_classes = [IsStrictSuperuser]

    def post(self, request, app_label: str, model_name: str):
        model, model_admin = _get_registered_entry(app_label, model_name)
        if not model:
            return Response({'detail': 'Model not found.'}, status=status.HTTP_404_NOT_FOUND)

        action = request.data.get('action')
        ids = request.data.get('ids', [])
        dry_run = bool(request.data.get('dry_run', False))
        qs = model.objects.filter(pk__in=ids)
        if not qs.exists():
            return Response({'detail': 'No matching records selected.'}, status=status.HTTP_400_BAD_REQUEST)

        if action == 'delete_selected':
            if issubclass(model, SingletonModel):
                return Response({'detail': 'Singleton settings cannot be deleted.'}, status=status.HTTP_400_BAD_REQUEST)
            objs = list(qs)
            if dry_run:
                return Response({'cascade_objects': _collect_cascade_tree(objs)}, status=status.HTTP_200_OK)
            with transaction.atomic():
                for obj in objs:
                    log_admin_action(request.user, obj, DELETION, 'Bulk deleted via Custom Admin CRM.')
                deleted_count, _ = qs.delete()
            return Response({'deleted_count': deleted_count}, status=status.HTTP_200_OK)

        if model is Review and action in ('approve_selected_reviews', 'hide_selected_reviews'):
            approve = action == 'approve_selected_reviews'
            updated = qs.update(is_approved=approve, is_read=True)
            return Response({'updated_count': updated}, status=status.HTTP_200_OK)

        if (
            model._meta.app_label == 'blog'
            and model._meta.model_name == 'blogpost'
            and action in ('publish_selected_posts', 'archive_selected_posts')
        ):
            new_status = 'published' if action == 'publish_selected_posts' else 'archived'
            updated = qs.update(status=new_status)
            return Response({'updated_count': updated}, status=status.HTTP_200_OK)

        return Response({'detail': 'Unsupported bulk action.'}, status=status.HTTP_400_BAD_REQUEST)


class AdminFKAutocompleteView(APIView):
    """Provides searchable ForeignKey / ManyToMany options for selector modals."""

    permission_classes = [IsStrictSuperuser]

    def get(self, request, app_label: str, model_name: str):
        q = request.query_params.get('q', '').strip()
        if app_label == 'auth' and model_name == 'permission':
            qs = Permission.objects.select_related('content_type').order_by('content_type__app_label', 'codename')
            if q:
                qs = qs.filter(Q(name__icontains=q) | Q(codename__icontains=q) | Q(content_type__model__icontains=q))
            items = [{'id': obj.pk, 'label': f'{obj.content_type.app_label} | {obj.name}'} for obj in qs[:100]]
            return Response({'results': items}, status=status.HTTP_200_OK)

        model, model_admin = _get_registered_entry(app_label, model_name)
        if not model:
            return Response({'detail': 'Model not found.'}, status=status.HTTP_404_NOT_FOUND)
        qs = model.objects.all()
        search_fields = getattr(model_admin, 'search_fields', ())
        if q and search_fields:
            query_obj = Q()
            for sf in search_fields:
                query_obj |= Q(**{f'{sf.lstrip("^=@")}__icontains': q})
            qs = qs.filter(query_obj)
        items = [{'id': obj.pk, 'label': str(obj)} for obj in qs[:60]]
        return Response({'results': items}, status=status.HTTP_200_OK)


class AdminNotificationBellView(APIView):
    """Aggregates unread operational alerts for the Custom Admin CRM Notification Bell."""

    permission_classes = [IsStrictSuperuser]

    def get(self, request):
        unread_bookings = ServiceBooking.objects.filter(is_read=False).count()
        pending_bookings = ServiceBooking.objects.filter(status=ServiceBooking.Status.PENDING).count()
        unread_contacts = ContactMessage.objects.filter(is_read=False).count()
        unread_reviews = Review.objects.filter(is_read=False).count()
        unapproved_reviews = Review.objects.filter(is_approved=False).count()

        from apps.lms.models import AssessmentAttempt

        pending_exam_reviews = AssessmentAttempt.objects.filter(
            grading_status=AssessmentAttempt.GradingStatus.PENDING_REVIEW
        ).count()

        conflict_bookings = sum(
            1 for b in ServiceBooking.objects.filter(status=ServiceBooking.Status.PENDING)
            if b.get_conflicting_bookings().exists()
        )

        today = timezone.localdate()
        visitors_today = SiteVisitorTrack.objects.filter(visited_at__date=today).count()
        total_visitors = SiteVisitorTrack.objects.count()
        total_users = User.objects.count()

        from apps.blog.models import BlogComment, BlogPost, BlogViewTrack

        blog_views_today = BlogViewTrack.objects.filter(created_at__date=today).count()
        total_blog_views = BlogViewTrack.objects.count()
        published_blog_posts = BlogPost.objects.filter(status=BlogPost.Status.PUBLISHED).count()
        total_blog_comments = BlogComment.objects.count()

        return Response(
            {
                'total_unread': unread_bookings + unread_contacts + unread_reviews + pending_exam_reviews,
                'unread_bookings': unread_bookings,
                'pending_bookings': pending_bookings,
                'booking_conflicts': conflict_bookings,
                'unread_contacts': unread_contacts,
                'unread_reviews': unread_reviews,
                'unapproved_reviews': unapproved_reviews,
                'pending_exam_reviews': pending_exam_reviews,
                'visitors_today': visitors_today,
                'total_visitors': total_visitors,
                'total_users': total_users,
                'blog_views_today': blog_views_today,
                'total_blog_views': total_blog_views,
                'published_blog_posts': published_blog_posts,
                'total_blog_comments': total_blog_comments,
            },
            status=status.HTTP_200_OK,
        )


class AdminBookingActionView(APIView):
    """One-click Accept or Cancel for Service Bookings with automatic client email notification."""

    permission_classes = [IsStrictSuperuser]

    def post(self, request, booking_id: int, action_name: str):
        if action_name not in ('accept', 'cancel'):
            return Response({'detail': 'Invalid booking action.'}, status=status.HTTP_400_BAD_REQUEST)

        booking = ServiceBooking.objects.filter(pk=booking_id).select_related('service').first()
        if not booking:
            return Response({'detail': 'Booking not found.'}, status=status.HTTP_404_NOT_FOUND)

        new_status = ServiceBooking.Status.ACCEPTED if action_name == 'accept' else ServiceBooking.Status.CANCELLED
        booking.status = new_status
        booking.is_read = True
        booking.save(update_fields=['status', 'is_read', 'updated_at'])
        log_admin_action(request.user, booking, CHANGE, f'Booking marked as {new_status} via Custom Admin CRM.')

        if new_status == ServiceBooking.Status.ACCEPTED:
            subject = f'Booking Approved: {booking.service.title}'
            body = (
                f'Hello {booking.client_name},\n\n'
                f'Your booking for "{booking.service.title}" on {booking.date_from} '
                f'({booking.time_from} - {booking.time_to}) has been APPROVED.'
            )
        else:
            subject = f'Booking Update: {booking.service.title}'
            body = (
                f'Hello {booking.client_name},\n\n'
                f'Your requested slot for "{booking.service.title}" on {booking.date_from} has been cancelled.'
            )
        dispatch_email(subject, body, booking.client_email)

        return Response(
            {
                'id': booking.pk,
                'status': booking.status,
                'conflict_count': booking.get_conflicting_bookings().count(),
            },
            status=status.HTTP_200_OK,
        )


class AdminSkillBatchAddView(APIView):
    """Batch-creates comma-separated SkillItem records inside a SkillCategory."""

    permission_classes = [IsStrictSuperuser]

    def post(self, request):
        category_id = request.data.get('category_id')
        skills_csv = str(request.data.get('skills_csv', ''))
        is_featured = bool(request.data.get('is_featured_card', False))

        category = SkillCategory.objects.filter(pk=category_id).first()
        if not category:
            return Response({'detail': 'Skill category not found.'}, status=status.HTTP_404_NOT_FOUND)

        names = [sanitize_plain_text(part) for part in skills_csv.split(',') if sanitize_plain_text(part)]
        if not names:
            return Response({'detail': 'Provide at least one comma-separated skill name.'}, status=status.HTTP_400_BAD_REQUEST)

        created_items = []
        existing_lower = set(category.skills.values_list('name', flat=True))
        existing_lower = {s.lower() for s in existing_lower}
        next_order = category.skills.count() + 1

        with transaction.atomic():
            for name in names:
                if name.lower() in existing_lower:
                    continue
                item = SkillItem.objects.create(
                    category=category,
                    name=name,
                    is_featured_card=is_featured,
                    display_order=next_order,
                )
                next_order += 1
                existing_lower.add(name.lower())
                log_admin_action(request.user, item, ADDITION, 'Batch-added via Custom Admin CRM.')
                created_items.append({'id': item.pk, 'name': item.name})

        return Response({'created': created_items}, status=status.HTTP_201_CREATED)


class AdminSetUserPasswordView(APIView):
    """Allows superusers to reset any user's password securely from the Custom Admin CRM."""

    permission_classes = [IsStrictSuperuser]

    def post(self, request, user_id: int):
        target_user = User.objects.filter(pk=user_id).first()
        if not target_user:
            return Response({'detail': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)

        new_password = str(request.data.get('new_password', ''))
        confirm_password = str(request.data.get('confirm_password', ''))
        if not confirm_password or new_password != confirm_password:
            return Response(
                {'confirm_password': ['New password and confirmation password must match.']},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            validate_password(new_password, user=target_user)
        except ValidationError as exc:
            return Response({'errors': exc.messages}, status=status.HTTP_400_BAD_REQUEST)

        target_user.set_password(new_password)
        target_user.save(update_fields=['password'])
        revoke_user_refresh_tokens(target_user)
        log_admin_action(request.user, target_user, CHANGE, 'Password updated via Custom Admin CRM.')
        return Response({'detail': f'Password updated for {target_user.email}.'}, status=status.HTTP_200_OK)
