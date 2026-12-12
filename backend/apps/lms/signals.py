"""Lifecycle signals ensuring every user receives a LearnerStats record."""

from django.contrib.auth import get_user_model
from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import LearnerStats

User = get_user_model()


@receiver(post_save, sender=User)
def ensure_learner_stats(sender, instance, created, **kwargs):
    if created:
        LearnerStats.objects.get_or_create(user=instance)
