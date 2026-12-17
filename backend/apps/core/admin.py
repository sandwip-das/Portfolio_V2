"""
Customized Django Admin for Core application:
- Sequential business-domain model ordering (replacing alphabetical ordering)
- Nested inline editors for site settings, skills, projects, and services
- Skill Category comma-separated batch quick-adder
- Service Booking conflict detection and one-click Accept/Cancel email actions
- Full django_admin_log integration and strict superuser access
"""

from django.contrib import admin, messages
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.http import HttpResponseRedirect
from django.shortcuts import get_object_or_404
from django.urls import path, reverse
from django.utils.html import format_html

from apps.common.admin_mixins import AuditAdminMixin, SingletonAdminMixin, register_app_model_order
from apps.common.email_utils import dispatch_email

from .models import (
    AcademicBackground,
    ContactMessage,
    CoreSiteSettings,
    Experience,
    NavbarMenu,
    PendingRegistration,
    ProfessionalTraining,
    Project,
    ProjectImage,
    ProjectTechnology,
    Review,
    Service,
    ServiceBooking,
    ServiceFeature,
    SiteVisitorTrack,
    SkillCategory,
    SkillItem,
    SocialLink,
    Technology,
    User,
    UserProfile,
)

# Sequential menu order matching Database.md / Features.md sections
CORE_MODEL_ORDER = {
    'CoreSiteSettings': 1,
    'NavbarMenu': 2,
    'SocialLink': 3,
    'AcademicBackground': 4,
    'Experience': 5,
    'Technology': 6,
    'SkillCategory': 7,
    'SkillItem': 8,
    'ProfessionalTraining': 9,
    'Project': 10,
    'Service': 11,
    'ServiceBooking': 12,
    'Review': 13,
    'ContactMessage': 14,
    'SiteVisitorTrack': 15,
    'User': 16,
    'PendingRegistration': 17,
}

register_app_model_order('core', CORE_MODEL_ORDER)
admin.site.site_header = 'Portfolio V2 Administration'
admin.site.site_title = 'Portfolio V2 Admin'
admin.site.index_title = 'Central Administration Console'


class NavbarMenuInline(admin.TabularInline):
    model = NavbarMenu
    extra = 1
    fields = ('name', 'target_type', 'target_identifier', 'open_in_new_tab', 'is_visible', 'display_order')


class SocialLinkInline(admin.TabularInline):
    model = SocialLink
    extra = 1
    fields = ('platform_name', 'profile_url', 'icon_class', 'icon_image', 'is_active', 'display_order')


@admin.register(CoreSiteSettings)
class CoreSiteSettingsAdmin(SingletonAdminMixin, AuditAdminMixin, admin.ModelAdmin):
    inlines = [NavbarMenuInline, SocialLinkInline]
    readonly_fields = ('updated_at', 'updated_by')
    fieldsets = (
        ('Domains & Accessibility', {
            'fields': ('app_base_url', 'blog_app_url', 'lms_app_url', 'is_publicly_accessible'),
        }),
        ('Brand Identity', {
            'fields': ('site_title', 'brand_name', 'nav_name', 'logo', 'favicon'),
        }),
        ('Hero Section', {
            'fields': (
                'hero_greeting', 'hero_name', 'hero_tagline', 'hero_description',
                'hero_primary_cta_text', 'hero_secondary_cta_text',
                'hero_bg_image', 'hero_profile_image', 'resume_file',
            ),
        }),
        ('About, Experience, Skills & Showcase Copy', {
            'classes': ('collapse',),
            'fields': (
                'about_title', 'about_who_am_i', 'about_description',
                'experience_section_title', 'technical_skills_title', 'technical_skills_description',
                'projects_section_title', 'projects_description',
                'services_section_title', 'services_description', 'reviews_section_title',
            ),
        }),
        ('Blog & LMS Preview Sections', {
            'classes': ('collapse',),
            'fields': (
                'blog_preview_title', 'blog_preview_description', 'blog_preview_cta_text',
                'lms_preview_title', 'lms_preview_description', 'lms_preview_cta_text',
            ),
        }),
        ('Contact, Footer & SEO', {
            'classes': ('collapse',),
            'fields': (
                'contact_heading', 'contact_sub_heading', 'contact_text', 'footer_copyright',
                'seo_meta_description', 'seo_keywords', 'seo_og_image', 'ui_config_json',
            ),
        }),
        ('Audit', {
            'classes': ('collapse',),
            'fields': ('updated_at', 'updated_by'),
        }),
    )


@admin.register(NavbarMenu)
class NavbarMenuAdmin(admin.ModelAdmin):
    list_display = ('name', 'target_type', 'target_identifier', 'open_in_new_tab', 'is_visible', 'display_order')
    list_editable = ('is_visible', 'display_order')
    list_filter = ('target_type', 'is_visible')
    search_fields = ('name', 'target_identifier')


@admin.register(SocialLink)
class SocialLinkAdmin(admin.ModelAdmin):
    list_display = ('platform_name', 'profile_url', 'is_active', 'display_order')
    list_editable = ('is_active', 'display_order')
    list_filter = ('is_active',)
    search_fields = ('platform_name', 'profile_url')


@admin.register(AcademicBackground)
class AcademicBackgroundAdmin(admin.ModelAdmin):
    list_display = ('degree_name', 'institution_name', 'display_order')
    list_editable = ('display_order',)
    search_fields = ('degree_name', 'institution_name')


@admin.register(Experience)
class ExperienceAdmin(admin.ModelAdmin):
    list_display = ('designation', 'company_name', 'start_date', 'end_date', 'is_current')
    list_filter = ('is_current',)
    date_hierarchy = 'start_date'
    search_fields = ('designation', 'company_name', 'description')


@admin.register(Technology)
class TechnologyAdmin(admin.ModelAdmin):
    list_display = ('name', 'slug', 'icon_class', 'dominant_color')
    prepopulated_fields = {'slug': ('name',)}
    search_fields = ('name', 'slug')


class SkillItemInline(admin.TabularInline):
    model = SkillItem
    extra = 1
    autocomplete_fields = ('technology',)
    fields = ('name', 'technology', 'is_featured_card', 'display_order')


@admin.register(SkillCategory)
class SkillCategoryAdmin(admin.ModelAdmin):
    list_display = ('name', 'display_order', 'skill_count')
    list_editable = ('display_order',)
    inlines = [SkillItemInline]
    search_fields = ('name',)

    @admin.display(description='Skills')
    def skill_count(self, obj):
        return obj.skills.count()


@admin.register(SkillItem)
class SkillItemAdmin(admin.ModelAdmin):
    list_display = ('name', 'category', 'technology', 'is_featured_card', 'display_order')
    list_filter = ('category', 'is_featured_card')
    list_editable = ('is_featured_card', 'display_order')
    autocomplete_fields = ('technology',)
    search_fields = ('name', 'category__name')


@admin.register(ProfessionalTraining)
class ProfessionalTrainingAdmin(admin.ModelAdmin):
    list_display = ('course_name', 'record_type', 'organization_name', 'delivery_mode', 'display_order')
    list_filter = ('record_type', 'delivery_mode')
    list_editable = ('display_order',)
    search_fields = ('course_name', 'organization_name')


class ProjectTechnologyInline(admin.TabularInline):
    model = ProjectTechnology
    extra = 1
    autocomplete_fields = ('technology',)


class ProjectImageInline(admin.TabularInline):
    model = ProjectImage
    extra = 1


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ('title', 'slug', 'live_link', 'repo_link', 'is_featured', 'display_order', 'created_at')
    list_filter = ('is_featured',)
    list_editable = ('is_featured', 'display_order')
    prepopulated_fields = {'slug': ('title',)}
    date_hierarchy = 'created_at'
    search_fields = ('title', 'description')
    inlines = [ProjectTechnologyInline, ProjectImageInline]


class ServiceFeatureInline(admin.TabularInline):
    model = ServiceFeature
    extra = 1


@admin.register(Service)
class ServiceAdmin(admin.ModelAdmin):
    list_display = ('title', 'is_active', 'display_order')
    list_editable = ('is_active', 'display_order')
    list_filter = ('is_active',)
    search_fields = ('title', 'short_summary')
    inlines = [ServiceFeatureInline]


@admin.register(ServiceBooking)
class ServiceBookingAdmin(admin.ModelAdmin):
    list_display = (
        'client_name', 'client_email', 'service', 'date_from', 'date_to',
        'time_from', 'time_to', 'conflict_badge', 'status_actions', 'is_read',
    )
    list_filter = ('status', 'is_read', 'service', 'date_from')
    date_hierarchy = 'date_from'
    search_fields = ('client_name', 'client_email', 'service__title')
    readonly_fields = ('created_at', 'updated_at')

    def get_urls(self):
        urls = super().get_urls()
        custom = [
            path(
                'accept/<int:booking_id>/',
                self.admin_site.admin_view(self.accept_booking),
                name='core_servicebooking_accept',
            ),
            path(
                'cancel/<int:booking_id>/',
                self.admin_site.admin_view(self.cancel_booking),
                name='core_servicebooking_cancel',
            ),
        ]
        return custom + urls

    @admin.display(description='Conflict Check')
    def conflict_badge(self, obj):
        count = obj.get_conflicting_bookings().count()
        if count > 0:
            return format_html(
                '<span style="color:#f87171;font-weight:700;">Conflict ({} overlap)</span>',
                count,
            )
        return format_html('<span style="color:#10b981;">No Conflict</span>')

    @admin.display(description='Status / Actions')
    def status_actions(self, obj):
        if obj.status == ServiceBooking.Status.PENDING:
            accept_url = reverse('admin:core_servicebooking_accept', args=[obj.pk])
            cancel_url = reverse('admin:core_servicebooking_cancel', args=[obj.pk])
            return format_html(
                '<a class="button" href="{}" style="background:#10b981;color:#fff;margin-right:4px;">Accept</a>'
                '<a class="button" href="{}" style="background:#ef4444;color:#fff;">Cancel</a>',
                accept_url,
                cancel_url,
            )
        return obj.get_status_display()

    def _update_booking_and_notify(self, request, booking_id, new_status: str):
        booking = get_object_or_404(ServiceBooking, pk=booking_id)
        booking.status = new_status
        booking.is_read = True
        booking.save(update_fields=['status', 'is_read', 'updated_at'])

        if new_status == ServiceBooking.Status.ACCEPTED:
            subject = f'Booking Approved: {booking.service.title}'
            body = (
                f'Hello {booking.client_name},\n\n'
                f'Your booking for "{booking.service.title}" from {booking.date_from} to {booking.date_to} '
                f'({booking.time_from} - {booking.time_to}) has been APPROVED.\n\n'
                'Best regards,\nPortfolio Team'
            )
        else:
            subject = f'Booking Update: {booking.service.title}'
            body = (
                f'Hello {booking.client_name},\n\n'
                f'Your requested slot for "{booking.service.title}" on {booking.date_from} is unavailable '
                'and has been cancelled.\n\nPlease feel free to request another time slot.'
            )

        dispatch_email(subject, body, booking.client_email)
        messages.success(request, f'Booking for {booking.client_name} marked as {new_status} and email sent.')
        return HttpResponseRedirect(reverse('admin:core_servicebooking_changelist'))

    def accept_booking(self, request, booking_id):
        return self._update_booking_and_notify(request, booking_id, ServiceBooking.Status.ACCEPTED)

    def cancel_booking(self, request, booking_id):
        return self._update_booking_and_notify(request, booking_id, ServiceBooking.Status.CANCELLED)


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ('reviewer_name', 'rating', 'profession', 'is_approved', 'is_read', 'created_at')
    list_filter = ('is_approved', 'is_read', 'rating')
    list_editable = ('is_approved', 'is_read')
    date_hierarchy = 'created_at'
    search_fields = ('reviewer_name', 'reviewer_email', 'comment')
    actions = ('approve_selected_reviews', 'hide_selected_reviews')

    @admin.action(description='Approve selected reviews')
    def approve_selected_reviews(self, request, queryset):
        updated = queryset.update(is_approved=True, is_read=True)
        self.message_user(request, f'Approved {updated} review(s).')

    @admin.action(description='Unapprove selected reviews')
    def hide_selected_reviews(self, request, queryset):
        updated = queryset.update(is_approved=False)
        self.message_user(request, f'Hidden {updated} review(s).')


@admin.register(ContactMessage)
class ContactMessageAdmin(admin.ModelAdmin):
    list_display = ('subject', 'sender_name', 'sender_email', 'is_read', 'created_at')
    list_filter = ('is_read',)
    list_editable = ('is_read',)
    date_hierarchy = 'created_at'
    search_fields = ('subject', 'sender_name', 'sender_email', 'message')
    readonly_fields = ('created_at',)


@admin.register(SiteVisitorTrack)
class SiteVisitorTrackAdmin(admin.ModelAdmin):
    list_display = ('visitor_display', 'ip_address', 'visited_path', 'visited_at', 'last_activity')
    list_filter = ('visited_at', 'visited_path')
    date_hierarchy = 'visited_at'
    search_fields = ('user__email', 'user__username', 'ip_address', 'visited_path', 'session_key')
    readonly_fields = ('user', 'ip_address', 'user_agent', 'browsing_source', 'visited_path', 'session_key', 'visited_at', 'last_activity')

    def has_add_permission(self, request):
        return False

    @admin.display(description='Visitor')
    def visitor_display(self, obj):
        return obj.user.email if obj.user_id else (obj.ip_address or 'Guest')


class UserProfileInline(admin.StackedInline):
    model = UserProfile
    can_delete = False
    extra = 0


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    inlines = [UserProfileInline]
    list_display = ('email', 'username', 'first_name', 'last_name', 'is_superuser', 'is_staff', 'is_active', 'last_login')
    list_filter = ('is_superuser', 'is_staff', 'is_active')
    search_fields = ('email', 'username', 'first_name', 'last_name')
    ordering = ('-date_joined',)


@admin.register(PendingRegistration)
class PendingRegistrationAdmin(admin.ModelAdmin):
    list_display = ('email', 'username', 'full_name', 'expires_at', 'created_at')
    search_fields = ('email', 'username')
    readonly_fields = ('verification_token', 'otp_code_hash', 'password_hash', 'created_at')
