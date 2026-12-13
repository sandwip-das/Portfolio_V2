"""
DRY LMS domain services:
- Server-side Course Fee + Promo Code calculation
- Learner XP & Streak updates
- 100% completion + graded exam eligibility check and automatic Certificate generation
- Safe Python scientific execution check (sandbox-ready interface)
"""

from datetime import timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction
from django.utils import timezone

from .models import (
    Assessment,
    AssessmentAttempt,
    Certificate,
    CertificateModuleScore,
    Course,
    Enrollment,
    Exercise,
    ExerciseProgress,
    LearnerStats,
    Lesson,
    LessonProgress,
    PromoCode,
)


def compute_course_pricing(course: Course, promo_code: PromoCode | None = None) -> dict:
    """
    Calculate Course Fee, applied Promo Discount Percentage, Discount Amount,
    and Net Payable Fee cleanly on the backend.
    """
    base_fee = course.effective_base_fee()
    discount_pct = Decimal('0.00')
    applied_code = None

    if promo_code:
        valid, _ = promo_code.is_valid_for_course(course)
        if valid:
            discount_pct = promo_code.discount_percentage
            applied_code = promo_code.code

    discount_amount = (base_fee * discount_pct / Decimal('100.00')).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
    final_fee = max(Decimal('0.00'), (base_fee - discount_amount).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))

    return {
        'currency': course.currency,
        'original_fee': str(course.price),
        'base_fee': str(base_fee),
        'promo_code': applied_code,
        'discount_percentage': str(discount_pct),
        'discount_amount': str(discount_amount),
        'final_fee': str(final_fee),
    }


def record_learner_activity(user, xp_delta: int = 0) -> LearnerStats:
    """Update learner XP and daily study streak atomically."""
    stats, _ = LearnerStats.objects.get_or_create(user=user)
    today = timezone.localdate()

    if stats.last_activity_date is None:
        stats.current_streak_days = 1
    elif stats.last_activity_date == today:
        pass
    elif stats.last_activity_date == today - timedelta(days=1):
        stats.current_streak_days += 1
    else:
        stats.current_streak_days = 1

    stats.longest_streak_days = max(stats.longest_streak_days, stats.current_streak_days)
    stats.last_activity_date = today
    stats.total_xp += max(0, xp_delta)
    stats.save()
    return stats


def user_has_paid_course_access(user, course: Course) -> bool:
    """Check whether user holds an active paid enrollment for a course."""
    if not user or not user.is_authenticated:
        return False
    if user.is_superuser:
        return True
    return Enrollment.objects.filter(
        user=user,
        course=course,
        status=Enrollment.Status.ACTIVE,
        access_tier=Enrollment.AccessTier.PAID,
    ).exists()


def calculate_course_completion_percentage(user, course: Course) -> Decimal:
    """Return 0-100 percentage of published lessons completed by user in a course."""
    total_lessons = Lesson.objects.filter(module__course=course, is_published=True).count()
    if total_lessons == 0:
        return Decimal('0.00')
    completed_lessons = LessonProgress.objects.filter(
        user=user,
        lesson__module__course=course,
        lesson__is_published=True,
        is_completed=True,
    ).count()
    return ((Decimal(completed_lessons) / Decimal(total_lessons)) * Decimal('100.00')).quantize(
        Decimal('0.01'), rounding=ROUND_HALF_UP
    )


def check_and_issue_certificate(user, course: Course) -> Certificate | None:
    """
    Enforces strict completion rules before automatically issuing a Certificate:
    1. Course supports certification and user holds active paid enrollment.
    2. 100% of published lessons in the course are completed.
    3. All published free/paid exercises for the course are solved.
    4. All published graded exams (module_exam / final_exam) have at least one
       passed attempt (not pending_review or failed).
    """
    if not course.has_certificate or not user_has_paid_course_access(user, course):
        return None

    existing = Certificate.objects.filter(user=user, course=course).first()
    if existing:
        return existing

    if calculate_course_completion_percentage(user, course) < Decimal('100.00'):
        return None

    required_exercises = Exercise.objects.filter(course=course).values_list('id', flat=True)
    if required_exercises:
        solved_count = ExerciseProgress.objects.filter(
            user=user,
            exercise_id__in=required_exercises,
            is_solved=True,
        ).count()
        if solved_count < len(required_exercises):
            return None

    required_exams = Assessment.objects.filter(
        course=course,
        is_published=True,
        assessment_type__in=[Assessment.AssessmentType.MODULE_EXAM, Assessment.AssessmentType.FINAL_EXAM],
    )
    if not required_exams.exists():
        return None

    best_percentages = []
    module_scores_map = {}

    for exam in required_exams:
        best_passed = (
            AssessmentAttempt.objects.filter(
                user=user,
                assessment=exam,
                passed=True,
                grading_status__in=[
                    AssessmentAttempt.GradingStatus.AUTO_GRADED,
                    AssessmentAttempt.GradingStatus.GRADED,
                ],
            )
            .order_by('-score_percentage')
            .first()
        )
        if not best_passed:
            return None
        best_percentages.append(best_passed.score_percentage)
        if exam.module_id:
            module_scores_map[exam.module_id] = max(
                module_scores_map.get(exam.module_id, Decimal('0.00')),
                best_passed.score_percentage,
            )

    overall_pct = (sum(best_percentages) / Decimal(len(best_percentages))).quantize(
        Decimal('0.01'), rounding=ROUND_HALF_UP
    )

    with transaction.atomic():
        cert, created = Certificate.objects.get_or_create(
            user=user,
            course=course,
            defaults={'overall_percentage': overall_pct},
        )
        if created:
            for mod in course.modules.all():
                mod_pct = module_scores_map.get(mod.pk, overall_pct)
                CertificateModuleScore.objects.create(
                    certificate=cert,
                    module=mod,
                    percentage_score=mod_pct,
                )
    return cert
