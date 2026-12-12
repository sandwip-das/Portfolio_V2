"""Root URL configuration for Portfolio V2 base backend."""

from django.conf import settings
from django.contrib import admin
from django.urls import path

from .views import health_check

urlpatterns = [
    path(settings.DJANGO_ADMIN_URL, admin.site.urls),
    path('api/v1/health/', health_check, name='api-health-check'),
]
