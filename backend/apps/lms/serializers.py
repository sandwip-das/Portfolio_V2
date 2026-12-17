"""Serializers for Python-first LMS catalog, Wishlist, Cart/Promo breakdown, Lessons, Assessments, and Certificates."""

from rest_framework import serializers

from apps.common.sanitizers import sanitize_plain_text

from .models import (
    Assessment,
    AssessmentAttempt,
    AssessmentQuestion,
    CartItem,
    Certificate,
    CertificateModuleScore,
    Course,
    CourseCategory,
    Exercise,
    LMSSiteSettings,
    Lesson,
    LessonBookmark,
    LessonCodeExample,
    LessonImage,
    Module,
    ProgrammingLanguage,
    PythonLibrary,
    QuestionOption,
    WishlistItem,
)
from .services import compute_course_pricing


class LMSSiteSettingsPublicSerializer(serializers.ModelSerializer):
    class Meta:
        model = LMSSiteSettings
        exclude = ('id', 'updated_at', 'updated_by')


class ProgrammingLanguageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProgrammingLanguage
        fields = ['id', 'name', 'slug', 'runtime_identifier', 'is_active', 'is_default']


class PythonLibrarySerializer(serializers.ModelSerializer):
    class Meta:
        model = PythonLibrary
        fields = ['id', 'display_name', 'package_name', 'description', 'is_preloaded']


class CourseCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = CourseCategory
        fields = ['id', 'name', 'slug', 'icon_class', 'description', 'display_order']


class LessonOutlineSerializer(serializers.ModelSerializer):
    effective_access = serializers.SerializerMethodField()

    class Meta:
        model = Lesson
        fields = ['id', 'title', 'slug', 'display_order', 'access_level', 'effective_access', 'estimated_minutes']

    def get_effective_access(self, obj):
        return obj.effective_access_level()


class ModuleOutlineSerializer(serializers.ModelSerializer):
    lessons = LessonOutlineSerializer(many=True, read_only=True)

    class Meta:
        model = Module
        fields = ['id', 'title', 'description', 'access_level', 'display_order', 'lessons']


class CourseSummarySerializer(serializers.ModelSerializer):
    category = CourseCategorySerializer(read_only=True)
    primary_language = ProgrammingLanguageSerializer(read_only=True)
    pricing = serializers.SerializerMethodField()
    is_wishlisted = serializers.SerializerMethodField()
    is_in_cart = serializers.SerializerMethodField()

    class Meta:
        model = Course
        fields = [
            'id',
            'title',
            'short_nav_label',
            'slug',
            'short_description',
            'thumbnail',
            'level',
            'course_type',
            'price',
            'discount_price',
            'currency',
            'pricing',
            'has_certificate',
            'is_featured_on_home',
            'show_in_tech_bar',
            'category',
            'primary_language',
            'is_wishlisted',
            'is_in_cart',
        ]

    def get_pricing(self, obj):
        return compute_course_pricing(obj)

    def get_is_wishlisted(self, obj):
        wishlisted_ids = self.context.get('wishlisted_course_ids')
        if wishlisted_ids is not None:
            return obj.pk in wishlisted_ids
        return False

    def get_is_in_cart(self, obj):
        cart_ids = self.context.get('cart_course_ids')
        if cart_ids is not None:
            return obj.pk in cart_ids
        return False


class AssessmentOutlineSerializer(serializers.ModelSerializer):
    """Zero-leak assessment outline shown inside course navigation pane."""

    class Meta:
        model = Assessment
        fields = [
            'id',
            'module',
            'lesson',
            'title',
            'assessment_type',
            'access_level',
            'total_marks',
            'pass_percentage',
            'questions_per_attempt',
            'max_attempts',
            'requires_manual_review',
            'time_limit_minutes',
        ]


class CourseDetailSerializer(CourseSummarySerializer):
    modules = ModuleOutlineSerializer(many=True, read_only=True)
    assessments = serializers.SerializerMethodField()
    module_exercises = serializers.SerializerMethodField()

    class Meta(CourseSummarySerializer.Meta):
        fields = CourseSummarySerializer.Meta.fields + [
            'overview',
            'seo_meta_description',
            'modules',
            'assessments',
            'module_exercises',
        ]

    def get_assessments(self, obj):
        qs = obj.assessments.filter(is_published=True).order_by('display_order', 'id')
        return AssessmentOutlineSerializer(qs, many=True).data

    def get_module_exercises(self, obj):
        qs = obj.exercises.filter(lesson__isnull=True).order_by('display_order', 'id')
        return ExerciseSafeSerializer(qs, many=True).data


class LessonImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = LessonImage
        fields = ['id', 'image', 'caption', 'alt_text', 'insert_after_paragraph', 'position_alignment', 'display_size', 'display_order']


class LessonCodeExampleSerializer(serializers.ModelSerializer):
    language = ProgrammingLanguageSerializer(read_only=True)
    libraries = PythonLibrarySerializer(many=True, read_only=True)

    class Meta:
        model = LessonCodeExample
        fields = [
            'id',
            'block_type',
            'title',
            'description',
            'starter_code',
            'expected_output',
            'supports_plot_output',
            'is_runnable',
            'insert_after_paragraph',
            'language',
            'libraries',
        ]


class ExerciseSafeSerializer(serializers.ModelSerializer):
    """Learner-safe exercise serializer (strips hidden test assertions & answer text)."""

    class Meta:
        model = Exercise
        fields = ['id', 'module', 'title', 'prompt', 'exercise_type', 'code_template', 'hint', 'access_level', 'xp_reward', 'display_order']


class LessonDetailSerializer(serializers.ModelSerializer):
    positioned_images = LessonImageSerializer(many=True, read_only=True)
    code_examples = LessonCodeExampleSerializer(many=True, read_only=True)
    exercises = ExerciseSafeSerializer(many=True, read_only=True)
    effective_access = serializers.SerializerMethodField()

    class Meta:
        model = Lesson
        fields = [
            'id',
            'module',
            'title',
            'subtitle',
            'slug',
            'access_level',
            'effective_access',
            'text_content',
            'youtube_video_url',
            'video_duration_seconds',
            'attachment_file',
            'xp_reward',
            'estimated_minutes',
            'positioned_images',
            'code_examples',
            'exercises',
        ]

    def get_effective_access(self, obj):
        return obj.effective_access_level()


class QuestionOptionSafeSerializer(serializers.ModelSerializer):
    """Strips is_correct and pre-submission explanation before grading."""

    class Meta:
        model = QuestionOption
        fields = ['id', 'option_text', 'display_order']


class AssessmentQuestionSafeSerializer(serializers.ModelSerializer):
    """Strips grading rubrics, sample answers, and hidden coding test assertions."""

    options = QuestionOptionSafeSerializer(many=True, read_only=True)

    class Meta:
        model = AssessmentQuestion
        fields = ['id', 'question_format', 'pool_tier', 'question_text', 'code_snippet', 'starter_code', 'marks', 'options']


class WishlistItemSerializer(serializers.ModelSerializer):
    course = CourseSummarySerializer(read_only=True)

    class Meta:
        model = WishlistItem
        fields = ['id', 'course', 'created_at']


class CartItemSerializer(serializers.ModelSerializer):
    course = CourseSummarySerializer(read_only=True)
    pricing = serializers.SerializerMethodField()

    class Meta:
        model = CartItem
        fields = ['id', 'course', 'pricing', 'added_at']

    def get_pricing(self, obj):
        return compute_course_pricing(obj.course, obj.promo_code)


class CertificateModuleScoreSerializer(serializers.ModelSerializer):
    module_title = serializers.CharField(source='module.title', read_only=True)

    class Meta:
        model = CertificateModuleScore
        fields = ['module_title', 'percentage_score']


class CertificatePublicSerializer(serializers.ModelSerializer):
    recipient_name = serializers.SerializerMethodField()
    course_title = serializers.CharField(source='course.title', read_only=True)
    module_scores = CertificateModuleScoreSerializer(many=True, read_only=True)
    academy_name = serializers.SerializerMethodField()
    issuer_name = serializers.SerializerMethodField()
    issuer_title = serializers.SerializerMethodField()
    signature_image = serializers.SerializerMethodField()
    seal_image = serializers.SerializerMethodField()

    class Meta:
        model = Certificate
        fields = [
            'certificate_code',
            'recipient_name',
            'course_title',
            'overall_percentage',
            'issued_at',
            'is_valid',
            'module_scores',
            'academy_name',
            'issuer_name',
            'issuer_title',
            'signature_image',
            'seal_image',
        ]

    def get_recipient_name(self, obj):
        full = f'{obj.user.first_name} {obj.user.last_name}'.strip()
        return full or obj.user.username

    def _lms_settings(self):
        return LMSSiteSettings.get_solo()

    def get_academy_name(self, obj):
        return self._lms_settings().academy_name

    def get_issuer_name(self, obj):
        return self._lms_settings().certificate_issuer_name

    def get_issuer_title(self, obj):
        return self._lms_settings().certificate_issuer_title

    def _abs_url(self, field_file):
        if not field_file or not field_file.name:
            return None
        req = self.context.get('request')
        return req.build_absolute_uri(field_file.url) if req else field_file.url

    def get_signature_image(self, obj):
        return self._abs_url(self._lms_settings().certificate_signature_image)

    def get_seal_image(self, obj):
        return self._abs_url(self._lms_settings().certificate_seal_image)


class LessonBookmarkSerializer(serializers.ModelSerializer):
    lesson_title = serializers.CharField(source='lesson.title', read_only=True)
    course_slug = serializers.CharField(source='lesson.module.course.slug', read_only=True)

    class Meta:
        model = LessonBookmark
        fields = ['id', 'lesson', 'lesson_title', 'course_slug', 'personal_note', 'created_at']

    def validate_personal_note(self, value):
        return sanitize_plain_text(value)
