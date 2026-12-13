"""
Customized Django Admin for LMS Academy:
- Sequential domain ordering via register_app_model_order('lms', ...)
- Integrated Course Fee + Inline Promo Code management showing live Discount % and Final Fee
- Module, LessonImage, LessonCodeExample, AssessmentQuestion, QuestionOption inlines
- Cryptographic Access Code issuing & Exam Manual Review visibility
"""

from django import forms
from django.contrib import admin
from django.utils.html import format_html

from apps.common.admin_mixins import AuditAdminMixin, SingletonAdminMixin, register_app_model_order

from .models import (
    AccessCode,
    Assessment,
    AssessmentAttempt,
    AssessmentQuestion,
    CartItem,
    Certificate,
    CertificateModuleScore,
    CodeRedemption,
    Course,
    CourseCategory,
    Enrollment,
    ExampleLibrary,
    Exercise,
    LMSSiteSettings,
    Lesson,
    LessonBookmark,
    LessonCodeExample,
    LessonImage,
    Module,
    ProgrammingLanguage,
    PromoCode,
    PythonLibrary,
    QuestionOption,
    WishlistItem,
)
from .services import compute_course_pricing

LMS_MODEL_ORDER = {
    'LMSSiteSettings': 1,
    'ProgrammingLanguage': 2,
    'PythonLibrary': 3,
    'CourseCategory': 4,
    'Course': 5,
    'PromoCode': 6,
    'Module': 7,
    'Lesson': 8,
    'Exercise': 9,
    'Assessment': 10,
    'AssessmentQuestion': 11,
    'QuestionOption': 12,
    'AccessCode': 13,
    'Enrollment': 14,
    'WishlistItem': 15,
    'CartItem': 16,
    'CodeRedemption': 17,
    'AssessmentAttempt': 18,
    'LessonBookmark': 19,
    'Certificate': 20,
}
register_app_model_order('lms', LMS_MODEL_ORDER)


@admin.register(LMSSiteSettings)
class LMSSiteSettingsAdmin(SingletonAdminMixin, AuditAdminMixin, admin.ModelAdmin):
    readonly_fields = ('updated_at', 'updated_by')
    fieldsets = (
        ('Domain & Academy Identity', {
            'fields': ('app_base_url', 'custom_domain', 'portfolio_home_url', 'lms_title', 'academy_name', 'logo', 'favicon'),
        }),
        ('Hero, Header & Feature Toggles', {
            'fields': (
                'hero_heading', 'hero_subtitle', 'search_placeholder',
                'show_courses_dropdown', 'show_tech_topbar', 'enable_wishlist', 'enable_cart_and_promo',
                'default_theme', 'allow_theme_toggle', 'enable_code_playground', 'enable_latex_math', 'enable_xp_and_streak',
            ),
        }),
        ('Email Gate & Checkout Settings', {
            'fields': (
                'require_login_for_access', 'auth_gate_heading', 'auth_gate_message',
                'default_currency', 'checkout_code_instructions_text',
            ),
        }),
        ('Certificates, Footer & SEO', {
            'classes': ('collapse',),
            'fields': (
                'certificate_issuer_name', 'certificate_issuer_title',
                'certificate_signature_image', 'certificate_seal_image',
                'back_to_portfolio_label', 'footer_text', 'seo_meta_description', 'seo_og_image', 'ui_config_json',
            ),
        }),
        ('Audit', {'classes': ('collapse',), 'fields': ('updated_at', 'updated_by')}),
    )


@admin.register(ProgrammingLanguage)
class ProgrammingLanguageAdmin(admin.ModelAdmin):
    list_display = ('name', 'slug', 'runtime_identifier', 'is_active', 'is_default', 'display_order')
    list_editable = ('is_active', 'display_order')
    prepopulated_fields = {'slug': ('name',)}
    search_fields = ('name', 'runtime_identifier')


@admin.register(PythonLibrary)
class PythonLibraryAdmin(admin.ModelAdmin):
    list_display = ('display_name', 'package_name', 'is_preloaded', 'display_order')
    list_editable = ('is_preloaded', 'display_order')
    search_fields = ('display_name', 'package_name')


@admin.register(CourseCategory)
class CourseCategoryAdmin(admin.ModelAdmin):
    list_display = ('name', 'slug', 'is_active', 'display_order')
    list_editable = ('is_active', 'display_order')
    prepopulated_fields = {'slug': ('name',)}
    search_fields = ('name', 'slug')


class ModuleInline(admin.TabularInline):
    model = Module
    extra = 1
    fields = ('title', 'access_level', 'display_order')


class PromoCodeInline(admin.TabularInline):
    """Allows maintaining Promo Codes & Discount % directly alongside Course Fee in CourseAdmin."""

    model = PromoCode
    extra = 1
    fields = ('code', 'discount_percentage', 'net_fee_preview', 'max_uses', 'used_count', 'is_active', 'valid_from', 'valid_until')
    readonly_fields = ('used_count', 'net_fee_preview')

    @admin.display(description='Net Payable Fee')
    def net_fee_preview(self, obj):
        if not obj.pk or not obj.course_id:
            return '-'
        pricing = compute_course_pricing(obj.course, obj)
        return f"{pricing['currency']} {pricing['final_fee']} ({pricing['discount_percentage']}% off)"


@admin.register(Course)
class CourseAdmin(admin.ModelAdmin):
    list_display = (
        'title', 'category', 'course_type', 'price', 'discount_price',
        'currency', 'active_promos_summary', 'is_published', 'display_order',
    )
    list_filter = ('course_type', 'level', 'is_published', 'is_featured_on_home', 'category')
    list_editable = ('price', 'discount_price', 'is_published', 'display_order')
    prepopulated_fields = {'slug': ('title',)}
    search_fields = ('title', 'short_nav_label', 'short_description')
    inlines = [PromoCodeInline, ModuleInline]

    @admin.display(description='Promo Codes')
    def active_promos_summary(self, obj):
        promos = obj.promo_codes.filter(is_active=True)[:3]
        if not promos:
            return '-'
        return ', '.join(f'{p.code} (-{p.discount_percentage}%)' for p in promos)


@admin.register(PromoCode)
class PromoCodeAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = (
        'code', 'scope_display', 'course_fee_display', 'discount_percentage',
        'final_fee_display', 'used_count', 'max_uses', 'is_active', 'valid_until',
    )
    list_filter = ('is_active', 'applies_to_all_courses', 'course')
    list_editable = ('discount_percentage', 'is_active')
    search_fields = ('code', 'description', 'course__title')
    readonly_fields = ('used_count', 'created_at', 'updated_at')

    @admin.display(description='Scope')
    def scope_display(self, obj):
        return 'All Paid Courses' if obj.applies_to_all_courses else (obj.course.title if obj.course_id else '-')

    @admin.display(description='Course Fee')
    def course_fee_display(self, obj):
        if not obj.course_id:
            return 'Varies'
        return f'{obj.course.currency} {obj.course.effective_base_fee()}'

    @admin.display(description='Final Fee After Promo')
    def final_fee_display(self, obj):
        if not obj.course_id:
            return f'-{obj.discount_percentage}%'
        pricing = compute_course_pricing(obj.course, obj)
        return f"{pricing['currency']} {pricing['final_fee']}"


@admin.register(Module)
class ModuleAdmin(admin.ModelAdmin):
    list_display = ('title', 'course', 'access_level', 'display_order')
    list_filter = ('access_level', 'course')
    list_editable = ('access_level', 'display_order')
    search_fields = ('title', 'course__title')


class LessonImageInline(admin.TabularInline):
    model = LessonImage
    extra = 1
    fields = ('image', 'caption', 'alt_text', 'insert_after_paragraph', 'position_alignment', 'display_size', 'display_order')


class LessonCodeExampleInline(admin.StackedInline):
    model = LessonCodeExample
    extra = 0


@admin.register(Lesson)
class LessonAdmin(admin.ModelAdmin):
    list_display = ('title', 'module', 'access_level', 'xp_reward', 'is_published', 'display_order')
    list_filter = ('access_level', 'is_published', 'module__course')
    list_editable = ('access_level', 'is_published', 'display_order')
    prepopulated_fields = {'slug': ('title',)}
    search_fields = ('title', 'text_content')
    inlines = [LessonImageInline, LessonCodeExampleInline]


@admin.register(Exercise)
class ExerciseAdmin(admin.ModelAdmin):
    list_display = ('title', 'course', 'module', 'lesson', 'exercise_type', 'access_level', 'xp_reward', 'display_order')
    list_filter = ('exercise_type', 'access_level', 'course')
    list_editable = ('access_level', 'xp_reward', 'display_order')
    search_fields = ('title', 'prompt')


class QuestionOptionInline(admin.TabularInline):
    model = QuestionOption
    extra = 4
    fields = ('option_text', 'is_correct', 'explanation', 'display_order')


class AssessmentQuestionInline(admin.StackedInline):
    model = AssessmentQuestion
    extra = 0
    fields = (
        'question_format',
        'pool_tier',
        'question_text',
        'code_snippet',
        'starter_code',
        'test_assertions_code',
        'grading_keywords_or_rubric',
        'sample_answer',
        'marks',
        'display_order',
    )


@admin.register(Assessment)
class AssessmentAdmin(admin.ModelAdmin):
    list_display = (
        'title', 'course', 'assessment_type', 'access_level',
        'total_marks', 'pass_percentage', 'max_attempts', 'requires_manual_review', 'is_published',
    )
    list_filter = ('assessment_type', 'access_level', 'requires_manual_review', 'is_published', 'course')
    search_fields = ('title', 'course__title')
    inlines = [AssessmentQuestionInline]


@admin.register(AssessmentQuestion)
class AssessmentQuestionAdmin(admin.ModelAdmin):
    list_display = ('assessment', 'question_format', 'pool_tier', 'marks', 'display_order')
    list_filter = ('question_format', 'pool_tier', 'assessment__course')
    search_fields = ('question_text', 'assessment__title')
    inlines = [QuestionOptionInline]


@admin.register(QuestionOption)
class QuestionOptionAdmin(admin.ModelAdmin):
    list_display = ('question', 'option_text', 'is_correct', 'display_order')
    list_filter = ('is_correct', 'question__assessment')
    list_editable = ('is_correct', 'display_order')
    search_fields = ('option_text', 'question__question_text')


@admin.register(Enrollment)
class EnrollmentAdmin(admin.ModelAdmin):
    list_display = ('user', 'course', 'access_tier', 'unlock_source', 'status', 'enrolled_at')
    list_filter = ('access_tier', 'unlock_source', 'status', 'course')
    list_editable = ('access_tier', 'status')
    search_fields = ('user__email', 'course__title')


@admin.register(LessonBookmark)
class LessonBookmarkAdmin(admin.ModelAdmin):
    list_display = ('user', 'lesson', 'created_at')
    search_fields = ('user__email', 'lesson__title', 'personal_note')


class AccessCodeAdminForm(forms.ModelForm):
    raw_code_input = forms.CharField(
        required=False,
        help_text='Enter a plain unlock code when creating (it is hashed with HMAC-SHA256 before saving).',
    )

    class Meta:
        model = AccessCode
        fields = ('course', 'applies_to_all_paid', 'assigned_email', 'max_uses', 'is_active', 'expires_at')


@admin.register(AccessCode)
class AccessCodeAdmin(admin.ModelAdmin):
    form = AccessCodeAdminForm
    list_display = ('code_hint', 'course', 'applies_to_all_paid', 'assigned_email', 'used_count', 'max_uses', 'is_active', 'expires_at')
    list_filter = ('is_active', 'applies_to_all_paid', 'course')
    search_fields = ('code_hint', 'assigned_email')
    readonly_fields = ('code_hash', 'code_hint', 'used_count', 'created_by', 'created_at')

    def save_model(self, request, obj, form, change):
        raw_code = form.cleaned_data.get('raw_code_input', '').strip()
        if raw_code:
            from .models import hash_access_code

            cleaned = raw_code.upper()
            obj.code_hash = hash_access_code(cleaned)
            obj.code_hint = f'****{cleaned[-4:]}' if len(cleaned) >= 4 else '****'
        if not obj.created_by_id:
            obj.created_by = request.user
        super().save_model(request, obj, form, change)


@admin.register(WishlistItem)
class WishlistItemAdmin(admin.ModelAdmin):
    list_display = ('user', 'course', 'created_at')
    search_fields = ('user__email', 'course__title')


@admin.register(CartItem)
class CartItemAdmin(admin.ModelAdmin):
    list_display = ('user', 'course', 'promo_code', 'added_at')
    search_fields = ('user__email', 'course__title', 'promo_code__code')


@admin.register(CodeRedemption)
class CodeRedemptionAdmin(admin.ModelAdmin):
    list_display = ('access_code', 'enrollment', 'promo_code', 'original_fee_snapshot', 'discount_percentage_snapshot', 'final_fee_snapshot', 'redeemed_at')
    date_hierarchy = 'redeemed_at'
    readonly_fields = ('access_code', 'enrollment', 'promo_code', 'original_fee_snapshot', 'discount_percentage_snapshot', 'final_fee_snapshot', 'ip_address', 'redeemed_at')


@admin.register(AssessmentAttempt)
class AssessmentAttemptAdmin(admin.ModelAdmin):
    list_display = ('user', 'assessment', 'attempt_number', 'score_obtained', 'total_marks', 'score_percentage', 'passed', 'grading_status', 'attempted_at')
    list_filter = ('grading_status', 'passed', 'assessment__assessment_type')
    search_fields = ('user__email', 'assessment__title')


class CertificateModuleScoreInline(admin.TabularInline):
    model = CertificateModuleScore
    extra = 0
    readonly_fields = ('module', 'percentage_score')


@admin.register(Certificate)
class CertificateAdmin(admin.ModelAdmin):
    list_display = ('certificate_code', 'user', 'course', 'overall_percentage', 'is_valid', 'issued_at')
    list_filter = ('is_valid', 'course')
    search_fields = ('certificate_code', 'user__email', 'course__title')
    readonly_fields = ('certificate_code', 'issued_at')
    inlines = [CertificateModuleScoreInline]
