"""
Python-first Scientific, AI, and Physics LMS DRF API views:
- Catalog & hybrid SSR syllabus preview
- Free/Paid tiered lesson delivery
- Wishlist management (lms_wishlist)
- Add-to-Cart + Server-verified Promo Code pricing + Atomic Access Code Checkout
- Free exercises & explained quizzes
- 3-retake non-repeating question pool exams + superuser manual grading -> auto-certificate
- My Progress dashboard & Public certificate verification
"""

from datetime import timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.core.cache import cache
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.admin_mixins import ADDITION, CHANGE, log_admin_action
from apps.common.permissions import IsLMSPortalUser, IsStrictSuperuser
from apps.common.sanitizers import sanitize_plain_text
from apps.common.throttles import AuthRateThrottle

from .models import (
    AccessCode,
    Assessment,
    AssessmentAttempt,
    AssessmentQuestion,
    AttemptAnswer,
    CartItem,
    Certificate,
    CodeRedemption,
    Course,
    CourseCategory,
    Enrollment,
    Exercise,
    ExerciseProgress,
    LMSSiteSettings,
    LearnerStats,
    Lesson,
    LessonBookmark,
    LessonProgress,
    ProgrammingLanguage,
    PromoCode,
    PythonLibrary,
    QuestionOption,
    WishlistItem,
    hash_access_code,
)
from .sandbox import execute_sandbox_code
from .serializers import (
    AssessmentQuestionSafeSerializer,
    CartItemSerializer,
    CertificatePublicSerializer,
    CourseCategorySerializer,
    CourseDetailSerializer,
    CourseSummarySerializer,
    LMSSiteSettingsPublicSerializer,
    LessonBookmarkSerializer,
    LessonDetailSerializer,
    ProgrammingLanguageSerializer,
    PythonLibrarySerializer,
    WishlistItemSerializer,
)
from .services import (
    calculate_course_completion_percentage,
    check_and_issue_certificate,
    compute_course_pricing,
    record_learner_activity,
    user_has_paid_course_access,
)


def _client_ip(request):
    forwarded = request.META.get('HTTP_X_FORWARDED_FOR')
    if forwarded:
        return forwarded.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR')


def _user_catalog_context(user):
    if not user or not user.is_authenticated or not (user.is_superuser or getattr(user, 'has_lms_access', False)):
        return {'wishlisted_course_ids': set(), 'cart_course_ids': set()}
    return {
        'wishlisted_course_ids': set(WishlistItem.objects.filter(user=user).values_list('course_id', flat=True)),
        'cart_course_ids': set(CartItem.objects.filter(user=user).values_list('course_id', flat=True)),
    }


def _cart_payload(user, request=None) -> dict:
    items = CartItem.objects.filter(user=user).select_related('course__category', 'course__primary_language', 'promo_code').order_by('-added_at')
    serialized = CartItemSerializer(items, many=True, context={'request': request}).data

    subtotal = Decimal('0.00')
    total_discount = Decimal('0.00')
    final_total = Decimal('0.00')
    currency = LMSSiteSettings.get_solo().default_currency

    for entry in serialized:
        p = entry['pricing']
        subtotal += Decimal(p['base_fee'])
        total_discount += Decimal(p['discount_amount'])
        final_total += Decimal(p['final_fee'])
        currency = p['currency']

    return {
        'items': serialized,
        'count': len(serialized),
        'currency': currency,
        'subtotal': str(subtotal.quantize(Decimal('0.01'))),
        'total_discount': str(total_discount.quantize(Decimal('0.01'))),
        'final_payable_total': str(final_total.quantize(Decimal('0.01'))),
    }


class LMSBootstrapView(APIView):
    """Returns dynamic LMSSiteSettings, tracks, active Python runtime/libraries, and featured courses."""

    permission_classes = [AllowAny]

    def get(self, request):
        site_settings = LMSSiteSettings.get_solo()
        categories = CourseCategory.objects.filter(is_active=True).order_by('display_order', 'name')
        languages = ProgrammingLanguage.objects.filter(is_active=True).order_by('display_order', 'name')
        libraries = PythonLibrary.objects.order_by('display_order', 'display_name')
        featured = (
            Course.objects.filter(is_published=True)
            .select_related('category', 'primary_language')
            .order_by('-is_featured_on_home', 'display_order', 'id')[:8]
        )
        ctx = {'request': request, **_user_catalog_context(request.user)}

        return Response(
            {
                'site_settings': LMSSiteSettingsPublicSerializer(site_settings, context={'request': request}).data,
                'categories': CourseCategorySerializer(categories, many=True).data,
                'languages': ProgrammingLanguageSerializer(languages, many=True).data,
                'python_libraries': PythonLibrarySerializer(libraries, many=True).data,
                'featured_courses': CourseSummarySerializer(featured, many=True, context=ctx).data,
                'wishlist_count': len(ctx['wishlisted_course_ids']),
                'cart_count': len(ctx['cart_course_ids']),
            },
            status=status.HTTP_200_OK,
        )


class LMSCourseListView(APIView):
    """Searchable and filterable published LMS course catalog."""

    permission_classes = [AllowAny]

    def get(self, request):
        qs = Course.objects.filter(is_published=True).select_related('category', 'primary_language').order_by('display_order', 'id')

        q = request.query_params.get('q', '').strip()
        if q:
            qs = qs.filter(Q(title__icontains=q) | Q(short_nav_label__icontains=q) | Q(short_description__icontains=q))

        ctype = request.query_params.get('course_type', '').strip()
        if ctype in (Course.CourseType.FREE, Course.CourseType.PAID, Course.CourseType.HYBRID):
            qs = qs.filter(course_type=ctype)

        category_slug = request.query_params.get('category', '').strip()
        if category_slug:
            qs = qs.filter(category__slug=category_slug)

        ctx = {'request': request, **_user_catalog_context(request.user)}
        return Response(CourseSummarySerializer(qs, many=True, context=ctx).data, status=status.HTTP_200_OK)


class LMSCourseDetailView(APIView):
    """Hybrid SSR syllabus preview: returns public module/lesson outline without leaking paid lesson content."""

    permission_classes = [AllowAny]

    def get(self, request, slug: str):
        course = (
            Course.objects.filter(slug=slug, is_published=True)
            .select_related('category', 'primary_language')
            .prefetch_related('modules__lessons', 'exercises')
            .first()
        )
        if not course:
            return Response({'detail': 'Course not found.'}, status=status.HTTP_404_NOT_FOUND)

        site_settings = LMSSiteSettings.get_solo()
        ctx = {'request': request, **_user_catalog_context(request.user)}
        payload = CourseDetailSerializer(course, context=ctx).data
        is_lms_user = bool(
            request.user.is_authenticated
            and (request.user.is_superuser or getattr(request.user, 'has_lms_access', False))
        )
        has_paid = is_lms_user and user_has_paid_course_access(request.user, course)
        payload['has_paid_access'] = has_paid
        # Free topics are publicly readable without login like W3Schools; tests/progress require LMS registration
        payload['is_gated'] = False
        payload['auth_gate_heading'] = site_settings.auth_gate_heading
        payload['auth_gate_message'] = site_settings.auth_gate_message

        if is_lms_user:
            payload['completed_lesson_ids'] = list(
                LessonProgress.objects.filter(
                    user=request.user,
                    lesson__module__course=course,
                    is_completed=True,
                ).values_list('lesson_id', flat=True)
            )
            payload['solved_exercise_ids'] = list(
                ExerciseProgress.objects.filter(
                    user=request.user,
                    exercise__course=course,
                    is_solved=True,
                ).values_list('exercise_id', flat=True)
            )
            cert = Certificate.objects.filter(user=request.user, course=course, is_valid=True).first()
            payload['certificate_code'] = cert.certificate_code if cert else None

            attempts_qs = AssessmentAttempt.objects.filter(
                user=request.user,
                assessment__course=course,
            ).order_by('attempt_number', 'id')
            summaries = {}
            for att in attempts_qs:
                summaries[att.assessment_id] = {
                    'attempts_used': att.attempt_number,
                    'latest_score_percentage': str(att.score_percentage),
                    'latest_passed': att.passed,
                    'latest_grading_status': att.grading_status,
                }
            payload['assessment_summaries'] = summaries
        else:
            payload['completed_lesson_ids'] = []
            payload['solved_exercise_ids'] = []
            payload['certificate_code'] = None
            payload['assessment_summaries'] = {}

        return Response(payload, status=status.HTTP_200_OK)


class LMSLessonDetailView(APIView):
    """
    Delivers topic text, YouTube video link, diagrams, and runnable examples.
    Free topics are accessible without login (W3Schools-style); Paid topics enforce course purchase.
    """

    permission_classes = [AllowAny]

    def get(self, request, lesson_id: int):
        lesson = (
            Lesson.objects.filter(pk=lesson_id, is_published=True, module__course__is_published=True)
            .select_related('module__course')
            .prefetch_related('positioned_images', 'code_examples__language', 'code_examples__libraries', 'exercises')
            .first()
        )
        if not lesson:
            return Response({'detail': 'Topic not found.'}, status=status.HTTP_404_NOT_FOUND)

        course = lesson.module.course
        is_lms_user = bool(
            request.user.is_authenticated
            and (request.user.is_superuser or getattr(request.user, 'has_lms_access', False))
        )

        if lesson.effective_access_level() == Lesson.AccessLevel.PAID:
            if not is_lms_user or not user_has_paid_course_access(request.user, course):
                return Response(
                    {
                        'detail': 'This topic belongs to the paid course tier. Purchase the course or redeem an Access Code.',
                        'locked': True,
                        'requires_login': not is_lms_user,
                        'course_id': course.pk,
                        'course_slug': course.slug,
                        'pricing': compute_course_pricing(course),
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )

        payload = LessonDetailSerializer(lesson, context={'request': request}).data
        if is_lms_user:
            Enrollment.objects.get_or_create(
                user=request.user,
                course=course,
                defaults={'access_tier': Enrollment.AccessTier.FREE, 'unlock_source': Enrollment.UnlockSource.FREE_SIGNUP},
            )
            prog = LessonProgress.objects.filter(user=request.user, lesson=lesson).first()
            bm = LessonBookmark.objects.filter(user=request.user, lesson=lesson).first()
            payload['is_completed'] = bool(prog and prog.is_completed)
            payload['video_watched_seconds'] = prog.video_watched_seconds if prog else 0
            payload['is_bookmarked'] = bm is not None
            payload['personal_note'] = bm.personal_note if bm else ''
        else:
            payload['is_completed'] = False
            payload['video_watched_seconds'] = 0
            payload['is_bookmarked'] = False
            payload['personal_note'] = ''
        return Response(payload, status=status.HTTP_200_OK)


class LMSLessonBookmarkView(APIView):
    """Creates/updates a learner bookmark and personal study note on a lesson topic."""

    permission_classes = [IsLMSPortalUser]

    def post(self, request, lesson_id: int):
        lesson = Lesson.objects.filter(pk=lesson_id, is_published=True).first()
        if not lesson:
            return Response({'detail': 'Topic not found.'}, status=status.HTTP_404_NOT_FOUND)
        note = sanitize_plain_text(str(request.data.get('personal_note', '')))
        bm, _ = LessonBookmark.objects.update_or_create(
            user=request.user,
            lesson=lesson,
            defaults={'personal_note': note},
        )
        return Response({'is_bookmarked': True, 'personal_note': bm.personal_note}, status=status.HTTP_200_OK)

    def delete(self, request, lesson_id: int):
        LessonBookmark.objects.filter(user=request.user, lesson_id=lesson_id).delete()
        return Response({'is_bookmarked': False, 'personal_note': ''}, status=status.HTTP_200_OK)


class LMSLessonVideoProgressView(APIView):
    """Persists YouTube playback progress cleanly in LessonProgress."""

    permission_classes = [IsLMSPortalUser]

    def post(self, request, lesson_id: int):
        lesson = Lesson.objects.filter(pk=lesson_id, is_published=True).first()
        if not lesson:
            return Response({'detail': 'Topic not found.'}, status=status.HTTP_404_NOT_FOUND)
        try:
            seconds = max(0, int(request.data.get('video_watched_seconds', 0)))
        except (TypeError, ValueError):
            seconds = 0
        prog, _ = LessonProgress.objects.get_or_create(user=request.user, lesson=lesson)
        prog.video_watched_seconds = max(prog.video_watched_seconds, seconds)
        prog.save(update_fields=['video_watched_seconds', 'updated_at'])
        return Response({'video_watched_seconds': prog.video_watched_seconds}, status=status.HTTP_200_OK)


class LMSLessonCompleteView(APIView):
    """Marks a lesson completed, updates XP/streak, and evaluates automatic certificate issuance."""

    permission_classes = [IsLMSPortalUser]

    def post(self, request, lesson_id: int):
        lesson = Lesson.objects.filter(pk=lesson_id, is_published=True).select_related('module__course').first()
        if not lesson:
            return Response({'detail': 'Topic not found.'}, status=status.HTTP_404_NOT_FOUND)

        course = lesson.module.course
        if lesson.effective_access_level() == Lesson.AccessLevel.PAID and not user_has_paid_course_access(request.user, course):
            return Response({'detail': 'Paid access required to complete paid topic.'}, status=status.HTTP_403_FORBIDDEN)

        prog, created = LessonProgress.objects.get_or_create(user=request.user, lesson=lesson)
        if not prog.is_completed:
            prog.is_completed = True
            prog.completed_at = timezone.now()
            prog.save(update_fields=['is_completed', 'completed_at', 'updated_at'])
            record_learner_activity(request.user, lesson.xp_reward)

        cert = check_and_issue_certificate(request.user, course)
        return Response(
            {
                'is_completed': True,
                'course_completion_percentage': str(calculate_course_completion_percentage(request.user, course)),
                'certificate_code': cert.certificate_code if cert else None,
            },
            status=status.HTTP_200_OK,
        )


# --- Wishlist Endpoints ---


class LMSWishlistListView(APIView):
    """Returns courses saved in the authenticated learner's Wishlist."""

    permission_classes = [IsLMSPortalUser]

    def get(self, request):
        items = WishlistItem.objects.filter(user=request.user).select_related('course__category', 'course__primary_language')
        ctx = {'request': request, **_user_catalog_context(request.user)}
        return Response({'items': WishlistItemSerializer(items, many=True, context=ctx).data}, status=status.HTTP_200_OK)


class LMSWishlistToggleView(APIView):
    """Adds or removes a course from the learner's Wishlist."""

    permission_classes = [IsLMSPortalUser]

    def post(self, request):
        course_id = request.data.get('course_id')
        course = Course.objects.filter(pk=course_id, is_published=True).first()
        if not course:
            return Response({'detail': 'Course not found.'}, status=status.HTTP_404_NOT_FOUND)

        existing = WishlistItem.objects.filter(user=request.user, course=course).first()
        if existing:
            existing.delete()
            return Response({'is_wishlisted': False, 'wishlist_count': WishlistItem.objects.filter(user=request.user).count()}, status=status.HTTP_200_OK)

        WishlistItem.objects.create(user=request.user, course=course)
        return Response({'is_wishlisted': True, 'wishlist_count': WishlistItem.objects.filter(user=request.user).count()}, status=status.HTTP_201_CREATED)


class LMSWishlistMoveToCartView(APIView):
    """Moves a wishlisted course directly into the learner's Cart."""

    permission_classes = [IsLMSPortalUser]

    def post(self, request, course_id: int):
        course = Course.objects.filter(pk=course_id, is_published=True).first()
        if not course:
            return Response({'detail': 'Course not found.'}, status=status.HTTP_404_NOT_FOUND)
        if course.course_type == Course.CourseType.FREE:
            return Response({'detail': 'Free courses do not require checkout or cart.'}, status=status.HTTP_400_BAD_REQUEST)

        CartItem.objects.get_or_create(user=request.user, course=course)
        WishlistItem.objects.filter(user=request.user, course=course).delete()
        return Response(_cart_payload(request.user, request), status=status.HTTP_200_OK)


# --- Cart & Integrated Promo Code Endpoints ---


class LMSCartDetailView(APIView):
    """Returns learner Cart items alongside server-calculated Course Fees & Promo Discounts."""

    permission_classes = [IsLMSPortalUser]

    def get(self, request):
        return Response(_cart_payload(request.user, request), status=status.HTTP_200_OK)


class LMSCartAddView(APIView):
    """Adds a paid or hybrid course to Cart."""

    permission_classes = [IsLMSPortalUser]

    def post(self, request):
        course = Course.objects.filter(pk=request.data.get('course_id'), is_published=True).first()
        if not course:
            return Response({'detail': 'Course not found.'}, status=status.HTTP_404_NOT_FOUND)
        if course.course_type == Course.CourseType.FREE:
            return Response({'detail': 'Free courses can be started directly without adding to Cart.'}, status=status.HTTP_400_BAD_REQUEST)

        CartItem.objects.get_or_create(user=request.user, course=course)
        return Response(_cart_payload(request.user, request), status=status.HTTP_201_CREATED)


class LMSCartRemoveView(APIView):
    """Removes a course from Cart."""

    permission_classes = [IsLMSPortalUser]

    def delete(self, request, course_id: int):
        CartItem.objects.filter(user=request.user, course_id=course_id).delete()
        return Response(_cart_payload(request.user, request), status=status.HTTP_200_OK)


class LMSCartApplyPromoView(APIView):
    """
    Validates an admin-configured Promo Code server-side, attaches it to eligible CartItem(s),
    and returns the combined Course Fee + Promo Discount % + Final Payable Fee summary.
    """

    permission_classes = [IsLMSPortalUser]

    def post(self, request):
        raw_code = str(request.data.get('code', '')).strip().upper()
        course_id = request.data.get('course_id')
        if not raw_code:
            return Response({'detail': 'Please enter a promo code.'}, status=status.HTTP_400_BAD_REQUEST)

        promo = PromoCode.objects.filter(code=raw_code).first()
        if not promo:
            return Response({'detail': 'Invalid promo code.'}, status=status.HTTP_404_NOT_FOUND)

        cart_qs = CartItem.objects.filter(user=request.user).select_related('course')
        if course_id:
            cart_qs = cart_qs.filter(course_id=course_id)

        if not cart_qs.exists():
            return Response({'detail': 'Your cart has no matching course.'}, status=status.HTTP_400_BAD_REQUEST)

        applied_any = False
        last_reason = 'Promo code cannot be applied to items in your cart.'
        for item in cart_qs:
            ok, msg = promo.is_valid_for_course(item.course)
            if ok:
                item.promo_code = promo
                item.save(update_fields=['promo_code', 'updated_at'])
                applied_any = True
            else:
                last_reason = msg

        if not applied_any:
            return Response({'detail': last_reason}, status=status.HTTP_400_BAD_REQUEST)

        payload = _cart_payload(request.user, request)
        payload['detail'] = f'Promo code {promo.code} ({promo.discount_percentage}% off) applied.'
        return Response(payload, status=status.HTTP_200_OK)


class LMSAccessCodeRedeemView(APIView):
    """
    Atomic transaction redeeming an admin-generated Access Code against a course (or active Cart),
    preserving applied Promo Code & fee snapshots inside lms_code_redemption.
    """

    permission_classes = [IsLMSPortalUser]
    throttle_classes = [AuthRateThrottle]

    def post(self, request):
        raw_code = str(request.data.get('access_code', '')).strip().upper()
        course_id = request.data.get('course_id')
        if not raw_code:
            return Response({'detail': 'Access code is required.'}, status=status.HTTP_400_BAD_REQUEST)

        course = Course.objects.filter(pk=course_id, is_published=True).first()
        if not course:
            return Response({'detail': 'Target course not found.'}, status=status.HTTP_404_NOT_FOUND)

        digest = hash_access_code(raw_code)
        now = timezone.now()

        with transaction.atomic():
            code_obj = AccessCode.objects.select_for_update().filter(code_hash=digest).first()
            if not code_obj or not code_obj.is_active:
                return Response({'detail': 'Invalid or inactive access code.'}, status=status.HTTP_400_BAD_REQUEST)
            if code_obj.expires_at and now > code_obj.expires_at:
                return Response({'detail': 'This access code has expired.'}, status=status.HTTP_400_BAD_REQUEST)
            if code_obj.max_uses > 0 and code_obj.used_count >= code_obj.max_uses:
                return Response({'detail': 'This access code has reached its redemption limit.'}, status=status.HTTP_400_BAD_REQUEST)
            if code_obj.assigned_email and code_obj.assigned_email.lower() != request.user.email.lower():
                return Response({'detail': 'This access code is restricted to another email account.'}, status=status.HTTP_403_FORBIDDEN)
            if not code_obj.applies_to_all_paid and code_obj.course_id != course.pk:
                return Response({'detail': 'This access code does not cover the selected course.'}, status=status.HTTP_400_BAD_REQUEST)

            cart_item = CartItem.objects.filter(user=request.user, course=course).select_related('promo_code').first()
            promo_obj = None
            if cart_item and cart_item.promo_code_id:
                locked_promo = PromoCode.objects.select_for_update().filter(pk=cart_item.promo_code_id).first()
                if locked_promo:
                    valid, _ = locked_promo.is_valid_for_course(course)
                    if valid:
                        promo_obj = locked_promo

            pricing = compute_course_pricing(course, promo_obj)

            enrollment, _ = Enrollment.objects.update_or_create(
                user=request.user,
                course=course,
                defaults={
                    'access_tier': Enrollment.AccessTier.PAID,
                    'unlock_source': Enrollment.UnlockSource.ACCESS_CODE,
                    'status': Enrollment.Status.ACTIVE,
                    'unlocked_at': now,
                },
            )

            CodeRedemption.objects.get_or_create(
                access_code=code_obj,
                enrollment=enrollment,
                defaults={
                    'promo_code': promo_obj,
                    'original_fee_snapshot': Decimal(pricing['base_fee']),
                    'discount_percentage_snapshot': Decimal(pricing['discount_percentage']),
                    'final_fee_snapshot': Decimal(pricing['final_fee']),
                    'ip_address': _client_ip(request),
                },
            )

            code_obj.used_count += 1
            code_obj.save(update_fields=['used_count'])
            if promo_obj:
                promo_obj.used_count += 1
                promo_obj.save(update_fields=['used_count', 'updated_at'])

            if cart_item:
                cart_item.delete()

        return Response(
            {
                'detail': f'Paid access unlocked for {course.title}.',
                'course_id': course.pk,
                'access_tier': Enrollment.AccessTier.PAID,
                'pricing_applied': pricing,
            },
            status=status.HTTP_200_OK,
        )


# --- Exercises, Quizzes & 3-Retake Dynamic Exams ---


class LMSExerciseSubmitView(APIView):
    """Evaluates fill-in-blank / code-fix exercises server-side and awards XP."""

    permission_classes = [IsLMSPortalUser]

    def post(self, request, exercise_id: int):
        exercise = Exercise.objects.filter(pk=exercise_id).select_related('course').first()
        if not exercise:
            return Response({'detail': 'Exercise not found.'}, status=status.HTTP_404_NOT_FOUND)
        if exercise.access_level == Exercise.AccessLevel.PAID and not user_has_paid_course_access(request.user, exercise.course):
            return Response({'detail': 'Paid course access required.'}, status=status.HTTP_403_FORBIDDEN)

        submitted = str(request.data.get('answer', '')).strip()
        expected = (exercise.expected_answer_text or '').strip()
        assertions = (exercise.test_assertions_code or '').strip()

        sandbox_stdout = ''
        sandbox_stderr = ''
        sandbox_plots: list[str] = []

        if assertions:
            if not submitted:
                is_correct = False
                sandbox_stderr = 'Please enter Python code before submitting.'
            else:
                combined_code = f'{submitted}\n\n{assertions}'
                res = execute_sandbox_code(combined_code, 'python3-scientific')
                is_correct = res.ok
                sandbox_stdout = res.stdout
                sandbox_stderr = res.stderr
                sandbox_plots = res.plots
        else:
            is_correct = bool(expected and submitted.lower() == expected.lower())

        prog, _ = ExerciseProgress.objects.get_or_create(user=request.user, exercise=exercise)
        prog.attempts_count += 1
        if is_correct and not prog.is_solved:
            prog.is_solved = True
            prog.solved_at = timezone.now()
            record_learner_activity(request.user, exercise.xp_reward)
        prog.save()

        return Response(
            {
                'is_solved': is_correct,
                'hint': '' if is_correct else (sandbox_stderr or exercise.hint),
                'attempts_count': prog.attempts_count,
                'stdout': sandbox_stdout,
                'stderr': sandbox_stderr,
                'plots': sandbox_plots,
            },
            status=status.HTTP_200_OK,
        )


class LMSAssessmentDetailView(APIView):
    """
    Returns non-repeating question set for the learner's current attempt (1..max_attempts),
    strictly stripping answer keys and hidden assertions.
    """

    permission_classes = [IsLMSPortalUser]

    def get(self, request, assessment_id: int):
        assessment = Assessment.objects.filter(pk=assessment_id, is_published=True).select_related('course').first()
        if not assessment:
            return Response({'detail': 'Assessment not found.'}, status=status.HTTP_404_NOT_FOUND)

        if assessment.access_level == Assessment.AccessLevel.PAID and not user_has_paid_course_access(request.user, assessment.course):
            return Response({'detail': 'Paid access required for this exam.'}, status=status.HTTP_403_FORBIDDEN)

        previous_attempts = AssessmentAttempt.objects.filter(user=request.user, assessment=assessment).count()
        next_attempt = previous_attempts + 1
        if next_attempt > assessment.max_attempts:
            return Response(
                {'detail': f'Maximum retake limit ({assessment.max_attempts}) reached.', 'attempts_used': previous_attempts},
                status=status.HTTP_400_BAD_REQUEST,
            )

        asked_ids = set(
            AttemptAnswer.objects.filter(attempt__user=request.user, attempt__assessment=assessment).values_list(
                'question_id', flat=True
            )
        )
        tier_qs = assessment.questions.filter(pool_tier=next_attempt).prefetch_related('options')
        if not tier_qs.exists():
            fresh_qs = assessment.questions.exclude(id__in=asked_ids).prefetch_related('options')
            tier_qs = fresh_qs if fresh_qs.exists() else assessment.questions.prefetch_related('options')

        questions = list(tier_qs[: assessment.questions_per_attempt])
        if len(questions) < assessment.questions_per_attempt:
            chosen_ids = {q.pk for q in questions}
            topup = list(
                assessment.questions.exclude(id__in=chosen_ids)
                .prefetch_related('options')[: assessment.questions_per_attempt - len(questions)]
            )
            questions.extend(topup)

        start_key = f'assm_start:{request.user.pk}:{assessment.pk}:{next_attempt}'
        started_iso = cache.get(start_key)
        if not started_iso:
            started_dt = timezone.now()
            started_iso = started_dt.isoformat()
            ttl_seconds = max(3600, (assessment.time_limit_minutes + 15) * 60)
            cache.set(start_key, started_iso, timeout=ttl_seconds)
        else:
            started_dt = parse_datetime(started_iso) or timezone.now()

        expires_at = (
            (started_dt + timedelta(minutes=assessment.time_limit_minutes)).isoformat()
            if assessment.time_limit_minutes > 0
            else None
        )

        return Response(
            {
                'id': assessment.pk,
                'title': assessment.title,
                'assessment_type': assessment.assessment_type,
                'total_marks': str(assessment.total_marks),
                'pass_percentage': str(assessment.pass_percentage),
                'attempt_number': next_attempt,
                'max_attempts': assessment.max_attempts,
                'requires_manual_review': assessment.requires_manual_review,
                'time_limit_minutes': assessment.time_limit_minutes,
                'started_at': started_iso,
                'expires_at': expires_at,
                'questions': AssessmentQuestionSafeSerializer(questions, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class LMSAssessmentSubmitView(APIView):
    """
    Submits quiz/exam answers:
    - Free practice quizzes auto-grade immediately and return per-option right/wrong explanations.
    - Written/Coding/Final exams requiring manual review enter `pending_review` until admin grading.
    """

    permission_classes = [IsLMSPortalUser]

    def post(self, request, assessment_id: int):
        assessment = Assessment.objects.filter(pk=assessment_id, is_published=True).select_related('course').first()
        if not assessment:
            return Response({'detail': 'Assessment not found.'}, status=status.HTTP_404_NOT_FOUND)
        if assessment.access_level == Assessment.AccessLevel.PAID and not user_has_paid_course_access(request.user, assessment.course):
            return Response({'detail': 'Paid access required.'}, status=status.HTTP_403_FORBIDDEN)

        answers_payload = request.data.get('answers', [])
        if not isinstance(answers_payload, list) or not answers_payload:
            return Response({'detail': 'Answers payload is required.'}, status=status.HTTP_400_BAD_REQUEST)

        previous_count = AssessmentAttempt.objects.filter(user=request.user, assessment=assessment).count()
        attempt_number = previous_count + 1
        if attempt_number > assessment.max_attempts:
            return Response({'detail': 'Maximum attempts exhausted.'}, status=status.HTTP_400_BAD_REQUEST)

        start_key = f'assm_start:{request.user.pk}:{assessment.pk}:{attempt_number}'
        started_iso = cache.get(start_key)
        time_taken_seconds = 0
        if started_iso:
            started_dt = parse_datetime(started_iso)
            if started_dt:
                elapsed = timezone.now() - started_dt
                time_taken_seconds = max(0, int(elapsed.total_seconds()))
                if (
                    assessment.time_limit_minutes > 0
                    and elapsed > timedelta(minutes=assessment.time_limit_minutes, seconds=30)
                ):
                    cache.delete(start_key)
                    return Response(
                        {'detail': f'Time limit ({assessment.time_limit_minutes}m) exceeded for this attempt.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

        question_ids = [item.get('question_id') for item in answers_payload if item.get('question_id')]
        questions_map = {
            q.pk: q
            for q in AssessmentQuestion.objects.filter(assessment=assessment, pk__in=question_ids).prefetch_related('options')
        }
        if not questions_map:
            return Response({'detail': 'No valid questions submitted.'}, status=status.HTTP_400_BAD_REQUEST)

        needs_manual = assessment.requires_manual_review or any(
            q.question_format in (AssessmentQuestion.QuestionFormat.WRITTEN, AssessmentQuestion.QuestionFormat.PYTHON_CODING)
            for q in questions_map.values()
        )

        auto_score = Decimal('0.00')
        total_possible = sum((q.marks for q in questions_map.values()), Decimal('0.00')) or assessment.total_marks
        feedback_items = []

        with transaction.atomic():
            attempt = AssessmentAttempt.objects.create(
                user=request.user,
                assessment=assessment,
                attempt_number=attempt_number,
                total_marks=total_possible,
                grading_status=(
                    AssessmentAttempt.GradingStatus.PENDING_REVIEW
                    if needs_manual
                    else AssessmentAttempt.GradingStatus.AUTO_GRADED
                ),
            )

            for item in answers_payload:
                q = questions_map.get(item.get('question_id'))
                if not q:
                    continue
                if q.question_format == AssessmentQuestion.QuestionFormat.MCQ:
                    sel_id = item.get('selected_option_id')
                    option = q.options.filter(pk=sel_id).first()
                    is_correct = bool(option and option.is_correct)
                    marks_awarded = q.marks if is_correct else Decimal('0.00')
                    auto_score += marks_awarded
                    AttemptAnswer.objects.create(
                        attempt=attempt,
                        question=q,
                        selected_option=option,
                        marks_awarded=marks_awarded,
                        is_correct=is_correct,
                    )
                    feedback_items.append({
                        'question_id': q.pk,
                        'is_correct': is_correct,
                        'selected_option_id': option.pk if option else None,
                        'options_feedback': [
                            {
                                'option_id': opt.pk,
                                'option_text': opt.option_text,
                                'is_correct': opt.is_correct,
                                'explanation': opt.explanation,
                            }
                            for opt in q.options.all()
                        ],
                    })
                else:
                    sub_code = str(item.get('submitted_code', ''))
                    exec_out = str(item.get('execution_output', ''))
                    suggested_marks = Decimal('0.00')
                    auto_passed = None
                    if (
                        q.question_format == AssessmentQuestion.QuestionFormat.PYTHON_CODING
                        and q.test_assertions_code.strip()
                        and sub_code.strip()
                    ):
                        test_res = execute_sandbox_code(
                            f'{sub_code}\n\n{q.test_assertions_code}',
                            'python3-scientific',
                        )
                        auto_passed = test_res.ok
                        if test_res.ok:
                            suggested_marks = q.marks
                        badge = '[AUTO-TEST PASS]' if test_res.ok else '[AUTO-TEST FAIL]'
                        auto_trace = '\n'.join(p for p in [badge, test_res.stdout, test_res.stderr] if p)
                        exec_out = f'{exec_out}\n{auto_trace}'.strip() if exec_out else auto_trace

                    AttemptAnswer.objects.create(
                        attempt=attempt,
                        question=q,
                        submitted_code=sub_code,
                        execution_output=exec_out,
                        written_response=sanitize_plain_text(str(item.get('written_response', ''))),
                        marks_awarded=suggested_marks,
                        is_correct=auto_passed,
                    )

            cache.delete(start_key)

            if not needs_manual:
                pct = ((auto_score / total_possible) * Decimal('100.00')).quantize(
                    Decimal('0.01'), rounding=ROUND_HALF_UP
                ) if total_possible > 0 else Decimal('0.00')
                passed = pct >= assessment.pass_percentage
                attempt.score_obtained = auto_score
                attempt.score_percentage = pct
                attempt.passed = passed
                attempt.graded_at = timezone.now()
                attempt.save()
                if passed:
                    record_learner_activity(request.user, assessment.xp_reward)

        cert = None
        if attempt.grading_status == AssessmentAttempt.GradingStatus.AUTO_GRADED and attempt.passed:
            cert = check_and_issue_certificate(request.user, assessment.course)

        return Response(
            {
                'attempt_id': attempt.pk,
                'attempt_number': attempt.attempt_number,
                'grading_status': attempt.grading_status,
                'time_taken_seconds': time_taken_seconds,
                'score_obtained': str(attempt.score_obtained),
                'total_marks': str(attempt.total_marks),
                'score_percentage': str(attempt.score_percentage),
                'passed': attempt.passed,
                'feedback': feedback_items,
                'certificate_code': cert.certificate_code if cert else None,
            },
            status=status.HTTP_201_CREATED,
        )


class AdminPendingGradingListView(APIView):
    """
    Superuser-only endpoint listing assessment attempts awaiting manual grading
    along with submitted Python code, execution output, written responses, and rubrics.
    """

    permission_classes = [IsStrictSuperuser]

    def get(self, request):
        status_filter = request.query_params.get('status', AssessmentAttempt.GradingStatus.PENDING_REVIEW)
        qs = (
            AssessmentAttempt.objects.select_related('user', 'assessment__course')
            .prefetch_related('answers__question')
            .order_by('-attempted_at')
        )
        if status_filter != 'all':
            qs = qs.filter(grading_status=status_filter)

        items = []
        for att in qs[:50]:
            items.append({
                'attempt_id': att.pk,
                'learner_email': att.user.email,
                'course_title': att.assessment.course.title,
                'assessment_title': att.assessment.title,
                'assessment_type': att.assessment.assessment_type,
                'attempt_number': att.attempt_number,
                'max_attempts': att.assessment.max_attempts,
                'total_marks': str(att.total_marks),
                'score_obtained': str(att.score_obtained),
                'score_percentage': str(att.score_percentage),
                'pass_percentage': str(att.assessment.pass_percentage),
                'passed': att.passed,
                'grading_status': att.grading_status,
                'attempted_at': att.attempted_at.isoformat(),
                'answers': [
                    {
                        'question_id': ans.question_id,
                        'question_text': ans.question.question_text,
                        'question_format': ans.question.question_format,
                        'code_snippet': ans.question.code_snippet,
                        'test_assertions_code': ans.question.test_assertions_code,
                        'max_marks': str(ans.question.marks),
                        'rubric': ans.question.grading_keywords_or_rubric,
                        'sample_answer': ans.question.sample_answer,
                        'submitted_code': ans.submitted_code,
                        'execution_output': ans.execution_output,
                        'written_response': ans.written_response,
                        'marks_awarded': str(ans.marks_awarded),
                        'reviewer_feedback': ans.reviewer_feedback,
                        'is_correct': ans.is_correct,
                    }
                    for ans in att.answers.all()
                ],
            })
        return Response({'results': items}, status=status.HTTP_200_OK)


class AdminManualGradeAttemptView(APIView):
    """
    Superuser-only Custom Admin grading console endpoint:
    submits reviewed per-question marks, recalculates total percentage & pass/fail,
    and automatically issues verifiable certificate if all course criteria are met.
    """

    permission_classes = [IsStrictSuperuser]

    def post(self, request, attempt_id: int):
        attempt = AssessmentAttempt.objects.filter(pk=attempt_id).select_related('assessment__course', 'user').first()
        if not attempt:
            return Response({'detail': 'Assessment attempt not found.'}, status=status.HTTP_404_NOT_FOUND)

        grades = request.data.get('grades', [])
        if not isinstance(grades, list) or not grades:
            return Response({'detail': 'Grades list is required.'}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            for entry in grades:
                ans = AttemptAnswer.objects.filter(attempt=attempt, question_id=entry.get('question_id')).select_related('question').first()
                if not ans:
                    continue
                awarded = Decimal(str(entry.get('marks_awarded', '0.00')))
                awarded = max(Decimal('0.00'), min(awarded, ans.question.marks))
                ans.marks_awarded = awarded
                ans.is_correct = awarded >= (ans.question.marks * Decimal('0.5'))
                ans.reviewer_feedback = sanitize_plain_text(str(entry.get('reviewer_feedback', '')))
                ans.save()

            total_obtained = sum((a.marks_awarded for a in attempt.answers.all()), Decimal('0.00'))
            total_marks = attempt.total_marks or attempt.assessment.total_marks
            pct = ((total_obtained / total_marks) * Decimal('100.00')).quantize(
                Decimal('0.01'), rounding=ROUND_HALF_UP
            ) if total_marks > 0 else Decimal('0.00')

            attempt.score_obtained = total_obtained
            attempt.score_percentage = pct
            attempt.passed = pct >= attempt.assessment.pass_percentage
            attempt.grading_status = AssessmentAttempt.GradingStatus.GRADED
            attempt.reviewed_by = request.user
            attempt.graded_at = timezone.now()
            attempt.save()
            log_admin_action(request.user, attempt, CHANGE, f'Manually graded attempt #{attempt.attempt_number}: {pct}%.')

        cert = check_and_issue_certificate(attempt.user, attempt.assessment.course)
        return Response(
            {
                'attempt_id': attempt.pk,
                'score_obtained': str(attempt.score_obtained),
                'score_percentage': str(attempt.score_percentage),
                'passed': attempt.passed,
                'grading_status': attempt.grading_status,
                'certificate_code': cert.certificate_code if cert else None,
            },
            status=status.HTTP_200_OK,
        )


class AdminManualGradeRunCodeView(APIView):
    """Superuser-only sandbox test runner inside Custom Admin CRM grading console."""

    permission_classes = [IsStrictSuperuser]

    def post(self, request):
        code = str(request.data.get('code', ''))
        assertions = str(request.data.get('test_assertions_code', '')).strip()
        if not code.strip():
            return Response({'detail': 'Code is empty.'}, status=status.HTTP_400_BAD_REQUEST)
        combined = f'{code}\n\n{assertions}' if assertions else code
        res = execute_sandbox_code(combined, 'python3-scientific')
        return Response(
            {
                'ok': res.ok,
                'stdout': res.stdout,
                'stderr': res.stderr,
                'plots': res.plots,
            },
            status=status.HTTP_200_OK,
        )


class AdminIssueAccessCodeView(APIView):
    """Superuser endpoint in Custom Admin CRM to generate cryptographically hashed Access Codes."""

    permission_classes = [IsStrictSuperuser]

    def post(self, request):
        raw_code = str(request.data.get('raw_code', '')).strip().upper()
        if len(raw_code) < 6:
            return Response({'detail': 'Access code must be at least 6 characters.'}, status=status.HTTP_400_BAD_REQUEST)

        course = None
        if request.data.get('course_id'):
            course = Course.objects.filter(pk=request.data['course_id']).first()
            if not course:
                return Response({'detail': 'Course not found.'}, status=status.HTTP_404_NOT_FOUND)

        if AccessCode.objects.filter(code_hash=hash_access_code(raw_code)).exists():
            return Response({'detail': 'An identical access code already exists.'}, status=status.HTTP_409_CONFLICT)

        code_obj = AccessCode.issue_raw_code(
            raw_code,
            course=course,
            applies_to_all_paid=bool(request.data.get('applies_to_all_paid', False)),
            assigned_email=str(request.data.get('assigned_email', '')),
            max_uses=int(request.data.get('max_uses', 1)),
            created_by=request.user,
        )
        log_admin_action(request.user, code_obj, ADDITION, f'Issued access code ({code_obj.code_hint}).')
        return Response({'id': code_obj.pk, 'code_hint': code_obj.code_hint}, status=status.HTTP_201_CREATED)


# --- My Progress, Bookmarks & Certificate Verification ---


class LMSMyProgressView(APIView):
    """Pathfinder-inspired personal My Progress dashboard endpoint scoped to request.user."""

    permission_classes = [IsLMSPortalUser]

    def get(self, request):
        stats, _ = LearnerStats.objects.get_or_create(user=request.user)
        enrollments = Enrollment.objects.filter(user=request.user, status=Enrollment.Status.ACTIVE).select_related('course')

        courses_progress = []
        for enr in enrollments:
            attempts = AssessmentAttempt.objects.filter(user=request.user, assessment__course=enr.course).select_related('assessment')
            cert = Certificate.objects.filter(user=request.user, course=enr.course, is_valid=True).first()
            courses_progress.append({
                'course_id': enr.course.pk,
                'course_title': enr.course.title,
                'course_slug': enr.course.slug,
                'access_tier': enr.access_tier,
                'completion_percentage': str(calculate_course_completion_percentage(request.user, enr.course)),
                'exam_attempts': [
                    {
                        'assessment_title': att.assessment.title,
                        'attempt_number': att.attempt_number,
                        'max_attempts': att.assessment.max_attempts,
                        'score_percentage': str(att.score_percentage),
                        'passed': att.passed,
                        'grading_status': att.grading_status,
                    }
                    for att in attempts
                ],
                'certificate_code': cert.certificate_code if cert else None,
            })

        bookmarks = LessonBookmark.objects.filter(user=request.user).select_related('lesson__module__course').order_by('-created_at')
        certificates = Certificate.objects.filter(user=request.user, is_valid=True).select_related('course').prefetch_related('module_scores__module')

        return Response(
            {
                'stats': {
                    'total_xp': stats.total_xp,
                    'current_streak_days': stats.current_streak_days,
                    'longest_streak_days': stats.longest_streak_days,
                },
                'courses': courses_progress,
                'bookmarks': LessonBookmarkSerializer(bookmarks, many=True).data,
                'certificates': CertificatePublicSerializer(certificates, many=True, context={'request': request}).data,
                'wishlist_count': WishlistItem.objects.filter(user=request.user).count(),
                'cart_count': CartItem.objects.filter(user=request.user).count(),
            },
            status=status.HTTP_200_OK,
        )


class LMSPlaygroundExecuteView(APIView):
    """Executes learner code in the hardened Python Scientific Sandbox adapter."""

    permission_classes = [IsLMSPortalUser]
    throttle_classes = [AuthRateThrottle]

    def post(self, request):
        code = str(request.data.get('code', ''))
        runtime = str(request.data.get('runtime_identifier', 'python3-scientific')).strip() or 'python3-scientific'
        if not code.strip():
            return Response({'detail': 'Code cannot be empty.'}, status=status.HTTP_400_BAD_REQUEST)
        result = execute_sandbox_code(code, runtime)
        return Response(
            {
                'ok': result.ok,
                'stdout': result.stdout,
                'stderr': result.stderr,
                'plots': result.plots,
                'runtime': result.runtime,
            },
            status=status.HTTP_200_OK if result.ok else status.HTTP_400_BAD_REQUEST,
        )


class LMSCertificateVerifyView(APIView):
    """Public credential verification endpoint at /api/v1/lms/verify/<code>/."""

    permission_classes = [AllowAny]

    def get(self, request, certificate_code: str):
        cert = (
            Certificate.objects.filter(certificate_code__iexact=certificate_code.strip(), is_valid=True)
            .select_related('user', 'course')
            .prefetch_related('module_scores__module')
            .first()
        )
        if not cert:
            return Response({'detail': 'Certificate not found or revoked.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(CertificatePublicSerializer(cert, context={'request': request}).data, status=status.HTTP_200_OK)
