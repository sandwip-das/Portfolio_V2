"""Serializers for Authentication, User Profiles, and Public Portfolio endpoints."""

from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.password_validation import validate_password
from django.utils import timezone
from rest_framework import serializers

from apps.common.sanitizers import sanitize_plain_text

from .models import (
    AcademicBackground,
    ContactMessage,
    CoreSiteSettings,
    Experience,
    NavbarMenu,
    ProfessionalTraining,
    Project,
    ProjectImage,
    Review,
    Service,
    ServiceBooking,
    ServiceFeature,
    SkillCategory,
    SkillItem,
    SocialLink,
    Technology,
    UserProfile,
)

User = get_user_model()


class UserProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserProfile
        fields = [
            'profile_picture',
            'contact_number',
            'profession',
            'organization',
            'interest_field',
            'highest_degree',
            'location',
            'bio',
        ]

    def validate(self, attrs):
        for field in ('contact_number', 'profession', 'organization', 'interest_field', 'highest_degree', 'location', 'bio'):
            if field in attrs and isinstance(attrs[field], str):
                attrs[field] = sanitize_plain_text(attrs[field])
        return attrs


class PublicUserSerializer(serializers.ModelSerializer):
    """
    Zero-leak regular user DTO returned on auth/me endpoints.
    Never exposes is_superuser, is_staff, or administrative routes.
    """

    profile = UserProfileSerializer(read_only=True)

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'email',
            'first_name',
            'last_name',
            'has_blog_access',
            'has_lms_access',
            'date_joined',
            'profile',
        ]
        read_only_fields = ['id', 'username', 'email', 'has_blog_access', 'has_lms_access', 'date_joined']

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if self.context.get('blog_only'):
            data['has_blog_access'] = True
            data['has_lms_access'] = False
            is_protected = (
                instance.is_superuser
                or instance.is_staff
                or getattr(instance, 'has_lms_access', False)
                or instance.has_usable_password()
            )
            if is_protected:
                data['profile'] = None
        return data


class BlogReaderAuthSerializer(serializers.Serializer):
    """Lightweight reader identity for My Blog: requires only username and email."""

    name = serializers.CharField(max_length=150)
    email = serializers.EmailField()

    def validate_name(self, value):
        cleaned = sanitize_plain_text(value)
        if not cleaned:
            raise serializers.ValidationError('Please enter your username.')
        return cleaned

    def validate_email(self, value):
        return value.strip().lower()


class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True, required=False, allow_blank=True)
    full_name = serializers.CharField(max_length=200, required=False, allow_blank=True, default='')
    portal = serializers.ChoiceField(choices=['lms', 'blog'], required=False, default='lms')

    def validate_email(self, value):
        normalized = value.strip().lower()
        existing = User.objects.filter(email__iexact=normalized).first()
        # Allow passwordless blog-only readers to register a full OTP-protected LMS account
        if existing and (existing.has_lms_access or existing.has_usable_password()):
            raise serializers.ValidationError('An account with this email already exists.')
        return normalized

    def validate_username(self, value):
        cleaned = sanitize_plain_text(value)
        if not cleaned:
            raise serializers.ValidationError('Username is required.')
        existing = User.objects.filter(username__iexact=cleaned).first()
        if existing and (existing.has_lms_access or existing.has_usable_password()):
            raise serializers.ValidationError('This username is already taken.')
        return cleaned

    def validate_password(self, value):
        validate_password(value)
        return value

    def validate_full_name(self, value):
        return sanitize_plain_text(value)

    def validate(self, attrs):
        confirm = attrs.get('confirm_password')
        if confirm is not None and confirm != '' and confirm != attrs.get('password'):
            raise serializers.ValidationError({'confirm_password': 'Password and confirmation password do not match.'})
        return attrs


class VerifyOTPSerializer(serializers.Serializer):
    verification_token = serializers.UUIDField()
    otp = serializers.RegexField(regex=r'^\d{6}$', error_messages={'invalid': 'OTP must be a 6-digit code.'})


class ResendOTPSerializer(serializers.Serializer):
    verification_token = serializers.UUIDField()


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(help_text='Email address or username')
    password = serializers.CharField(write_only=True)
    portal = serializers.ChoiceField(choices=['lms', 'blog', 'any'], required=False, default='any')

    def validate(self, attrs):
        identifier = attrs.get('identifier', '').strip()
        password = attrs.get('password', '')
        portal = attrs.get('portal', 'any')
        user = authenticate(request=self.context.get('request'), username=identifier, password=password)
        if not user or not user.is_active:
            raise serializers.ValidationError('Invalid credentials or inactive account.')
        if portal == 'lms' and not (user.is_superuser or user.has_lms_access):
            raise serializers.ValidationError(
                'Blog-only reader accounts cannot sign in to Learn with Sandwip. Please register an LMS account.'
            )
        attrs['user'] = user
        return attrs


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    email = serializers.EmailField()
    otp = serializers.RegexField(regex=r'^\d{6}$')
    new_password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True)

    def validate_new_password(self, value):
        validate_password(value)
        return value

    def validate(self, attrs):
        if attrs.get('new_password') != attrs.get('confirm_password'):
            raise serializers.ValidationError({'confirm_password': 'New password and confirmation password do not match.'})
        return attrs


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True)

    def validate_old_password(self, value):
        user = self.context['request'].user
        if not user.check_password(value):
            raise serializers.ValidationError('Current password is incorrect.')
        return value

    def validate_new_password(self, value):
        validate_password(value, user=self.context['request'].user)
        return value

    def validate(self, attrs):
        if attrs.get('new_password') != attrs.get('confirm_password'):
            raise serializers.ValidationError({'confirm_password': 'New password and confirmation password do not match.'})
        if attrs.get('new_password') == attrs.get('old_password'):
            raise serializers.ValidationError({'new_password': 'New password must be different from your current password.'})
        return attrs


class OAuthExchangeSerializer(serializers.Serializer):
    provider = serializers.ChoiceField(choices=['google', 'facebook'])
    token = serializers.CharField()


# --- Public Portfolio Serializers ---


class SocialLinkSerializer(serializers.ModelSerializer):
    class Meta:
        model = SocialLink
        fields = ['id', 'platform_name', 'profile_url', 'icon_image', 'icon_class', 'display_order']


class NavbarMenuSerializer(serializers.ModelSerializer):
    class Meta:
        model = NavbarMenu
        fields = ['id', 'name', 'target_type', 'target_identifier', 'open_in_new_tab', 'display_order']


class CoreSiteSettingsPublicSerializer(serializers.ModelSerializer):
    """Strictly public-safe subset of CoreSiteSettings."""

    class Meta:
        model = CoreSiteSettings
        fields = [
            'app_base_url',
            'blog_app_url',
            'lms_app_url',
            'is_publicly_accessible',
            'site_title',
            'brand_name',
            'nav_name',
            'logo',
            'favicon',
            'hero_greeting',
            'hero_name',
            'hero_tagline',
            'hero_description',
            'hero_primary_cta_text',
            'hero_secondary_cta_text',
            'hero_bg_image',
            'hero_profile_image',
            'resume_file',
            'about_title',
            'about_who_am_i',
            'about_description',
            'experience_section_title',
            'technical_skills_title',
            'technical_skills_description',
            'projects_section_title',
            'projects_description',
            'services_section_title',
            'services_description',
            'reviews_section_title',
            'blog_preview_title',
            'blog_preview_description',
            'blog_preview_cta_text',
            'lms_preview_title',
            'lms_preview_description',
            'lms_preview_cta_text',
            'contact_heading',
            'contact_sub_heading',
            'contact_text',
            'footer_copyright',
            'seo_meta_description',
            'seo_keywords',
            'seo_og_image',
            'ui_config_json',
        ]


class AcademicBackgroundSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicBackground
        fields = ['id', 'institution_name', 'institution_logo', 'degree_name', 'institution_link', 'summary_text', 'display_order']


class ExperienceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Experience
        fields = ['id', 'company_name', 'company_logo', 'designation', 'start_date', 'end_date', 'is_current', 'description']


class TechnologySerializer(serializers.ModelSerializer):
    class Meta:
        model = Technology
        fields = ['id', 'name', 'slug', 'icon_image', 'icon_class', 'dominant_color']


class SkillItemSerializer(serializers.ModelSerializer):
    technology = TechnologySerializer(read_only=True)

    class Meta:
        model = SkillItem
        fields = ['id', 'name', 'is_featured_card', 'display_order', 'technology']


class SkillCategorySerializer(serializers.ModelSerializer):
    skills = SkillItemSerializer(many=True, read_only=True)

    class Meta:
        model = SkillCategory
        fields = ['id', 'name', 'display_order', 'skills']


class ProfessionalTrainingSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProfessionalTraining
        fields = [
            'id',
            'record_type',
            'course_name',
            'organization_name',
            'delivery_mode',
            'badge_image',
            'verification_link',
            'display_order',
        ]


class ProjectImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProjectImage
        fields = ['id', 'image', 'caption', 'display_order']


class ProjectSerializer(serializers.ModelSerializer):
    technologies = TechnologySerializer(many=True, read_only=True)
    gallery_images = ProjectImageSerializer(many=True, read_only=True)

    class Meta:
        model = Project
        fields = [
            'id',
            'title',
            'slug',
            'description',
            'cover_image',
            'live_link',
            'repo_link',
            'is_featured',
            'display_order',
            'technologies',
            'gallery_images',
        ]


class ServiceFeatureSerializer(serializers.ModelSerializer):
    class Meta:
        model = ServiceFeature
        fields = ['id', 'feature_text', 'display_order']


class ServiceSerializer(serializers.ModelSerializer):
    features = ServiceFeatureSerializer(many=True, read_only=True)

    class Meta:
        model = Service
        fields = ['id', 'title', 'icon_class', 'short_summary', 'display_order', 'features']


class ServiceBookingCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = ServiceBooking
        fields = [
            'service',
            'client_name',
            'client_email',
            'client_phone',
            'date_from',
            'date_to',
            'time_from',
            'time_to',
            'additional_message',
        ]

    def validate(self, attrs):
        for field in ('client_name', 'client_phone', 'additional_message'):
            if field in attrs and isinstance(attrs[field], str):
                attrs[field] = sanitize_plain_text(attrs[field])

        date_from = attrs.get('date_from')
        date_to = attrs.get('date_to')
        time_from = attrs.get('time_from')
        time_to = attrs.get('time_to')

        if date_from and date_to and date_from > date_to:
            raise serializers.ValidationError({'date_to': 'End date cannot be earlier than start date.'})
        if date_from and date_from < timezone.localdate():
            raise serializers.ValidationError({'date_from': 'Booking date cannot be in the past.'})
        if time_from and time_to and time_from >= time_to:
            raise serializers.ValidationError({'time_to': 'End time must be after start time.'})
        if attrs.get('service') and not attrs['service'].is_active:
            raise serializers.ValidationError({'service': 'This service is not currently accepting bookings.'})
        return attrs


class PublicReviewSerializer(serializers.ModelSerializer):
    """Public testimonial serializer (excludes reviewer_email)."""

    class Meta:
        model = Review
        fields = ['id', 'reviewer_name', 'profession', 'location', 'avatar_image', 'rating', 'comment', 'created_at']


class ReviewCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Review
        fields = ['reviewer_name', 'reviewer_email', 'profession', 'location', 'avatar_image', 'rating', 'comment']

    def validate(self, attrs):
        for field in ('reviewer_name', 'profession', 'location', 'comment'):
            if field in attrs and isinstance(attrs[field], str):
                attrs[field] = sanitize_plain_text(attrs[field])
        return attrs


class ContactMessageCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContactMessage
        fields = ['sender_name', 'sender_email', 'sender_phone', 'subject', 'message']

    def validate(self, attrs):
        for field in ('sender_name', 'sender_phone', 'subject', 'message'):
            if field in attrs and isinstance(attrs[field], str):
                attrs[field] = sanitize_plain_text(attrs[field])
        return attrs


class VisitorTrackSerializer(serializers.Serializer):
    visited_path = serializers.CharField(max_length=300, default='/')
    browsing_source = serializers.CharField(max_length=512, required=False, allow_blank=True, default='')
    session_key = serializers.CharField(max_length=128, required=False, allow_blank=True, default='')

    def validate_visited_path(self, value):
        return sanitize_plain_text(value) or '/'

    def validate_browsing_source(self, value):
        return sanitize_plain_text(value)
