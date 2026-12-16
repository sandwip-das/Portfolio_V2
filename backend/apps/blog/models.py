"""
Standalone Blog application 3NF relational models.
Supports dynamic BlogSiteSettings, paragraph-paced articles,
precision interleaved images, nested comments, reactions, bookmarks,
and 3NF reader view analytics.
"""

import math
import re

from django.conf import settings
from django.db import models
from django.utils import timezone
from django.utils.text import slugify

from apps.common.models import PositionedImageModel, SingletonModel
from apps.common.sanitizers import sanitize_html, sanitize_plain_text


class BlogSiteSettings(SingletonModel):
    """Singleton configuration governing the standalone Blog domain, branding, reading theme, and gate."""

    class ThemeMode(models.TextChoices):
        DARK = 'dark', 'Dark Mode'
        LIGHT = 'light', 'Light Mode'

    class ReadingWidth(models.TextChoices):
        NARROW = 'narrow', 'Narrow (720px)'
        STANDARD = 'standard', 'Standard (820px)'
        WIDE = 'wide', 'Wide (960px)'

    app_base_url = models.URLField(max_length=255, default='http://localhost:3000/blog')
    custom_domain = models.CharField(max_length=160, blank=True, default='')
    portfolio_home_url = models.URLField(max_length=255, default='http://localhost:3000')
    blog_title = models.CharField(max_length=160, default='Technical Blog')
    brand_name = models.CharField(max_length=120, default='Editorial Portal')
    logo = models.ImageField(upload_to='site/blog/', blank=True, null=True)
    favicon = models.ImageField(upload_to='site/blog/', blank=True, null=True)

    hero_heading = models.CharField(max_length=200, default='Engineering, AI, and Physics Notes')
    hero_subtitle = models.TextField(
        default='Deep dives into scientific Python, machine learning architectures, and semiconductor physics.',
    )
    search_placeholder = models.CharField(max_length=120, default='Search articles, tags, or topics...')
    posts_per_page = models.PositiveSmallIntegerField(default=9)

    default_theme = models.CharField(max_length=12, choices=ThemeMode.choices, default=ThemeMode.DARK)
    allow_theme_toggle = models.BooleanField(default=True)
    default_reading_width = models.CharField(max_length=16, choices=ReadingWidth.choices, default=ReadingWidth.STANDARD)
    default_line_height = models.DecimalField(max_digits=3, decimal_places=2, default=1.75)
    default_max_lines_per_paragraph = models.PositiveSmallIntegerField(default=5)

    require_login_for_access = models.BooleanField(default=True)
    require_login_for_full_article = models.BooleanField(default=True)
    auth_gate_heading = models.CharField(max_length=160, default='Sign in to read the full article')
    auth_gate_message = models.TextField(
        default='Continue with your email account to unlock full technical tutorials, comments, and bookmarks.',
    )
    back_to_portfolio_label = models.CharField(max_length=60, default='Back to Portfolio')
    footer_text = models.CharField(max_length=220, default='Portfolio V2 Editorial Blog')
    seo_meta_description = models.CharField(max_length=300, blank=True, default='')
    seo_og_image = models.ImageField(upload_to='site/blog/seo/', blank=True, null=True)
    ui_config_json = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = 'blog_site_settings'
        verbose_name = 'Blog Site Settings'
        verbose_name_plural = 'Blog Site Settings'

    def __str__(self) -> str:
        return f'{self.blog_title} Settings'


class BlogCategory(models.Model):
    """Primary category taxonomy for Blog articles."""

    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=120, unique=True, blank=True)
    description = models.TextField(blank=True, default='')
    badge_color = models.CharField(max_length=24, default='#f97316')
    display_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'blog_category'
        verbose_name_plural = 'Blog Categories'
        ordering = ['display_order', 'name']
        indexes = [
            models.Index(fields=['is_active', 'display_order'], name='blog_cat_act_ord_idx'),
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name


class BlogTag(models.Model):
    """Granular topic tags for Blog posts."""

    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(max_length=100, unique=True, blank=True)

    class Meta:
        db_table = 'blog_tag'
        ordering = ['name']

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name


class BlogPost(models.Model):
    """Editorial article supporting reading width, paragraph pacing, and inline media."""

    class Status(models.TextChoices):
        DRAFT = 'draft', 'Draft'
        PUBLISHED = 'published', 'Published'
        ARCHIVED = 'archived', 'Archived'

    class ReadingWidth(models.TextChoices):
        NARROW = 'narrow', 'Narrow (720px)'
        STANDARD = 'standard', 'Standard (820px)'
        WIDE = 'wide', 'Wide (960px)'

    class LineHeightPreset(models.TextChoices):
        COMPACT = 'compact', 'Compact'
        COMFORTABLE = 'comfortable', 'Comfortable'
        RELAXED = 'relaxed', 'Relaxed'

    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='blog_posts',
    )
    category = models.ForeignKey(
        BlogCategory,
        on_delete=models.PROTECT,
        related_name='posts',
    )
    title = models.CharField(max_length=220)
    slug = models.SlugField(max_length=240, unique=True, blank=True)
    cover_image = models.ImageField(upload_to='blog/covers/%Y/%m/', blank=True, null=True)
    excerpt = models.TextField(blank=True, default='')
    content = models.TextField()
    tags = models.ManyToManyField(BlogTag, through='BlogPostTag', related_name='posts', blank=True)

    reading_time_minutes = models.PositiveSmallIntegerField(default=3)
    reading_width = models.CharField(max_length=16, choices=ReadingWidth.choices, default=ReadingWidth.STANDARD)
    line_height_preset = models.CharField(
        max_length=16,
        choices=LineHeightPreset.choices,
        default=LineHeightPreset.COMFORTABLE,
    )
    paragraph_spacing = models.CharField(max_length=16, default='1.25rem')
    target_lines_per_paragraph = models.PositiveSmallIntegerField(default=5)
    enable_drop_cap = models.BooleanField(default=False)
    show_table_of_contents = models.BooleanField(default=True)

    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    is_featured_on_home = models.BooleanField(default=False)
    acknowledgement_note = models.TextField(blank=True, default='')
    seo_meta_description = models.CharField(max_length=300, blank=True, default='')
    published_at = models.DateTimeField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'blog_post'
        ordering = ['-published_at', '-created_at']
        indexes = [
            models.Index(fields=['status', 'published_at'], name='blog_post_stat_pub_idx'),
            models.Index(fields=['category', 'status', 'published_at'], name='blog_post_cat_stat_pub_idx'),
            models.Index(fields=['is_featured_on_home', 'status'], name='blog_post_home_stat_idx'),
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.title) or 'post'
            slug = base
            counter = 1
            while BlogPost.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug = f'{base}-{counter}'
                counter += 1
            self.slug = slug
        self.content = sanitize_html(self.content)
        self.excerpt = sanitize_plain_text(self.excerpt)
        self.acknowledgement_note = sanitize_plain_text(self.acknowledgement_note)
        if not self.excerpt:
            plain_body = sanitize_plain_text(self.content)
            if len(plain_body) > 220:
                self.excerpt = plain_body[:220].rsplit(' ', 1)[0].rstrip('.,;:') + '...'
            else:
                self.excerpt = plain_body
        word_count = len(re.findall(r'\w+', sanitize_plain_text(self.content)))
        self.reading_time_minutes = max(1, math.ceil(word_count / 200))
        if self.status == self.Status.PUBLISHED and not self.published_at:
            self.published_at = timezone.now()
        super().save(*args, **kwargs)

    def get_preview_paragraphs(self, limit: int = 2) -> list[str]:
        """Return opening plain/clean paragraphs for SSR SEO previews."""
        blocks = [b.strip() for b in re.split(r'</p>|\n\s*\n', self.content or '') if b.strip()]
        cleaned = []
        for block in blocks[:limit]:
            cleaned.append(sanitize_plain_text(block))
        return [p for p in cleaned if p]

    def __str__(self) -> str:
        return self.title


class BlogPostTag(models.Model):
    """Bridge table linking BlogPost and BlogTag."""

    post = models.ForeignKey(BlogPost, on_delete=models.CASCADE, related_name='post_tags')
    tag = models.ForeignKey(BlogTag, on_delete=models.CASCADE, related_name='tag_posts')

    class Meta:
        db_table = 'blog_post_tag'
        constraints = [
            models.UniqueConstraint(fields=['post', 'tag'], name='blog_post_tag_uniq'),
        ]


class BlogPostImage(PositionedImageModel):
    """Positioned article image placed cleanly after exact paragraph numbers."""

    post = models.ForeignKey(BlogPost, on_delete=models.CASCADE, related_name='positioned_images')
    rounded_corners = models.BooleanField(default=True)

    class Meta:
        db_table = 'blog_post_image'
        ordering = ['insert_after_paragraph', 'display_order', 'id']
        indexes = [
            models.Index(
                fields=['post', 'insert_after_paragraph', 'display_order'],
                name='blog_img_post_para_ord_idx',
            ),
        ]

    def __str__(self) -> str:
        return f'{self.post.title} [After P{self.insert_after_paragraph}]'


class BlogPostReference(models.Model):
    """Footer acknowledgement, copyright attribution, and external source links for a blog post."""

    class ReferenceType(models.TextChoices):
        REFERENCE = 'reference', 'Reference'
        SOURCE = 'source', 'Original Source'
        ACKNOWLEDGEMENT = 'acknowledgement', 'Acknowledgement'
        COPYRIGHT = 'copyright', 'Copyright Credit'
        RESOURCE = 'resource', 'Resource Link'

    post = models.ForeignKey(BlogPost, on_delete=models.CASCADE, related_name='references')
    title = models.CharField(max_length=220)
    url = models.URLField(max_length=500, blank=True, default='')
    reference_type = models.CharField(
        max_length=20,
        choices=ReferenceType.choices,
        default=ReferenceType.REFERENCE,
    )
    note = models.CharField(max_length=300, blank=True, default='')
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'blog_post_reference'
        ordering = ['display_order', 'id']
        indexes = [
            models.Index(fields=['post', 'display_order'], name='blog_ref_post_ord_idx'),
        ]

    def save(self, *args, **kwargs):
        self.title = sanitize_plain_text(self.title)
        self.note = sanitize_plain_text(self.note)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f'{self.post.title} - {self.title}'


class BlogComment(models.Model):
    """Nested reader comments with unlimited reply depth."""

    post = models.ForeignKey(BlogPost, on_delete=models.CASCADE, related_name='comments')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='blog_comments')
    parent = models.ForeignKey(
        'self',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='replies',
    )
    content = models.TextField()
    is_edited = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'blog_comment'
        ordering = ['created_at']
        indexes = [
            models.Index(fields=['post', 'parent', 'created_at'], name='blog_cmt_post_par_crt_idx'),
            models.Index(fields=['user'], name='blog_cmt_user_idx'),
        ]

    def save(self, *args, **kwargs):
        self.content = sanitize_plain_text(self.content)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f'Comment by {self.user.email} on {self.post.title}'


class BlogReaction(models.Model):
    """Single like or dislike reaction per user per article."""

    class ReactionType(models.TextChoices):
        LIKE = 'like', 'Like'
        DISLIKE = 'dislike', 'Dislike'

    post = models.ForeignKey(BlogPost, on_delete=models.CASCADE, related_name='reactions')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='blog_reactions')
    reaction_type = models.CharField(max_length=12, choices=ReactionType.choices)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'blog_reaction'
        constraints = [
            models.UniqueConstraint(fields=['post', 'user'], name='blog_reaction_post_user_uniq'),
        ]


class BlogCommentReaction(models.Model):
    """Single like or dislike reaction per user per comment."""

    class ReactionType(models.TextChoices):
        LIKE = 'like', 'Like'
        DISLIKE = 'dislike', 'Dislike'

    comment = models.ForeignKey(BlogComment, on_delete=models.CASCADE, related_name='reactions')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='blog_comment_reactions')
    reaction_type = models.CharField(max_length=12, choices=ReactionType.choices)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'blog_comment_reaction'
        constraints = [
            models.UniqueConstraint(fields=['comment', 'user'], name='blog_cmtrxn_cmt_user_uniq'),
        ]


class BlogBookmark(models.Model):
    """Saved blog articles per reader."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='blog_bookmarks')
    post = models.ForeignKey(BlogPost, on_delete=models.CASCADE, related_name='bookmarks')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'blog_bookmark'
        constraints = [
            models.UniqueConstraint(fields=['user', 'post'], name='blog_bookmark_user_post_uniq'),
        ]


class BlogViewTrack(models.Model):
    """Reader analytics log strictly in 3NF without duplicate user profile fields."""

    post = models.ForeignKey(BlogPost, on_delete=models.CASCADE, related_name='view_tracks')
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='blog_view_tracks',
    )
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=512, blank=True, default='')
    browsing_source = models.CharField(max_length=512, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'blog_view_track'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['post', 'created_at'], name='blog_view_post_crt_idx'),
            models.Index(fields=['user'], name='blog_view_user_idx'),
        ]
