"""Basic smoke tests for Portfolio V2 backend setup."""

from django.conf import settings
from django.test import TestCase
from django.urls import reverse


class BackendSetupSmokeTests(TestCase):
    def test_health_endpoint_returns_ok(self) -> None:
        response = self.client.get(reverse('api-health-check'))
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload['status'], 'ok')
        self.assertEqual(payload['service'], 'portfolio-v2-backend')
        self.assertTrue(payload['database']['connected'])

    def test_default_admin_path_is_obscured(self) -> None:
        default_admin = self.client.get('/admin/')
        self.assertEqual(default_admin.status_code, 404)
        configured_admin = self.client.get(f'/{settings.DJANGO_ADMIN_URL}')
        self.assertIn(configured_admin.status_code, (200, 302))

    def test_drf_default_permission_fails_closed(self) -> None:
        self.assertEqual(
            settings.REST_FRAMEWORK['DEFAULT_PERMISSION_CLASSES'],
            ['rest_framework.permissions.IsAuthenticated'],
        )
