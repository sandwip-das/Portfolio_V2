"""Root URL configuration for Portfolio V2 backend."""

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from apps.core.urls import auth_urlpatterns, core_urlpatterns

from .views import health_check

urlpatterns = [
    path(settings.DJANGO_ADMIN_URL, admin.site.urls),
    path(settings.CUSTOM_ADMIN_API_PREFIX, include('apps.core.admin_urls')),
    path('api/v1/health/', health_check, name='api-health-check'),
    path('api/v1/auth/', include(auth_urlpatterns)),
    path('api/v1/core/', include(core_urlpatterns)),
    path('api/v1/blog/', include('apps.blog.urls')),
    path('api/v1/lms/', include('apps.lms.urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
