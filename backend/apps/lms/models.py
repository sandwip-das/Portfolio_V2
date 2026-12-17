"""
Python-first Scientific, AI, and Physics LMS 3NF models.
Includes Wishlist, Add-to-Cart, integrated Promo Code discounts, hashed Access Codes,
multi-format 3-retake exams with manual grading, My Progress tracking, and auto-certificates.
"""

import hashlib
import hmac
import uuid
from decimal import Decimal

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone
from django.utils.text import slugify

from apps.common.models import PositionedImageModel, SingletonModel
from apps.common.sanitizers import sanitize_html, sanitize_plain_text


def hash_access_code(raw_code: str) -> str:
    """Compute a deterministic HMAC-SHA256 digest of a raw access code for safe O(1) lookups."""
    normalized = (raw_code or '').strip().upper().encode('utf-8')
    key = settings.SECRET_KEY.encode('utf-8')
    return hmac.new(key, normalized, hashlib.sha256).hexdigest()


class LMSSiteSettings(SingletonModel):
    """Singleton configuration governing standalone LMS branding, Wishlist/Cart toggles, gate, and certificates."""

    class ThemeMode(models.TextChoices):
        DARK = 'dark', 'Dark Mode'
        LIGHT = 'light', 'Light Mode'

    app_base_url = models.URLField(max_length=255, default='http://localhost:3000/lms')
    custom_domain = models.CharField(max_length=160, blank=True, default='')
    portfolio_home_url = models.URLField(max_length=255, default='http://localhost:3000')

    require_login_for_access = models.BooleanField(default=True)
    auth_gate_heading = models.CharField(max_length=160, default='Sign in to start learning')
    auth_gate_message = models.TextField(
        default='Sign in with your email to access Python lessons, interactive playground, Wishlist, Cart, quizzes, and certificates.',
    )

    lms_title = models.CharField(max_length=160, default='Python Scientific & Physics LMS')
    academy_name = models.CharField(max_length=120, default='Scientific Computing Academy')
    logo = models.ImageField(upload_to='site/lms/', blank=True, null=True)
    favicon = models.ImageField(upload_to='site/lms/', blank=True, null=True)
    hero_heading = models.CharField(max_length=200, default='Learn Python, Data Science, ML & Physics')
    hero_subtitle = models.TextField(
        default='Hands-on tutorials, interactive Python scientific computing playground, and verified certification.',
    )
    search_placeholder = models.CharField(max_length=120, default='Search courses, libraries, or physics topics...')

    show_courses_dropdown = models.BooleanField(default=True)
    show_tech_topbar = models.BooleanField(default=True)
    enable_wishlist = models.BooleanField(default=True)
    enable_cart_and_promo = models.BooleanField(default=True)

    default_theme = models.CharField(max_length=12, choices=ThemeMode.choices, default=ThemeMode.DARK)
    allow_theme_toggle = models.BooleanField(default=True)
    enable_code_playground = models.BooleanField(default=True)
    enable_latex_math = models.BooleanField(default=True)
    enable_xp_and_streak = models.BooleanField(default=True)

    certificate_issuer_name = models.CharField(max_length=120, default='Lead Instructor')
    certificate_issuer_title = models.CharField(max_length=120, default='Founder & Researcher')
    certificate_signature_image = models.ImageField(upload_to='site/lms/cert/', blank=True, null=True)
    certificate_seal_image = models.ImageField(upload_to='site/lms/cert/', blank=True, null=True)

    default_currency = models.CharField(max_length=12, default='BDT')
    checkout_code_instructions_text = models.TextField(
        default='Apply any promo code to calculate your net course fee, contact the instructor to obtain an Access Code, and verify it below to unlock paid content.',
    )
    back_to_portfolio_label = models.CharField(max_length=60, default='Back to Portfolio')
    footer_text = models.CharField(max_length=220, default='Portfolio V2 Scientific LMS')
    seo_meta_description = models.CharField(max_length=300, blank=True, default='')
    seo_og_image = models.ImageField(upload_to='site/lms/seo/', blank=True, null=True)
    ui_config_json = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = 'lms_site_settings'
        verbose_name = 'LMS Site Settings'
        verbose_name_plural = 'LMS Site Settings'

    def __str__(self) -> str:
        return f'{self.lms_title} Settings'


class ProgrammingLanguage(models.Model):
    """Normalized catalog of playground runtimes (Python active initially; Fortran/C++ extensible)."""

    name = models.CharField(max_length=60, unique=True)
    slug = models.SlugField(max_length=80, unique=True, blank=True)
    runtime_identifier = models.CharField(max_length=60, default='python3-scientific')
    is_active = models.BooleanField(default=True)
    is_default = models.BooleanField(default=False)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = 'lms_programming_language'
        ordering = ['display_order', 'name']
        indexes = [
            models.Index(fields=['is_active', 'display_order'], name='lms_lang_act_ord_idx'),
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name


class PythonLibrary(models.Model):
    """Normalized registry of scientific Python packages supported by the hybrid playground."""

    display_name = models.CharField(max_length=80, unique=True)
    package_name = models.CharField(max_length=80, unique=True)
    description = models.CharField(max_length=255, blank=True, default='')
    is_preloaded = models.BooleanField(default=True)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = 'lms_python_library'
        verbose_name_plural = 'Python Libraries'
        ordering = ['display_order', 'display_name']

    def __str__(self) -> str:
        return f'{self.display_name} ({self.package_name})'


class CourseCategory(models.Model):
    """Tracks such as Core Python, Data Science, ML/DL, Solid State Physics, Quantum Physics."""

    name = models.CharField(max_length=120, unique=True)
    slug = models.SlugField(max_length=140, unique=True, blank=True)
    icon_class = models.CharField(max_length=80, blank=True, default='fas fa-atom')
    description = models.TextField(blank=True, default='')
    display_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'lms_course_category'
        verbose_name_plural = 'Course Categories'
        ordering = ['display_order', 'name']
        indexes = [
            models.Index(fields=['is_active', 'display_order'], name='lms_cat_act_ord_idx'),
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name


class Course(models.Model):
    """Master LMS course supporting free, paid, or hybrid (free + paid) models."""

    class Level(models.TextChoices):
        BEGINNER = 'beginner', 'Beginner'
        INTERMEDIATE = 'intermediate', 'Intermediate'
        ADVANCED = 'advanced', 'Advanced'

    class CourseType(models.TextChoices):
        FREE = 'free', 'Free'
        PAID = 'paid', 'Paid'
        HYBRID = 'hybrid', 'Free + Paid'

    category = models.ForeignKey(CourseCategory, on_delete=models.PROTECT, related_name='courses')
    instructor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='instructed_courses')
    primary_language = models.ForeignKey(ProgrammingLanguage, on_delete=models.PROTECT, related_name='courses')

    title = models.CharField(max_length=200)
    short_nav_label = models.CharField(max_length=40, help_text='Short uppercase bar label e.g. NUMPY, QUANTUM')
    slug = models.SlugField(max_length=220, unique=True, blank=True)
    short_description = models.TextField()
    overview = models.TextField(blank=True, default='')
    thumbnail = models.ImageField(upload_to='lms/courses/%Y/%m/', blank=True, null=True)
    level = models.CharField(max_length=20, choices=Level.choices, default=Level.BEGINNER)
    course_type = models.CharField(max_length=16, choices=CourseType.choices, default=CourseType.FREE)

    price = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'), validators=[MinValueValidator(Decimal('0.00'))])
    discount_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(Decimal('0.00'))],
    )
    currency = models.CharField(max_length=12, default='BDT')

    has_certificate = models.BooleanField(default=True)
    is_featured_on_home = models.BooleanField(default=False)
    show_in_tech_bar = models.BooleanField(default=True)
    is_published = models.BooleanField(default=False)
    seo_meta_description = models.CharField(max_length=300, blank=True, default='')
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'lms_course'
        ordering = ['display_order', 'id']
        indexes = [
            models.Index(fields=['is_published', 'course_type', 'display_order'], name='lms_course_pub_type_ord_idx'),
            models.Index(fields=['category', 'is_published'], name='lms_course_cat_pub_idx'),
            models.Index(fields=['is_featured_on_home', 'is_published'], name='lms_course_home_pub_idx'),
            models.Index(fields=['show_in_tech_bar'], name='lms_course_techbar_idx'),
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.title) or 'course'
            slug = base
            counter = 1
            while Course.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug = f'{base}-{counter}'
                counter += 1
            self.slug = slug
        self.overview = sanitize_html(self.overview)
        self.short_description = sanitize_plain_text(self.short_description)
        super().save(*args, **kwargs)

    def effective_base_fee(self) -> Decimal:
        """Return active offer discount_price if set below price, otherwise base price."""
        if self.course_type == self.CourseType.FREE:
            return Decimal('0.00')
        if self.discount_price is not None and self.discount_price < self.price:
            return self.discount_price
        return self.price

    def __str__(self) -> str:
        return self.title


class Module(models.Model):
    """Sequential course module manually assigned Free or Paid tier by admin."""

    class AccessLevel(models.TextChoices):
        FREE = 'free', 'Free'
        PAID = 'paid', 'Paid'

    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='modules')
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, default='')
    access_level = models.CharField(max_length=12, choices=AccessLevel.choices, default=AccessLevel.FREE)
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'lms_module'
        ordering = ['display_order', 'id']
        indexes = [
            models.Index(fields=['course', 'display_order'], name='lms_mod_course_ord_idx'),
            models.Index(fields=['course', 'access_level'], name='lms_mod_course_acc_idx'),
        ]

    def __str__(self) -> str:
        return f'{self.course.title} :: {self.title}'


class Lesson(models.Model):
    """Sub-menu topic rendered inside the Course Navigation Pane and Main Content Workspace."""

    class AccessLevel(models.TextChoices):
        FREE = 'free', 'Free'
        PAID = 'paid', 'Paid'

    module = models.ForeignKey(Module, on_delete=models.CASCADE, related_name='lessons')
    title = models.CharField(max_length=200)
    subtitle = models.CharField(max_length=260, blank=True, default='')
    slug = models.SlugField(max_length=220, blank=True)
    display_order = models.PositiveIntegerField(default=0)
    access_level = models.CharField(max_length=12, choices=AccessLevel.choices, default=AccessLevel.FREE)
    text_content = models.TextField()
    youtube_video_url = models.URLField(max_length=350, blank=True, default='')
    video_duration_seconds = models.PositiveIntegerField(default=0)
    attachment_file = models.FileField(upload_to='lms/attachments/%Y/%m/', blank=True, null=True)
    xp_reward = models.PositiveIntegerField(default=10)
    estimated_minutes = models.PositiveSmallIntegerField(default=10)
    is_published = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'lms_lesson'
        ordering = ['display_order', 'id']
        constraints = [
            models.UniqueConstraint(fields=['module', 'slug'], name='lms_lesson_mod_slug_uniq'),
        ]
        indexes = [
            models.Index(fields=['module', 'is_published', 'display_order'], name='lms_lesson_mod_pub_ord_idx'),
            models.Index(fields=['access_level'], name='lms_lesson_access_idx'),
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.title) or 'lesson'
            slug = base
            counter = 1
            while Lesson.objects.filter(module=self.module, slug=slug).exclude(pk=self.pk).exists():
                slug = f'{base}-{counter}'
                counter += 1
            self.slug = slug
        self.subtitle = sanitize_plain_text(self.subtitle)
        self.text_content = sanitize_html(self.text_content)
        super().save(*args, **kwargs)

    def effective_access_level(self) -> str:
        if self.module.access_level == Module.AccessLevel.PAID:
            return self.AccessLevel.PAID
        return self.access_level

    def __str__(self) -> str:
        return f'{self.module.title} -> {self.title}'


class LessonImage(PositionedImageModel):
    """Positioned diagrams and charts interleaved inside a lesson topic."""

    lesson = models.ForeignKey(Lesson, on_delete=models.CASCADE, related_name='positioned_images')

    class Meta:
        db_table = 'lms_lesson_image'
        ordering = ['insert_after_paragraph', 'display_order', 'id']
        indexes = [
            models.Index(
                fields=['lesson', 'insert_after_paragraph', 'display_order'],
                name='lms_lesimg_les_para_ord_idx',
            ),
        ]

    def __str__(self) -> str:
        return f'{self.lesson.title} [After P{self.insert_after_paragraph}]'


class LessonCodeExample(models.Model):
    """CMS-controlled block inside a topic rendered as single flat div: text, static code, or runnable playground."""

    class BlockType(models.TextChoices):
        PLAYGROUND = 'playground', 'Runnable Code Playground'
        CODE = 'code', 'Static Code Snippet'
        TEXT = 'text', 'Explanatory Text Block'

    lesson = models.ForeignKey(Lesson, on_delete=models.CASCADE, related_name='code_examples')
    language = models.ForeignKey(ProgrammingLanguage, on_delete=models.PROTECT, related_name='code_examples')
    libraries = models.ManyToManyField(PythonLibrary, through='ExampleLibrary', related_name='code_examples', blank=True)
    block_type = models.CharField(
        max_length=16,
        choices=BlockType.choices,
        default=BlockType.PLAYGROUND,
        help_text='Backend decides whether this block renders as text, static code snippet, or interactive playground.',
    )
    title = models.CharField(max_length=160)
    description = models.TextField(blank=True, default='')
    starter_code = models.TextField(blank=True, default='')
    expected_output = models.TextField(blank=True, default='')
    supports_plot_output = models.BooleanField(default=False)
    is_runnable = models.BooleanField(default=True)
    insert_after_paragraph = models.PositiveIntegerField(
        default=0,
        help_text='0 appends after lesson content; 1..N inserts directly after that paragraph.',
    )
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'lms_lesson_code_example'
        ordering = ['display_order', 'id']
        indexes = [
            models.Index(fields=['lesson', 'display_order'], name='lms_codeex_les_ord_idx'),
        ]

    def __str__(self) -> str:
        return f'{self.lesson.title}: {self.title}'


class ExampleLibrary(models.Model):
    """Normalized bridge specifying PythonLibrary packages required by a LessonCodeExample."""

    example = models.ForeignKey(LessonCodeExample, on_delete=models.CASCADE, related_name='example_libraries')
    library = models.ForeignKey(PythonLibrary, on_delete=models.CASCADE, related_name='library_examples')

    class Meta:
        db_table = 'lms_example_library'
        constraints = [
            models.UniqueConstraint(fields=['example', 'library'], name='lms_exlib_uniq'),
        ]


class Exercise(models.Model):
    """Free practice exercises (fill-in-blank, code-fix, Python problem-solving)."""

    class ExerciseType(models.TextChoices):
        FILL_IN_BLANK = 'fill_in_blank', 'Fill in the Blank'
        CODE_FIX = 'code_fix', 'Code Fix'
        PYTHON_PROBLEM = 'python_problem_solving', 'Python Problem Solving'

    class AccessLevel(models.TextChoices):
        FREE = 'free', 'Free'
        PAID = 'paid', 'Paid'

    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='exercises')
    module = models.ForeignKey(Module, on_delete=models.CASCADE, null=True, blank=True, related_name='exercises')
    lesson = models.ForeignKey(Lesson, on_delete=models.CASCADE, null=True, blank=True, related_name='exercises')
    title = models.CharField(max_length=200)
    prompt = models.TextField()
    exercise_type = models.CharField(max_length=30, choices=ExerciseType.choices, default=ExerciseType.FILL_IN_BLANK)
    code_template = models.TextField(blank=True, default='')
    test_assertions_code = models.TextField(blank=True, default='')
    expected_answer_text = models.TextField(blank=True, default='')
    hint = models.TextField(blank=True, default='')
    access_level = models.CharField(max_length=12, choices=AccessLevel.choices, default=AccessLevel.FREE)
    xp_reward = models.PositiveIntegerField(default=15)
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'lms_exercise'
        ordering = ['display_order', 'id']
        indexes = [
            models.Index(fields=['course', 'lesson', 'display_order'], name='lms_ex_crs_les_ord_idx'),
            models.Index(fields=['module', 'display_order'], name='lms_ex_mod_ord_idx'),
        ]

    def __str__(self) -> str:
        return self.title


class Assessment(models.Model):
    """Dynamic assessment header for free quizzes, paid module exams, and 3-retake final exams."""

    class AssessmentType(models.TextChoices):
        PRACTICE_QUIZ = 'practice_quiz', 'Practice Quiz'
        MODULE_EXAM = 'module_exam', 'Module Exam'
        FINAL_EXAM = 'final_exam', 'Final Exam'

    class AccessLevel(models.TextChoices):
        FREE = 'free', 'Free'
        PAID = 'paid', 'Paid'

    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='assessments')
    module = models.ForeignKey(Module, on_delete=models.CASCADE, null=True, blank=True, related_name='assessments')
    lesson = models.ForeignKey(Lesson, on_delete=models.CASCADE, null=True, blank=True, related_name='assessments')
    title = models.CharField(max_length=200)
    assessment_type = models.CharField(max_length=20, choices=AssessmentType.choices, default=AssessmentType.PRACTICE_QUIZ)
    access_level = models.CharField(max_length=12, choices=AccessLevel.choices, default=AccessLevel.FREE)
    total_marks = models.DecimalField(max_digits=7, decimal_places=2, default=Decimal('100.00'))
    pass_percentage = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=Decimal('60.00'),
        validators=[MinValueValidator(Decimal('0.00')), MaxValueValidator(Decimal('100.00'))],
    )
    questions_per_attempt = models.PositiveSmallIntegerField(default=5)
    max_attempts = models.PositiveSmallIntegerField(default=3)
    requires_manual_review = models.BooleanField(default=False)
    time_limit_minutes = models.PositiveSmallIntegerField(default=30)
    xp_reward = models.PositiveIntegerField(default=50)
    is_published = models.BooleanField(default=True)
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'lms_assessment'
        ordering = ['display_order', 'id']
        indexes = [
            models.Index(fields=['course', 'assessment_type', 'is_published'], name='lms_assm_crs_type_pub_idx'),
            models.Index(fields=['module'], name='lms_assm_mod_idx'),
            models.Index(fields=['access_level'], name='lms_assm_acc_idx'),
        ]

    def __str__(self) -> str:
        return f'{self.course.title}: {self.title}'


class AssessmentQuestion(models.Model):
    """Question bank supporting MCQ, Python coding tests, and written answers with pool tiers for retakes."""

    class QuestionFormat(models.TextChoices):
        MCQ = 'mcq', 'Multiple Choice'
        PYTHON_CODING = 'python_coding', 'Python Coding Problem'
        WRITTEN = 'written', 'Written Analytical'

    assessment = models.ForeignKey(Assessment, on_delete=models.CASCADE, related_name='questions')
    question_format = models.CharField(max_length=20, choices=QuestionFormat.choices, default=QuestionFormat.MCQ)
    pool_tier = models.PositiveSmallIntegerField(
        default=1,
        validators=[MinValueValidator(1), MaxValueValidator(10)],
        help_text='Attempt pool tier (e.g. 1, 2, 3) ensuring non-repeating questions across retakes.',
    )
    question_text = models.TextField()
    code_snippet = models.TextField(blank=True, default='')
    starter_code = models.TextField(blank=True, default='')
    test_assertions_code = models.TextField(blank=True, default='')
    grading_keywords_or_rubric = models.TextField(blank=True, default='')
    sample_answer = models.TextField(blank=True, default='')
    marks = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal('10.00'))
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'lms_assessment_question'
        ordering = ['pool_tier', 'display_order', 'id']
        indexes = [
            models.Index(fields=['assessment', 'pool_tier', 'display_order'], name='lms_q_assm_pool_ord_idx'),
            models.Index(fields=['question_format'], name='lms_q_format_idx'),
        ]

    def __str__(self) -> str:
        return f'Q{self.display_order} ({self.get_question_format_display()}) [Pool {self.pool_tier}]'


class QuestionOption(models.Model):
    """Normalized MCQ options storing admin-authored explanations for right and wrong answers."""

    question = models.ForeignKey(AssessmentQuestion, on_delete=models.CASCADE, related_name='options')
    option_text = models.CharField(max_length=400)
    is_correct = models.BooleanField(default=False)
    explanation = models.TextField(blank=True, default='')
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = 'lms_question_option'
        ordering = ['display_order', 'id']
        indexes = [
            models.Index(fields=['question', 'display_order'], name='lms_qopt_q_ord_idx'),
            models.Index(fields=['question', 'is_correct'], name='lms_qopt_q_corr_idx'),
        ]

    def __str__(self) -> str:
        return self.option_text


class WishlistItem(models.Model):
    """Learner course Wishlist saved directly from the LMS catalog and header."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='lms_wishlist')
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='wishlisted_by')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'lms_wishlist'
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(fields=['user', 'course'], name='lms_wishlist_user_course_uniq'),
        ]
        indexes = [
            models.Index(fields=['user', 'created_at'], name='lms_wishlist_user_crt_idx'),
        ]

    def __str__(self) -> str:
        return f'Wishlist({self.user.email} -> {self.course.title})'


class PromoCode(models.Model):
    """
    Promotional discount codes managed alongside Course Fees in both Django Admin
    and the Custom Admin CRM. Supports course-specific and global paid-course promos.
    """

    code = models.CharField(max_length=40, unique=True)
    description = models.CharField(max_length=255, blank=True, default='')
    course = models.ForeignKey(
        Course,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='promo_codes',
    )
    applies_to_all_courses = models.BooleanField(default=False)
    discount_percentage = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.00')), MaxValueValidator(Decimal('100.00'))],
    )
    max_uses = models.PositiveIntegerField(default=100, help_text='0 means unlimited redemptions.')
    used_count = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    valid_from = models.DateTimeField(default=timezone.now)
    valid_until = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_promo_codes',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'lms_promo_code'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['is_active', 'valid_from', 'valid_until'], name='lms_promo_act_dates_idx'),
            models.Index(fields=['course', 'is_active'], name='lms_promo_crs_act_idx'),
        ]

    def save(self, *args, **kwargs):
        self.code = (self.code or '').strip().upper()
        super().save(*args, **kwargs)

    def is_valid_for_course(self, course: Course) -> tuple[bool, str]:
        now = timezone.now()
        if not self.is_active:
            return False, 'This promo code is currently inactive.'
        if self.valid_from and now < self.valid_from:
            return False, 'This promo code is not yet active.'
        if self.valid_until and now > self.valid_until:
            return False, 'This promo code has expired.'
        if self.max_uses > 0 and self.used_count >= self.max_uses:
            return False, 'This promo code has reached its usage limit.'
        if not self.applies_to_all_courses and self.course_id != course.pk:
            return False, 'This promo code does not apply to the selected course.'
        if course.course_type == Course.CourseType.FREE:
            return False, 'Promo codes only apply to paid or hybrid courses.'
        return True, 'Promo code valid.'

    def __str__(self) -> str:
        target = 'All Paid Courses' if self.applies_to_all_courses else (self.course.title if self.course_id else 'Unassigned')
        return f'{self.code} ({self.discount_percentage}% off - {target})'


class CartItem(models.Model):
    """Learner cart items with optional applied PromoCode; fees calculate dynamically in 3NF."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='lms_cart_items')
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='in_carts')
    promo_code = models.ForeignKey(
        PromoCode,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='cart_items',
    )
    added_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'lms_cart_item'
        ordering = ['-added_at']
        constraints = [
            models.UniqueConstraint(fields=['user', 'course'], name='lms_cart_user_course_uniq'),
        ]
        indexes = [
            models.Index(fields=['user', 'added_at'], name='lms_cart_user_added_idx'),
        ]

    def __str__(self) -> str:
        return f'Cart({self.user.email} -> {self.course.title})'


class AccessCode(models.Model):
    """Cryptographically hashed admin-issued unlock codes replacing external payment gateways."""

    code_hash = models.CharField(max_length=128, unique=True)
    code_hint = models.CharField(max_length=24, blank=True, default='')
    course = models.ForeignKey(Course, on_delete=models.CASCADE, null=True, blank=True, related_name='access_codes')
    applies_to_all_paid = models.BooleanField(default=False)
    assigned_email = models.EmailField(blank=True, default='')
    max_uses = models.PositiveIntegerField(default=1)
    used_count = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='issued_access_codes',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'lms_access_code'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['is_active', 'expires_at'], name='lms_acccode_act_exp_idx'),
            models.Index(fields=['assigned_email'], name='lms_acccode_email_idx'),
            models.Index(fields=['course'], name='lms_acccode_course_idx'),
        ]

    @classmethod
    def issue_raw_code(
        cls,
        raw_code: str,
        *,
        course: Course | None = None,
        applies_to_all_paid: bool = False,
        assigned_email: str = '',
        max_uses: int = 1,
        expires_at=None,
        created_by=None,
    ) -> 'AccessCode':
        cleaned = raw_code.strip().upper()
        hint = f'****{cleaned[-4:]}' if len(cleaned) >= 4 else '****'
        return cls.objects.create(
            code_hash=hash_access_code(cleaned),
            code_hint=hint,
            course=course,
            applies_to_all_paid=applies_to_all_paid,
            assigned_email=(assigned_email or '').strip().lower(),
            max_uses=max_uses,
            expires_at=expires_at,
            created_by=created_by,
        )

    def __str__(self) -> str:
        return f'AccessCode({self.code_hint})'


class Enrollment(models.Model):
    """Learner course enrollment and unlocked tier tracking."""

    class AccessTier(models.TextChoices):
        FREE = 'free', 'Free'
        PAID = 'paid', 'Paid'

    class UnlockSource(models.TextChoices):
        FREE_SIGNUP = 'free_signup', 'Free Signup'
        ACCESS_CODE = 'access_code', 'Access Code'
        ADMIN_MANUAL = 'admin_manual', 'Admin Manual'

    class Status(models.TextChoices):
        ACTIVE = 'active', 'Active'
        EXPIRED = 'expired', 'Expired'
        REVOKED = 'revoked', 'Revoked'

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='lms_enrollments')
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='enrollments')
    access_tier = models.CharField(max_length=12, choices=AccessTier.choices, default=AccessTier.FREE)
    unlock_source = models.CharField(max_length=20, choices=UnlockSource.choices, default=UnlockSource.FREE_SIGNUP)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.ACTIVE)
    enrolled_at = models.DateTimeField(auto_now_add=True)
    unlocked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'lms_enrollment'
        constraints = [
            models.UniqueConstraint(fields=['user', 'course'], name='lms_enroll_user_course_uniq'),
        ]
        indexes = [
            models.Index(fields=['user', 'status', 'access_tier'], name='lms_enroll_usr_stat_tier_idx'),
            models.Index(fields=['course', 'status'], name='lms_enroll_crs_stat_idx'),
        ]

    def __str__(self) -> str:
        return f'{self.user.email} -> {self.course.title} ({self.access_tier})'


class CodeRedemption(models.Model):
    """3NF checkout audit connecting redeemed AccessCode, Enrollment, optional PromoCode, and fee snapshots."""

    access_code = models.ForeignKey(AccessCode, on_delete=models.PROTECT, related_name='redemptions')
    enrollment = models.ForeignKey(Enrollment, on_delete=models.CASCADE, related_name='redemptions')
    promo_code = models.ForeignKey(PromoCode, on_delete=models.SET_NULL, null=True, blank=True, related_name='redemptions')
    original_fee_snapshot = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    discount_percentage_snapshot = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0.00'))
    final_fee_snapshot = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    redeemed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'lms_code_redemption'
        ordering = ['-redeemed_at']
        constraints = [
            models.UniqueConstraint(fields=['access_code', 'enrollment'], name='lms_redemp_code_enroll_uniq'),
        ]
        indexes = [
            models.Index(fields=['redeemed_at'], name='lms_redemp_at_idx'),
        ]


class LessonProgress(models.Model):
    """Tracks topic completion and YouTube playback position per learner."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='lms_lesson_progress')
    lesson = models.ForeignKey(Lesson, on_delete=models.CASCADE, related_name='learner_progress')
    is_completed = models.BooleanField(default=False)
    video_watched_seconds = models.PositiveIntegerField(default=0)
    completed_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'lms_lesson_progress'
        constraints = [
            models.UniqueConstraint(fields=['user', 'lesson'], name='lms_lesprog_user_les_uniq'),
        ]
        indexes = [
            models.Index(fields=['user', 'is_completed'], name='lms_lesprog_usr_comp_idx'),
        ]


class ExerciseProgress(models.Model):
    """Tracks solved free exercises per learner."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='lms_exercise_progress')
    exercise = models.ForeignKey(Exercise, on_delete=models.CASCADE, related_name='learner_progress')
    is_solved = models.BooleanField(default=False)
    attempts_count = models.PositiveIntegerField(default=0)
    solved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'lms_exercise_progress'
        constraints = [
            models.UniqueConstraint(fields=['user', 'exercise'], name='lms_exprog_user_ex_uniq'),
        ]
        indexes = [
            models.Index(fields=['user', 'is_solved'], name='lms_exprog_usr_solv_idx'),
        ]


class AssessmentAttempt(models.Model):
    """Stores quiz and graded exam attempts (up to 3 retakes) and manual review grading status."""

    class GradingStatus(models.TextChoices):
        AUTO_GRADED = 'auto_graded', 'Auto Graded'
        PENDING_REVIEW = 'pending_review', 'Pending Manual Review'
        GRADED = 'graded', 'Manually Graded'

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='lms_assessment_attempts')
    assessment = models.ForeignKey(Assessment, on_delete=models.CASCADE, related_name='attempts')
    attempt_number = models.PositiveSmallIntegerField(default=1)
    score_obtained = models.DecimalField(max_digits=7, decimal_places=2, default=Decimal('0.00'))
    total_marks = models.DecimalField(max_digits=7, decimal_places=2, default=Decimal('100.00'))
    score_percentage = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0.00'))
    passed = models.BooleanField(default=False)
    grading_status = models.CharField(
        max_length=20,
        choices=GradingStatus.choices,
        default=GradingStatus.AUTO_GRADED,
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='graded_exam_attempts',
    )
    attempted_at = models.DateTimeField(auto_now_add=True)
    graded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'lms_assessment_attempt'
        ordering = ['-attempted_at']
        constraints = [
            models.UniqueConstraint(fields=['user', 'assessment', 'attempt_number'], name='lms_att_usr_assm_num_uniq'),
        ]
        indexes = [
            models.Index(fields=['grading_status', 'attempted_at'], name='lms_att_stat_at_idx'),
        ]


class AttemptAnswer(models.Model):
    """Normalized per-question submission inside an AssessmentAttempt."""

    attempt = models.ForeignKey(AssessmentAttempt, on_delete=models.CASCADE, related_name='answers')
    question = models.ForeignKey(AssessmentQuestion, on_delete=models.CASCADE, related_name='submitted_answers')
    selected_option = models.ForeignKey(QuestionOption, on_delete=models.SET_NULL, null=True, blank=True)
    submitted_code = models.TextField(blank=True, default='')
    execution_output = models.TextField(blank=True, default='')
    written_response = models.TextField(blank=True, default='')
    marks_awarded = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal('0.00'))
    is_correct = models.BooleanField(null=True, blank=True)
    reviewer_feedback = models.TextField(blank=True, default='')

    class Meta:
        db_table = 'lms_attempt_answer'
        constraints = [
            models.UniqueConstraint(fields=['attempt', 'question'], name='lms_attans_att_q_uniq'),
        ]
        indexes = [
            models.Index(fields=['is_correct'], name='lms_attans_corr_idx'),
        ]


class LearnerStats(models.Model):
    """Lightweight 1-to-1 XP and streak summary per learner."""

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='lms_stats')
    total_xp = models.PositiveIntegerField(default=0)
    current_streak_days = models.PositiveIntegerField(default=0)
    longest_streak_days = models.PositiveIntegerField(default=0)
    last_activity_date = models.DateField(null=True, blank=True)

    class Meta:
        db_table = 'lms_learner_stats'


class LessonBookmark(models.Model):
    """Bookmarked lesson topics and personal study notes."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='lms_lesson_bookmarks')
    lesson = models.ForeignKey(Lesson, on_delete=models.CASCADE, related_name='bookmarks')
    personal_note = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'lms_bookmark'
        constraints = [
            models.UniqueConstraint(fields=['user', 'lesson'], name='lms_lesbook_usr_les_uniq'),
        ]


class Certificate(models.Model):
    """Verifiable digital credential issued automatically upon 100% completion and passed exams."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='lms_certificates')
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='certificates')
    certificate_code = models.CharField(max_length=40, unique=True, blank=True)
    overall_percentage = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0.00'))
    issued_at = models.DateTimeField(auto_now_add=True)
    certificate_pdf_url = models.URLField(max_length=350, blank=True, default='')
    is_valid = models.BooleanField(default=True)

    class Meta:
        db_table = 'lms_certificate'
        constraints = [
            models.UniqueConstraint(fields=['user', 'course'], name='lms_cert_usr_crs_uniq'),
        ]
        indexes = [
            models.Index(fields=['is_valid'], name='lms_cert_valid_idx'),
        ]

    def save(self, *args, **kwargs):
        if not self.certificate_code:
            self.certificate_code = f'PV2-{uuid.uuid4().hex[:12].upper()}'
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f'{self.certificate_code} ({self.course.title})'


class CertificateModuleScore(models.Model):
    """Normalized module-by-module percentage score breakdown attached to a Certificate."""

    certificate = models.ForeignKey(Certificate, on_delete=models.CASCADE, related_name='module_scores')
    module = models.ForeignKey(Module, on_delete=models.CASCADE, related_name='certificate_scores')
    percentage_score = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0.00'))

    class Meta:
        db_table = 'lms_certificate_module_score'
        constraints = [
            models.UniqueConstraint(fields=['certificate', 'module'], name='lms_certmod_cert_mod_uniq'),
        ]
