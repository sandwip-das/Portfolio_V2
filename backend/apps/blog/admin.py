"""Customized Django Admin for Standalone Blog CMS with sequential menu ordering."""

from django.contrib import admin

from apps.common.admin_mixins import AuditAdminMixin, SingletonAdminMixin, register_app_model_order

from .models import (
    BlogBookmark,
    BlogCategory,
    BlogComment,
    BlogCommentReaction,
    BlogPost,
    BlogPostImage,
    BlogPostReference,
    BlogPostTag,
    BlogReaction,
    BlogSiteSettings,
    BlogTag,
    BlogViewTrack,
)

BLOG_MODEL_ORDER = {
    'BlogSiteSettings': 1,
    'BlogCategory': 2,
    'BlogTag': 3,
    'BlogPost': 4,
    'BlogPostImage': 5,
    'BlogPostReference': 6,
    'BlogComment': 7,
    'BlogReaction': 8,
    'BlogCommentReaction': 9,
    'BlogBookmark': 10,
    'BlogViewTrack': 11,
}
register_app_model_order('blog', BLOG_MODEL_ORDER)


@admin.register(BlogSiteSettings)
class BlogSiteSettingsAdmin(SingletonAdminMixin, AuditAdminMixin, admin.ModelAdmin):
    readonly_fields = ('updated_at', 'updated_by')
    fieldsets = (
        ('Domain & Identity', {
            'fields': ('app_base_url', 'custom_domain', 'portfolio_home_url', 'blog_title', 'brand_name', 'logo', 'favicon'),
        }),
        ('Hero, Search & Typography', {
            'fields': (
                'hero_heading', 'hero_subtitle', 'search_placeholder', 'posts_per_page',
                'default_theme', 'allow_theme_toggle', 'default_reading_width',
                'default_line_height', 'default_max_lines_per_paragraph',
            ),
        }),
        ('Email Auth Gate & SEO', {
            'classes': ('collapse',),
            'fields': (
                'require_login_for_access', 'require_login_for_full_article',
                'auth_gate_heading', 'auth_gate_message', 'back_to_portfolio_label',
                'footer_text', 'seo_meta_description', 'seo_og_image', 'ui_config_json',
            ),
        }),
        ('Audit', {'classes': ('collapse',), 'fields': ('updated_at', 'updated_by')}),
    )


@admin.register(BlogCategory)
class BlogCategoryAdmin(admin.ModelAdmin):
    list_display = ('name', 'slug', 'badge_color', 'is_active', 'display_order')
    list_editable = ('is_active', 'display_order')
    prepopulated_fields = {'slug': ('name',)}
    search_fields = ('name', 'slug')


@admin.register(BlogTag)
class BlogTagAdmin(admin.ModelAdmin):
    list_display = ('name', 'slug')
    prepopulated_fields = {'slug': ('name',)}
    search_fields = ('name', 'slug')


class BlogPostTagInline(admin.TabularInline):
    model = BlogPostTag
    extra = 1
    autocomplete_fields = ('tag',)


class BlogPostImageInline(admin.TabularInline):
    model = BlogPostImage
    extra = 1
    fields = ('image', 'caption', 'alt_text', 'insert_after_paragraph', 'position_alignment', 'display_size', 'rounded_corners', 'display_order')


class BlogPostReferenceInline(admin.TabularInline):
    model = BlogPostReference
    extra = 1
    fields = ('reference_type', 'title', 'url', 'note', 'display_order')


@admin.register(BlogPost)
class BlogPostAdmin(admin.ModelAdmin):
    list_display = ('title', 'category', 'author', 'status', 'is_featured_on_home', 'reading_time_minutes', 'published_at')
    list_filter = ('status', 'is_featured_on_home', 'category', 'reading_width')
    list_editable = ('status', 'is_featured_on_home')
    prepopulated_fields = {'slug': ('title',)}
    date_hierarchy = 'published_at'
    search_fields = ('title', 'excerpt', 'content', 'acknowledgement_note')
    inlines = [BlogPostTagInline, BlogPostImageInline, BlogPostReferenceInline]
    actions = ('publish_selected_posts', 'archive_selected_posts')

    @admin.action(description='Publish selected posts')
    def publish_selected_posts(self, request, queryset):
        updated = queryset.update(status=BlogPost.Status.PUBLISHED)
        self.message_user(request, f'Published {updated} post(s).')

    @admin.action(description='Archive selected posts')
    def archive_selected_posts(self, request, queryset):
        updated = queryset.update(status=BlogPost.Status.ARCHIVED)
        self.message_user(request, f'Archived {updated} post(s).')


@admin.register(BlogPostImage)
class BlogPostImageAdmin(admin.ModelAdmin):
    list_display = ('post', 'insert_after_paragraph', 'position_alignment', 'display_size', 'display_order')
    list_filter = ('position_alignment', 'display_size')
    search_fields = ('post__title', 'caption')


@admin.register(BlogPostReference)
class BlogPostReferenceAdmin(admin.ModelAdmin):
    list_display = ('post', 'reference_type', 'title', 'url', 'display_order')
    list_filter = ('reference_type',)
    search_fields = ('post__title', 'title', 'url', 'note')


@admin.register(BlogComment)
class BlogCommentAdmin(admin.ModelAdmin):
    list_display = ('post', 'user', 'parent', 'is_edited', 'created_at')
    list_filter = ('is_edited', 'created_at')
    search_fields = ('post__title', 'user__email', 'content')


@admin.register(BlogReaction)
class BlogReactionAdmin(admin.ModelAdmin):
    list_display = ('post', 'user', 'reaction_type', 'created_at')
    list_filter = ('reaction_type',)


@admin.register(BlogCommentReaction)
class BlogCommentReactionAdmin(admin.ModelAdmin):
    list_display = ('comment', 'user', 'reaction_type', 'created_at')
    list_filter = ('reaction_type',)


@admin.register(BlogBookmark)
class BlogBookmarkAdmin(admin.ModelAdmin):
    list_display = ('user', 'post', 'created_at')
    search_fields = ('user__email', 'post__title')


@admin.register(BlogViewTrack)
class BlogViewTrackAdmin(admin.ModelAdmin):
    list_display = ('post', 'user', 'ip_address', 'created_at')
    date_hierarchy = 'created_at'
    readonly_fields = ('post', 'user', 'ip_address', 'user_agent', 'browsing_source', 'created_at')

    def has_add_permission(self, request):
        return False
