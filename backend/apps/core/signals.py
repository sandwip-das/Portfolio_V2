"""Lifecycle signals for core_user and session/profile synchronization."""

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from .models import UserProfile

User = get_user_model()


@receiver(post_save, sender=User)
def ensure_user_profile(sender, instance, created, **kwargs):
    """Ensure every created user gets a 1-to-1 core_user_profile row."""
    if created:
        UserProfile.objects.get_or_create(user=instance)


@receiver(post_delete, sender=User)
def cleanup_user_caches(sender, instance, **kwargs):
    """Clean temporary OTP / reset cache entries if a user is deleted."""
    if instance.email:
        cache.delete(f'pwd_reset_otp:{instance.email.lower()}')
