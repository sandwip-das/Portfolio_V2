"""
Core application 3NF relational models for Portfolio V2.
Covers central user identity, pending email OTP signups, portfolio site settings,
showcase entities, bookings, reviews, contacts, and visitor analytics.
"""

import uuid

from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils.text import slugify

from apps.common.models import SingletonModel


class User(AbstractUser):
    """
    Central user account shared across Core, Blog, LMS, and Superuser CRM.
    Email is unique and acts as the primary sign-in identifier.
    """

    email = models.EmailField(unique=True, db_index=True)
    has_blog_access = models.BooleanField(default=True)
    has_lms_access = models.BooleanField(default=True)

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['username']

    class Meta:
        db_table = 'core_user'
        indexes = [
            models.Index(fields=['is_active', 'is_superuser'], name='core_user_active_super_idx'),
        ]

    def save(self, *args, **kwargs):
        if self.email:
            self.email = self.email.strip().lower()
        if self.is_superuser:
            self.has_blog_access = True
            self.has_lms_access = True
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.email or self.username


class UserProfile(models.Model):
    """Strict 1-to-1 personal profile linked to core_user."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='profile',
    )
    profile_picture = models.ImageField(upload_to='profiles/%Y/%m/', blank=True, null=True)
    contact_number = models.CharField(max_length=32, blank=True, default='')
    profession = models.CharField(max_length=120, blank=True, default='')
    organization = models.CharField(max_length=150, blank=True, default='')
    interest_field = models.CharField(max_length=180, blank=True, default='')
    highest_degree = models.CharField(max_length=120, blank=True, default='')
    location = models.CharField(max_length=120, blank=True, default='')
    bio = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'core_user_profile'

    def __str__(self) -> str:
        return f'Profile({self.user.email})'


class PendingRegistration(models.Model):
    """Temporary staging table for email signups awaiting 6-digit OTP verification."""

    username = models.CharField(max_length=150)
    email = models.EmailField()
    password_hash = models.CharField(max_length=255)
    full_name = models.CharField(max_length=200, blank=True, default='')
    profile_picture = models.ImageField(upload_to='pending_profiles/%Y/%m/', blank=True, null=True)
    verification_token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    otp_code_hash = models.CharField(max_length=255)
    portal = models.CharField(max_length=16, default='lms')
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'core_pending_registration'
        indexes = [
            models.Index(fields=['email', 'expires_at'], name='core_pending_email_exp_idx'),
        ]

    def __str__(self) -> str:
        return f'Pending({self.email})'


class CoreSiteSettings(SingletonModel):
    """
    Singleton configuration controlling public portfolio branding, domain URLs,
    hero copy, section headings, preview summaries, and SEO metadata.
    Never stores administrative routes or secret paths.
    """

    app_base_url = models.URLField(max_length=255, default='http://localhost:3000')
    blog_app_url = models.URLField(max_length=255, default='http://localhost:3000/blog')
    lms_app_url = models.URLField(max_length=255, default='http://localhost:3000/lms')
    is_publicly_accessible = models.BooleanField(default=True)

    site_title = models.CharField(max_length=160, default='Portfolio V2')
    brand_name = models.CharField(max_length=120, default='Portfolio V2')
    nav_name = models.CharField(max_length=80, default='Portfolio')
    logo = models.ImageField(upload_to='site/core/', blank=True, null=True)
    favicon = models.ImageField(upload_to='site/core/', blank=True, null=True)

    hero_greeting = models.CharField(max_length=80, default='Welcome to My World')
    hero_name = models.CharField(max_length=120, default='Your Name')
    hero_tagline = models.CharField(
        max_length=255,
        default='Python Developer | Scientific Computing | ML & Physics',
    )
    hero_description = models.TextField(
        default='Building scalable web systems, scientific Python tools, and interactive learning experiences.',
    )
    hero_primary_cta_text = models.CharField(max_length=60, default='Hire Me')
    hero_secondary_cta_text = models.CharField(max_length=60, default='My Resume')
    hero_bg_image = models.ImageField(upload_to='site/hero/', blank=True, null=True)
    hero_profile_image = models.ImageField(upload_to='site/hero/', blank=True, null=True)
    resume_file = models.FileField(upload_to='site/resume/', blank=True, null=True)

    about_title = models.CharField(max_length=120, default='About Me')
    about_who_am_i = models.CharField(max_length=200, default='Researcher & Software Engineer')
    about_description = models.TextField(blank=True, default='')

    experience_section_title = models.CharField(max_length=120, default='Experience')
    technical_skills_title = models.CharField(max_length=120, default='Technical Expertise')
    technical_skills_description = models.TextField(blank=True, default='')

    projects_section_title = models.CharField(max_length=120, default='Featured Projects')
    projects_description = models.TextField(blank=True, default='')

    services_section_title = models.CharField(max_length=120, default='Services')
    services_description = models.TextField(blank=True, default='')

    reviews_section_title = models.CharField(max_length=120, default='Client Reviews')

    blog_preview_title = models.CharField(max_length=120, default='Technical Blog')
    blog_preview_description = models.TextField(
        default='Deep-dive articles on software architecture, physics modeling, and machine learning.',
    )
    blog_preview_cta_text = models.CharField(max_length=60, default='Explore Full Blog')

    lms_preview_title = models.CharField(max_length=120, default='Python & Scientific LMS')
    lms_preview_description = models.TextField(
        default='Interactive Python, NumPy, Pandas, ML, and Physics courses with a live playground.',
    )
    lms_preview_cta_text = models.CharField(max_length=60, default='Open Learning Portal')

    contact_heading = models.CharField(max_length=120, default='Get In Touch')
    contact_sub_heading = models.CharField(max_length=200, default='Let us collaborate on your next project.')
    contact_text = models.TextField(blank=True, default='')
    footer_copyright = models.CharField(max_length=200, default='Copyright (c) Portfolio V2. All rights reserved.')

    seo_meta_description = models.CharField(max_length=300, blank=True, default='')
    seo_keywords = models.CharField(max_length=300, blank=True, default='')
    seo_og_image = models.ImageField(upload_to='site/seo/', blank=True, null=True)
    ui_config_json = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = 'core_site_settings'
        verbose_name = 'Core Site Settings'
        verbose_name_plural = 'Core Site Settings'

    def __str__(self) -> str:
        return f'{self.site_title} Settings'


class SocialLink(models.Model):
    """Normalized social media links belonging to CoreSiteSettings."""

    settings = models.ForeignKey(
        CoreSiteSettings,
        on_delete=models.CASCADE,
        related_name='social_links',
    )
    platform_name = models.CharField(max_length=60)
    profile_url = models.URLField(max_length=300)
    icon_image = models.ImageField(upload_to='site/social/', blank=True, null=True)
    icon_class = models.CharField(max_length=80, blank=True, default='')
    display_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'core_social_link'
        ordering = ['display_order', 'id']
        indexes = [
            models.Index(fields=['settings', 'is_active', 'display_order'], name='core_social_set_act_ord_idx'),
        ]

    def __str__(self) -> str:
        return self.platform_name


class NavbarMenu(models.Model):
    """Dynamic navbar items and vertical landing-page section ordering."""

    class TargetType(models.TextChoices):
        SECTION = 'section', 'Landing Section'
        INTERNAL = 'internal', 'Internal App Path'
        EXTERNAL = 'external', 'External URL'

    settings = models.ForeignKey(
        CoreSiteSettings,
        on_delete=models.CASCADE,
        related_name='navbar_menus',
    )
    name = models.CharField(max_length=80)
    target_type = models.CharField(max_length=20, choices=TargetType.choices, default=TargetType.SECTION)
    target_identifier = models.CharField(max_length=200)
    open_in_new_tab = models.BooleanField(default=False)
    is_visible = models.BooleanField(default=True)
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'core_navbar_menu'
        ordering = ['display_order', 'id']
        indexes = [
            models.Index(fields=['settings', 'is_visible', 'display_order'], name='core_nav_set_vis_ord_idx'),
        ]

    def __str__(self) -> str:
        return self.name


class AcademicBackground(models.Model):
    """Academic history displayed in the portfolio About section."""

    settings = models.ForeignKey(
        CoreSiteSettings,
        on_delete=models.CASCADE,
        related_name='academic_backgrounds',
    )
    institution_name = models.CharField(max_length=200)
    institution_logo = models.ImageField(upload_to='portfolio/academics/', blank=True, null=True)
    degree_name = models.CharField(max_length=200)
    institution_link = models.URLField(max_length=300, blank=True, default='')
    summary_text = models.TextField(blank=True, default='')
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'core_academic_background'
        ordering = ['display_order', 'id']
        indexes = [
            models.Index(fields=['settings', 'display_order'], name='core_acad_set_ord_idx'),
        ]

    def __str__(self) -> str:
        return f'{self.degree_name} - {self.institution_name}'


class Experience(models.Model):
    """Employment and research career milestones."""

    settings = models.ForeignKey(
        CoreSiteSettings,
        on_delete=models.CASCADE,
        related_name='experiences',
    )
    company_name = models.CharField(max_length=200)
    company_logo = models.ImageField(upload_to='portfolio/experience/', blank=True, null=True)
    designation = models.CharField(max_length=160)
    start_date = models.DateField()
    end_date = models.DateField(blank=True, null=True)
    is_current = models.BooleanField(default=False)
    description = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'core_experience'
        ordering = ['-is_current', '-start_date', 'id']
        indexes = [
            models.Index(fields=['is_current', 'start_date'], name='core_exp_curr_start_idx'),
        ]

    def __str__(self) -> str:
        return f'{self.designation} @ {self.company_name}'


class Technology(models.Model):
    """Normalized catalog of technologies shared across projects and skill cards."""

    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=120, unique=True, blank=True)
    icon_image = models.ImageField(upload_to='portfolio/tech/', blank=True, null=True)
    icon_class = models.CharField(max_length=80, blank=True, default='')
    dominant_color = models.CharField(max_length=24, blank=True, default='#f97316')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'core_technology'
        verbose_name_plural = 'Technologies'
        ordering = ['name']

    def save(self, *args, **kwargs):
        for attr in ('live_link', 'repo_link'):
            raw = (getattr(self, attr, '') or '').strip()
            if raw and not raw.startswith(('http://', 'https://')):
                setattr(self, attr, f'https://{raw}')
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name


class SkillCategory(models.Model):
    """Logical groupings for technical expertise (e.g., Scientific Python, ML, Backend)."""

    settings = models.ForeignKey(
        CoreSiteSettings,
        on_delete=models.CASCADE,
        related_name='skill_categories',
    )
    name = models.CharField(max_length=120)
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'core_skill_category'
        verbose_name_plural = 'Skill Categories'
        ordering = ['display_order', 'id']
        indexes = [
            models.Index(fields=['settings', 'display_order'], name='core_skillcat_set_ord_idx'),
        ]

    def __str__(self) -> str:
        return self.name


class SkillItem(models.Model):
    """Individual technical skill inside a SkillCategory, optionally linked to Technology."""

    category = models.ForeignKey(
        SkillCategory,
        on_delete=models.CASCADE,
        related_name='skills',
    )
    technology = models.ForeignKey(
        Technology,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='skill_items',
    )
    name = models.CharField(max_length=120)
    display_order = models.PositiveIntegerField(default=0)
    is_featured_card = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'core_skill_item'
        ordering = ['display_order', 'id']
        indexes = [
            models.Index(fields=['category', 'display_order'], name='core_skill_cat_ord_idx'),
            models.Index(fields=['is_featured_card'], name='core_skill_featured_idx'),
        ]

    def __str__(self) -> str:
        return f'{self.name} ({self.category.name})'


class ProfessionalTraining(models.Model):
    """Normalized table for both professional trainings and global certifications."""

    class RecordType(models.TextChoices):
        TRAINING = 'training', 'Professional Training'
        CERTIFICATION = 'certification', 'Global Certification'

    class DeliveryMode(models.TextChoices):
        ONLINE = 'online', 'Online'
        OFFLINE = 'offline', 'Offline'

    settings = models.ForeignKey(
        CoreSiteSettings,
        on_delete=models.CASCADE,
        related_name='trainings_and_certifications',
    )
    record_type = models.CharField(
        max_length=20,
        choices=RecordType.choices,
        default=RecordType.TRAINING,
    )
    course_name = models.CharField(max_length=200)
    organization_name = models.CharField(max_length=200)
    delivery_mode = models.CharField(
        max_length=16,
        choices=DeliveryMode.choices,
        default=DeliveryMode.ONLINE,
    )
    badge_image = models.ImageField(upload_to='portfolio/certifications/', blank=True, null=True)
    verification_link = models.URLField(max_length=300, blank=True, default='')
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'core_professional_training'
        ordering = ['record_type', 'display_order', 'id']
        indexes = [
            models.Index(fields=['record_type', 'display_order'], name='core_training_type_ord_idx'),
        ]

    def __str__(self) -> str:
        return f'{self.course_name} ({self.get_record_type_display()})'


class Project(models.Model):
    """Featured portfolio projects rendered in the interactive showcase slider."""

    settings = models.ForeignKey(
        CoreSiteSettings,
        on_delete=models.CASCADE,
        related_name='projects',
    )
    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True, blank=True)
    description = models.TextField()
    cover_image = models.ImageField(upload_to='portfolio/projects/', blank=True, null=True)
    live_link = models.URLField(
        'Live Demo Link',
        max_length=300,
        blank=True,
        default='',
        help_text='Hosted live project URL (opens when Live Demo button is clicked).',
    )
    repo_link = models.URLField(
        'GitHub Repository Link',
        max_length=300,
        blank=True,
        default='',
        help_text='GitHub repository URL (opens when GitHub button is clicked).',
    )
    technologies = models.ManyToManyField(
        Technology,
        through='ProjectTechnology',
        related_name='projects',
        blank=True,
    )
    is_featured = models.BooleanField(default=True)
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'core_project'
        ordering = ['display_order', '-created_at']
        indexes = [
            models.Index(fields=['is_featured', 'display_order'], name='core_proj_feat_ord_idx'),
        ]

    def save(self, *args, **kwargs):
        for attr in ('live_link', 'repo_link'):
            raw = (getattr(self, attr, '') or '').strip()
            if raw and not raw.startswith(('http://', 'https://')):
                setattr(self, attr, f'https://{raw}')
        if not self.slug:
            base = slugify(self.title) or 'project'
            slug = base
            counter = 1
            while Project.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug = f'{base}-{counter}'
                counter += 1
            self.slug = slug
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.title


class ProjectTechnology(models.Model):
    """Explicit 1NF/3NF bridge table between Project and Technology."""

    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='project_technologies')
    technology = models.ForeignKey(Technology, on_delete=models.CASCADE, related_name='technology_projects')

    class Meta:
        db_table = 'core_project_technology'
        constraints = [
            models.UniqueConstraint(fields=['project', 'technology'], name='core_proj_tech_uniq'),
        ]

    def __str__(self) -> str:
        return f'{self.project.title} -> {self.technology.name}'


class ProjectImage(models.Model):
    """Gallery screenshots belonging to a portfolio Project."""

    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='gallery_images')
    image = models.ImageField(upload_to='portfolio/projects/gallery/')
    caption = models.CharField(max_length=255, blank=True, default='')
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'core_project_image'
        ordering = ['display_order', 'id']
        indexes = [
            models.Index(fields=['project', 'display_order'], name='core_projimg_proj_ord_idx'),
        ]

    def __str__(self) -> str:
        return f'{self.project.title} Image #{self.display_order}'


class Service(models.Model):
    """Consulting or engineering services open for client booking."""

    settings = models.ForeignKey(
        CoreSiteSettings,
        on_delete=models.CASCADE,
        related_name='services',
    )
    title = models.CharField(max_length=160)
    icon_class = models.CharField(max_length=80, blank=True, default='fas fa-cogs')
    short_summary = models.TextField()
    display_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'core_service'
        ordering = ['display_order', 'id']
        indexes = [
            models.Index(fields=['is_active', 'display_order'], name='core_service_act_ord_idx'),
        ]

    def __str__(self) -> str:
        return self.title


class ServiceFeature(models.Model):
    """Normalized bullet feature items belonging to a Service."""

    service = models.ForeignKey(Service, on_delete=models.CASCADE, related_name='features')
    feature_text = models.CharField(max_length=255)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = 'core_service_feature'
        ordering = ['display_order', 'id']
        indexes = [
            models.Index(fields=['service', 'display_order'], name='core_svcfeat_svc_ord_idx'),
        ]

    def __str__(self) -> str:
        return self.feature_text


class ServiceBooking(models.Model):
    """Client appointment request with slot-conflict inspection."""

    class Status(models.TextChoices):
        PENDING = 'pending', 'Pending'
        ACCEPTED = 'accepted', 'Accepted'
        CANCELLED = 'cancelled', 'Cancelled'

    service = models.ForeignKey(Service, on_delete=models.CASCADE, related_name='bookings')
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='service_bookings',
    )
    client_name = models.CharField(max_length=150)
    client_email = models.EmailField()
    client_phone = models.CharField(max_length=32, blank=True, default='')
    date_from = models.DateField()
    date_to = models.DateField()
    time_from = models.TimeField()
    time_to = models.TimeField()
    additional_message = models.TextField(blank=True, default='')
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'core_service_booking'
        ordering = ['-created_at']
        indexes = [
            models.Index(
                fields=['service', 'date_from', 'date_to', 'status'],
                name='core_booking_conflict_idx',
            ),
            models.Index(fields=['is_read', 'created_at'], name='core_booking_read_crt_idx'),
            models.Index(fields=['status'], name='core_booking_status_idx'),
        ]

    def get_conflicting_bookings(self):
        """Return active/pending bookings for the same service overlapping date and time."""
        return (
            ServiceBooking.objects.filter(
                service_id=self.service_id,
                status__in=[self.Status.PENDING, self.Status.ACCEPTED],
                date_from__lte=self.date_to,
                date_to__gte=self.date_from,
                time_from__lt=self.time_to,
                time_to__gt=self.time_from,
            )
            .exclude(pk=self.pk)
        )

    def __str__(self) -> str:
        return f'{self.client_name} - {self.service.title} ({self.date_from})'


class Review(models.Model):
    """Client testimonials moderated by the superuser prior to public display."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reviews',
    )
    reviewer_name = models.CharField(max_length=120)
    reviewer_email = models.EmailField(blank=True, default='')
    profession = models.CharField(max_length=120, blank=True, default='')
    location = models.CharField(max_length=120, blank=True, default='')
    avatar_image = models.ImageField(upload_to='portfolio/reviews/', blank=True, null=True)
    rating = models.PositiveSmallIntegerField(
        default=5,
        validators=[MinValueValidator(1), MaxValueValidator(5)],
    )
    comment = models.TextField()
    is_approved = models.BooleanField(default=False)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'core_review'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['is_approved', 'created_at'], name='core_review_app_crt_idx'),
            models.Index(fields=['is_read'], name='core_review_read_idx'),
        ]

    def __str__(self) -> str:
        return f'{self.reviewer_name} ({self.rating}/5)'


class ContactMessage(models.Model):
    """Inquiries submitted via the portfolio contact form."""

    sender_name = models.CharField(max_length=150)
    sender_email = models.EmailField()
    sender_phone = models.CharField(max_length=32, blank=True, default='')
    subject = models.CharField(max_length=200)
    message = models.TextField()
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'core_contact_message'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['is_read', 'created_at'], name='core_contact_read_crt_idx'),
        ]

    def __str__(self) -> str:
        return f'{self.subject} - {self.sender_name}'


class SiteVisitorTrack(models.Model):
    """
    Tracks website visitor sessions in strict 3NF (resolving user identity
    and profile details cleanly through user_id without duplicating columns).
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='visitor_tracks',
    )
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=512, blank=True, default='')
    browsing_source = models.CharField(max_length=512, blank=True, default='')
    visited_path = models.CharField(max_length=300, default='/')
    session_key = models.CharField(max_length=128)
    visited_at = models.DateTimeField(auto_now_add=True)
    last_activity = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'core_site_visitor_track'
        ordering = ['-last_activity']
        indexes = [
            models.Index(fields=['session_key', 'last_activity'], name='core_vis_sess_act_idx'),
            models.Index(fields=['visited_at'], name='core_vis_at_idx'),
            models.Index(fields=['visited_path'], name='core_vis_path_idx'),
            models.Index(fields=['ip_address'], name='core_vis_ip_idx'),
        ]

    def __str__(self) -> str:
        who = self.user.email if self.user_id else (self.ip_address or 'Anonymous')
        return f'{who} @ {self.visited_path}'
