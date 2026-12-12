"""
Shared abstract base models enforcing DRY design across core, blog, and lms.
"""

from django.conf import settings
from django.db import models


class TimeStampedAuditModel(models.Model):
    """Provides creation/update timestamps and nullable audit actor FKs."""

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='%(app_label)s_%(class)s_created',
        editable=False,
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='%(app_label)s_%(class)s_updated',
        editable=False,
    )

    class Meta:
        abstract = True


class SingletonModel(models.Model):
    """Enforces a single persistent configuration row (id = 1) per settings table."""

    updated_at = models.DateTimeField(auto_now=True)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='%(app_label)s_%(class)s_updated',
        editable=False,
    )

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        return (0, {})

    @classmethod
    def get_solo(cls):
        """Retrieve or create the singleton settings row safely."""
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


class PositionedImageModel(models.Model):
    """
    Shared abstract schema for paragraph-positioned rich media used by
    blog_post_image and lms_lesson_image.
    """

    class Alignment(models.TextChoices):
        FULL_WIDTH = 'full_width', 'Full Width'
        CENTER = 'center', 'Center'
        LEFT_FLOAT = 'left_float', 'Left Float'
        RIGHT_FLOAT = 'right_float', 'Right Float'
        GRID_2COL = 'grid_2col', 'Two-Column Grid'
        GRID_4COL = 'grid_4col', 'Four-Column Grid'
        CAROUSEL = 'carousel', 'Carousel'

    class DisplaySize(models.TextChoices):
        SMALL = 'small', 'Small'
        MEDIUM = 'medium', 'Medium'
        LARGE = 'large', 'Large'
        FULL = 'full', 'Full'

    image = models.ImageField(upload_to='positioned_media/%Y/%m/')
    caption = models.CharField(max_length=255, blank=True, default='')
    alt_text = models.CharField(max_length=255, blank=True, default='')
    insert_after_paragraph = models.PositiveIntegerField(
        default=1,
        help_text='Paragraph index (1-based) after which this image renders.',
    )
    position_alignment = models.CharField(
        max_length=20,
        choices=Alignment.choices,
        default=Alignment.CENTER,
    )
    display_size = models.CharField(
        max_length=16,
        choices=DisplaySize.choices,
        default=DisplaySize.LARGE,
    )
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        abstract = True
