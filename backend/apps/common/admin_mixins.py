"""
Shared Django Admin and Custom Admin CRM mixins plus django_admin_log helpers.
"""

from django.contrib import admin
from django.contrib.admin.models import ADDITION, CHANGE, DELETION, LogEntry
from django.contrib.contenttypes.models import ContentType
from django.http import HttpResponseRedirect
from django.urls import reverse

APP_MODEL_ORDERS: dict[str, dict[str, int]] = {}

_ORIGINAL_GET_APP_LIST = admin.AdminSite.get_app_list


def _ordered_get_app_list(self, request, app_label=None):
    app_list = _ORIGINAL_GET_APP_LIST(self, request, app_label=app_label)
    for app in app_list:
        order_map = APP_MODEL_ORDERS.get(app.get('app_label'))
        if order_map:
            app['models'].sort(key=lambda item: order_map.get(item.get('object_name', ''), 999))
    return app_list


admin.AdminSite.get_app_list = _ordered_get_app_list


def register_app_model_order(app_label: str, order_map: dict[str, int]) -> None:
    """Register sequential Django Admin model ordering for an application."""
    APP_MODEL_ORDERS[app_label] = order_map


class SingletonAdminMixin:
    """Redirects singleton changelists directly to row pk=1 and blocks add/delete."""

    def has_add_permission(self, request):
        return not self.model.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False

    def changelist_view(self, request, extra_context=None):
        obj = self.model.get_solo()
        url = reverse(
            f'admin:{obj._meta.app_label}_{obj._meta.model_name}_change',
            args=[obj.pk],
        )
        return HttpResponseRedirect(url)


class AuditAdminMixin:
    """Automatically assigns created_by and updated_by on admin saves."""

    def save_model(self, request, obj, form, change):
        if hasattr(obj, 'created_by') and not change and not obj.created_by_id:
            obj.created_by = request.user
        if hasattr(obj, 'updated_by'):
            obj.updated_by = request.user
        super().save_model(request, obj, form, change)

    def save_formset(self, request, form, formset, change):
        instances = formset.save(commit=False)
        for deleted_obj in formset.deleted_objects:
            deleted_obj.delete()
        for instance in instances:
            if hasattr(instance, 'created_by') and not instance.pk and not instance.created_by_id:
                instance.created_by = request.user
            if hasattr(instance, 'updated_by'):
                instance.updated_by = request.user
            instance.save()
        formset.save_m2m()


def log_admin_action(user, obj, action_flag: int, change_message: str = '') -> LogEntry:
    """Record an addition, change, or deletion in Django's django_admin_log."""
    content_type = ContentType.objects.get_for_model(obj, for_concrete_model=False)
    object_repr = str(obj)[:200]
    return LogEntry.objects.create(
        user=user,
        content_type=content_type,
        object_id=str(obj.pk),
        object_repr=object_repr,
        action_flag=action_flag,
        change_message=change_message or (
            'Added via Custom Admin CRM.'
            if action_flag == ADDITION
            else 'Updated via Custom Admin CRM.'
            if action_flag == CHANGE
            else 'Deleted via Custom Admin CRM.'
        ),
    )


__all__ = [
    'ADDITION',
    'CHANGE',
    'DELETION',
    'AuditAdminMixin',
    'SingletonAdminMixin',
    'log_admin_action',
]
