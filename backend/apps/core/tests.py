import datetime
import json
import re
from datetime import timedelta
from io import BytesIO
from unittest.mock import MagicMock, patch

from django.conf import settings
from django.contrib.admin.models import LogEntry
from django.core import mail
from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from PIL import Image
from rest_framework import status
from rest_framework.test import APIClient

from apps.common.storage import CloudinaryMediaStorage, configure_cloudinary_from_env
from apps.common.validators import validate_document_file, validate_image_file

from .models import (
    ContactMessage,
    CoreSiteSettings,
    PendingRegistration,
    Project,
    Review,
    Service,
    ServiceBooking,
    SiteVisitorTrack,
    SkillCategory,
    SkillItem,
    User,
)


class CoreSecurityAuthAndCRMTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.admin_prefix = f'/{settings.CUSTOM_ADMIN_API_PREFIX}'
        self.django_admin_prefix = f'/{settings.DJANGO_ADMIN_URL}'
        self.superuser = User.objects.create_superuser(
            username='sandwip',
            email='sandipdas050@gmail.com',
            password='StrongPassword123!',
        )
        self.regular_user = User.objects.create_user(
            username='learner_one',
            email='learner@example.com',
            password='StrongPassword123!',
        )
        self.site_settings = CoreSiteSettings.get_solo()
        self.service = Service.objects.create(
            settings=self.site_settings,
            title='Physics Simulation Consulting',
            short_summary='Custom scientific Python simulation modeling.',
            is_active=True,
        )

    def _get_csrf_headers(self, client: APIClient) -> dict:
        resp = client.get('/api/v1/auth/csrf/')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        token = resp.json()['csrfToken']
        return {'HTTP_X_CSRFTOKEN': token}

    def test_singleton_and_user_profile_signal_and_3nf(self):
        # UserProfile created automatically via signal
        self.assertTrue(hasattr(self.regular_user, 'profile'))
        # Singleton prevents duplicate settings or delete
        deleted = self.site_settings.delete()
        self.assertEqual(deleted, (0, {}))
        self.assertEqual(CoreSiteSettings.objects.count(), 1)
        # SiteVisitorTrack excludes duplicated profile snapshot fields
        field_names = {f.name for f in SiteVisitorTrack._meta.fields}
        self.assertNotIn('email', field_names)
        self.assertNotIn('contact_number', field_names)

    def test_otp_signup_httponly_jwt_refresh_rotation_and_logout(self):
        mail.outbox.clear()
        reg_resp = self.client.post(
            '/api/v1/auth/register/',
            {
                'username': 'new_learner',
                'email': 'new_learner@example.com',
                'password': 'StrongPassword123!',
                'confirm_password': 'StrongPassword123!',
                'full_name': 'Alice Researcher',
            },
            format='json',
        )
        self.assertEqual(reg_resp.status_code, status.HTTP_201_CREATED)
        reg_data = reg_resp.json()
        self.assertIn('verification_token', reg_data)
        self.assertNotIn('otp', reg_data)
        self.assertEqual(len(mail.outbox), 1)

        match = re.search(r'(\d{6})', mail.outbox[0].body)
        self.assertIsNotNone(match)
        otp_code = match.group(1)

        # Wrong OTP fails
        bad_verify = self.client.post(
            '/api/v1/auth/verify-otp/',
            {'verification_token': reg_data['verification_token'], 'otp': '000000'},
            format='json',
        )
        self.assertEqual(bad_verify.status_code, status.HTTP_400_BAD_REQUEST)

        # Correct OTP verifies, creates user, sets HttpOnly cookies
        verify_resp = self.client.post(
            '/api/v1/auth/verify-otp/',
            {'verification_token': reg_data['verification_token'], 'otp': otp_code},
            format='json',
        )
        self.assertEqual(verify_resp.status_code, status.HTTP_201_CREATED)
        self.assertIn('pv2_access', verify_resp.cookies)
        self.assertIn('pv2_refresh', verify_resp.cookies)
        self.assertTrue(verify_resp.cookies['pv2_access']['httponly'])
        self.assertTrue(verify_resp.cookies['pv2_refresh']['httponly'])

        # Zero-leak: user payload has no admin hints
        user_payload = verify_resp.json()['user']
        self.assertNotIn('is_superuser', user_payload)
        self.assertNotIn('is_staff', user_payload)

        # Cookie auth works on GET /me/
        me_resp = self.client.get('/api/v1/auth/me/')
        self.assertEqual(me_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(me_resp.json()['email'], 'new_learner@example.com')

        # CSRF required for unsafe cookie-authenticated PATCH /me/
        csrf_client = APIClient(enforce_csrf_checks=True)
        csrf_client.cookies = self.client.cookies.copy()
        unprotected_patch = csrf_client.patch(
            '/api/v1/auth/me/',
            {'profession': '<script>xss()</script>Physicist'},
            format='json',
        )
        self.assertEqual(unprotected_patch.status_code, status.HTTP_403_FORBIDDEN)

        csrf_headers = self._get_csrf_headers(csrf_client)
        protected_patch = csrf_client.patch(
            '/api/v1/auth/me/',
            {'profession': '<script>xss()</script>Physicist'},
            format='json',
            **csrf_headers,
        )
        self.assertEqual(protected_patch.status_code, status.HTTP_200_OK)
        self.assertEqual(protected_patch.json()['profile']['profession'], 'xss()Physicist')

        # Refresh token rotation blacklists consumed token (CSRF checked on cookie refresh)
        unprotected_refresh = csrf_client.post('/api/v1/auth/refresh/')
        self.assertEqual(unprotected_refresh.status_code, status.HTTP_403_FORBIDDEN)

        old_refresh = csrf_client.cookies['pv2_refresh'].value
        refresh_resp = csrf_client.post('/api/v1/auth/refresh/', **csrf_headers)
        self.assertEqual(refresh_resp.status_code, status.HTTP_200_OK)
        self.assertNotEqual(csrf_client.cookies['pv2_refresh'].value, old_refresh)

        # Replaying old refresh token fails (token is blacklisted)
        replay_client = APIClient()
        replay_client.cookies['pv2_refresh'] = old_refresh
        replay_resp = replay_client.post('/api/v1/auth/refresh/')
        self.assertEqual(replay_resp.status_code, status.HTTP_401_UNAUTHORIZED)

        # Logout clears cookies and blacklists active token
        logout_resp = csrf_client.post('/api/v1/auth/logout/', **csrf_headers)
        self.assertEqual(logout_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(csrf_client.get('/api/v1/auth/me/').status_code, status.HTTP_401_UNAUTHORIZED)

    def test_password_reset_otp_flow(self):
        mail.outbox.clear()
        req = self.client.post(
            '/api/v1/auth/password-reset/request/',
            {'email': 'learner@example.com'},
            format='json',
        )
        self.assertEqual(req.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)
        otp = re.search(r'(\d{6})', mail.outbox[0].body).group(1)

        confirm = self.client.post(
            '/api/v1/auth/password-reset/confirm/',
            {
                'email': 'learner@example.com',
                'otp': otp,
                'new_password': 'UpdatedSecurePassword789!',
                'confirm_password': 'UpdatedSecurePassword789!',
            },
            format='json',
        )
        self.assertEqual(confirm.status_code, status.HTTP_200_OK)

        login = self.client.post(
            '/api/v1/auth/login/',
            {'identifier': 'learner@example.com', 'password': 'UpdatedSecurePassword789!'},
            format='json',
        )
        self.assertEqual(login.status_code, status.HTTP_200_OK)

    def test_public_bootstrap_zero_leak_and_sanitized_forms(self):
        Approved = Review.objects.create(
            reviewer_name='Approved Client',
            reviewer_email='secret@client.com',
            rating=5,
            comment='Excellent research.',
            is_approved=True,
        )
        Review.objects.create(
            reviewer_name='Pending Client',
            reviewer_email='hidden@client.com',
            rating=4,
            comment='Waiting moderation.',
            is_approved=False,
        )

        resp = self.client.get('/api/v1/core/bootstrap/')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        body_text = json.dumps(resp.json())
        self.assertNotIn(settings.DJANGO_ADMIN_URL.rstrip('/'), body_text)
        self.assertNotIn(settings.CUSTOM_ADMIN_API_PREFIX.rstrip('/'), body_text)
        self.assertNotIn('secret@client.com', body_text)
        self.assertNotIn('Pending Client', body_text)
        self.assertEqual(len(resp.json()['reviews']), 1)
        self.assertEqual(resp.json()['reviews'][0]['id'], Approved.pk)

        # XSS payload sanitized on public contact form
        contact_resp = self.client.post(
            '/api/v1/core/contact/',
            {
                'sender_name': '<b>Bob</b>',
                'sender_email': 'bob@example.com',
                'subject': '<script>alert(1)</script>Inquiry',
                'message': '<img src=x onerror=alert(1)>Hello world',
            },
            format='json',
        )
        self.assertEqual(contact_resp.status_code, status.HTTP_201_CREATED)
        msg = ContactMessage.objects.get(pk=contact_resp.json()['id'])
        self.assertNotIn('<script>', msg.subject)
        self.assertNotIn('<img', msg.message)

    def test_booking_conflict_and_superuser_crm_isolation(self):
        # Regular user cannot log into Custom Admin CRM
        forbidden_login = self.client.post(
            f'{self.admin_prefix}auth/login/',
            {'identifier': 'learner@example.com', 'password': 'StrongPassword123!'},
            format='json',
        )
        self.assertEqual(forbidden_login.status_code, status.HTTP_403_FORBIDDEN)

        # Regular authenticated user cannot access CRM schema or Django Admin URL
        self.client.post(
            '/api/v1/auth/login/',
            {'identifier': 'learner@example.com', 'password': 'StrongPassword123!'},
            format='json',
        )
        self.assertEqual(self.client.get(f'{self.admin_prefix}schema/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get(f'{self.admin_prefix}notifications/').status_code, status.HTTP_403_FORBIDDEN)

        # Superuser logs into hidden Custom Admin CRM
        admin_client = APIClient()
        admin_login = admin_client.post(
            f'{self.admin_prefix}auth/login/',
            {'identifier': 'sandwip', 'password': 'StrongPassword123!'},
            format='json',
        )
        self.assertEqual(admin_login.status_code, status.HTTP_200_OK)
        csrf_headers = self._get_csrf_headers(admin_client)

        # Sequential model ordering in schema
        schema_resp = admin_client.get(f'{self.admin_prefix}schema/')
        self.assertEqual(schema_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(schema_resp.json()['recent_actions'], [])
        core_models = [m['object_name'] for m in schema_resp.json()['apps']['core']]
        self.assertEqual(core_models[0], 'CoreSiteSettings')
        self.assertLess(core_models.index('NavbarMenu'), core_models.index('Project'))

        # Create Project with nested inline ProjectImage and check LogEntry
        create_proj = admin_client.post(
            f'{self.admin_prefix}models/core/project/',
            {
                'settings': self.site_settings.pk,
                'title': 'Quantum Tunneling Simulator',
                'description': 'Numerical solver for 1D potentials.',
                'is_featured': True,
                'display_order': 1,
            },
            format='json',
            **csrf_headers,
        )
        self.assertEqual(create_proj.status_code, status.HTTP_201_CREATED)
        proj_id = create_proj.json()['id']

        # Detail includes _history timeline from django_admin_log
        detail = admin_client.get(f'{self.admin_prefix}models/core/project/{proj_id}/')
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertEqual(len(detail.json()['_history']), 1)

        # Quick edit & Cascade preview & CSV export
        quick = admin_client.post(
            f'{self.admin_prefix}models/core/project/quick-edit/',
            {'rows': [{'id': proj_id, 'is_featured': False, 'display_order': 3}]},
            format='json',
            **csrf_headers,
        )
        self.assertEqual(quick.status_code, status.HTTP_200_OK)
        self.assertFalse(Project.objects.get(pk=proj_id).is_featured)

        cascade = admin_client.get(f'{self.admin_prefix}models/core/project/{proj_id}/?cascade_preview=1')
        self.assertEqual(cascade.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(cascade.json()['cascade_objects']), 1)

        csv_resp = admin_client.get(f'{self.admin_prefix}models/core/project/?export=csv')
        self.assertEqual(csv_resp.status_code, status.HTTP_200_OK)
        self.assertIn('Quantum Tunneling Simulator', csv_resp.content.decode('utf-8'))

        # Batch-add comma-separated skills
        cat = SkillCategory.objects.create(settings=self.site_settings, name='Scientific Python', display_order=1)
        batch_resp = admin_client.post(
            f'{self.admin_prefix}skills/batch-add/',
            {'category_id': cat.pk, 'skills_csv': 'NumPy, Pandas, SciPy, NumPy'},
            format='json',
            **csrf_headers,
        )
        self.assertEqual(batch_resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(SkillItem.objects.filter(category=cat).count(), 3)

        # Create two overlapping bookings and test conflict + Accept action
        tomorrow = timezone.localdate() + timedelta(days=1)
        b1 = ServiceBooking.objects.create(
            service=self.service,
            client_name='Client A',
            client_email='a@example.com',
            date_from=tomorrow,
            date_to=tomorrow,
            time_from=datetime.time(10, 0),
            time_to=datetime.time(12, 0),
        )
        b2 = ServiceBooking.objects.create(
            service=self.service,
            client_name='Client B',
            client_email='b@example.com',
            date_from=tomorrow,
            date_to=tomorrow,
            time_from=datetime.time(11, 0),
            time_to=datetime.time(13, 0),
        )
        self.assertEqual(b1.get_conflicting_bookings().count(), 1)
        bell = admin_client.get(f'{self.admin_prefix}notifications/').json()
        self.assertEqual(bell['booking_conflicts'], 2)

        mail.outbox.clear()
        accept_resp = admin_client.post(f'{self.admin_prefix}bookings/{b1.pk}/accept/', **csrf_headers)
        self.assertEqual(accept_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(accept_resp.json()['status'], ServiceBooking.Status.ACCEPTED)
        self.assertEqual(len(mail.outbox), 1)
        self.assertTrue(LogEntry.objects.exists())

        today_str = timezone.localdate().isoformat()
        hist_core = admin_client.get(
            f'{self.admin_prefix}activity-history/?topic=core.project&action=1&date_from={today_str}&date_to={today_str}'
        )
        self.assertEqual(hist_core.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(hist_core.json()['count'], 1)
        hist_blog = admin_client.get(f'{self.admin_prefix}activity-history/?topic=blog')
        self.assertEqual(hist_blog.status_code, status.HTTP_200_OK)
        self.assertEqual(hist_blog.json()['count'], 0)
        self.assertEqual(
            admin_client.get(f'{self.admin_prefix}activity-history/?date_from=not-a-date').status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_resend_otp_change_password_and_idor_safe_my_activity(self):
        # Resend OTP updates code
        mail.outbox.clear()
        reg = self.client.post(
            '/api/v1/auth/register/',
            {
                'username': 'otp_user',
                'email': 'otp_user@example.com',
                'password': 'StrongPassword123!',
                'confirm_password': 'StrongPassword123!',
            },
            format='json',
        )
        token = reg.json()['verification_token']
        resend = self.client.post('/api/v1/auth/resend-otp/', {'verification_token': token}, format='json')
        self.assertEqual(resend.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 2)

        # Authenticated user changes password and inspects ONLY their own bookings
        self.client.force_authenticate(user=self.regular_user)
        ch_pw = self.client.post(
            '/api/v1/auth/change-password/',
            {
                'old_password': 'StrongPassword123!',
                'new_password': 'NewStrongPassword456!',
                'confirm_password': 'NewStrongPassword456!',
            },
            format='json',
        )
        self.assertEqual(ch_pw.status_code, status.HTTP_200_OK)

        tomorrow = timezone.localdate() + timedelta(days=2)
        ServiceBooking.objects.create(
            service=self.service,
            user=self.regular_user,
            client_name='Learner One',
            client_email='learner@example.com',
            date_from=tomorrow,
            date_to=tomorrow,
            time_from=datetime.time(9, 0),
            time_to=datetime.time(10, 0),
        )
        ServiceBooking.objects.create(
            service=self.service,
            user=self.superuser,
            client_name='Other User',
            client_email='sandipdas050@gmail.com',
            date_from=tomorrow,
            date_to=tomorrow,
            time_from=datetime.time(14, 0),
            time_to=datetime.time(15, 0),
        )
        act_resp = self.client.get('/api/v1/core/my-activity/')
        self.assertEqual(act_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(act_resp.json()['bookings']), 1)
        self.assertEqual(act_resp.json()['bookings'][0]['date_from'], tomorrow.isoformat())

    @override_settings(
        GOOGLE_OAUTH_CLIENT_ID='google-client-test-id',
        FACEBOOK_APP_ID='fb-app-test-id',
        FACEBOOK_APP_SECRET='super-secret-fb-key-never-leak',
    )
    def test_oauth_config_never_exposes_secrets_and_google_exchange_works(self):
        cfg_resp = self.client.get('/api/v1/auth/oauth/config/')
        self.assertEqual(cfg_resp.status_code, status.HTTP_200_OK)
        payload = cfg_resp.json()
        self.assertTrue(payload['google_enabled'])
        self.assertEqual(payload['google_client_id'], 'google-client-test-id')
        self.assertTrue(payload['facebook_enabled'])
        self.assertEqual(payload['facebook_app_id'], 'fb-app-test-id')
        self.assertNotIn('super-secret-fb-key-never-leak', cfg_resp.content.decode('utf-8'))

        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            'aud': 'google-client-test-id',
            'email_verified': True,
            'email': 'oauth_learner@example.com',
            'given_name': 'OAuth',
            'family_name': 'Learner',
        }
        with patch('apps.core.auth_views.http_requests.get', return_value=mock_resp):
            ex_resp = self.client.post(
                '/api/v1/auth/oauth/exchange/',
                {'provider': 'google', 'token': 'mock-google-id-token'},
                format='json',
            )
        self.assertEqual(ex_resp.status_code, status.HTTP_200_OK)
        self.assertIn('pv2_access', ex_resp.cookies)
        oauth_user = User.objects.get(email='oauth_learner@example.com')
        self.assertFalse(oauth_user.is_staff)
        self.assertFalse(oauth_user.is_superuser)

    def test_media_upload_validation_and_cloudinary_storage_helper(self):
        self.client.force_authenticate(user=self.regular_user)
        fake_img = SimpleUploadedFile('spoof.png', b'not-a-valid-png-payload', content_type='image/png')
        bad_resp = self.client.patch(
            '/api/v1/auth/me/',
            {'profile_picture': fake_img},
            format='multipart',
        )
        self.assertEqual(bad_resp.status_code, status.HTTP_400_BAD_REQUEST)

        buf = BytesIO()
        Image.new('RGB', (4, 4), color=(249, 115, 22)).save(buf, format='PNG')
        buf.seek(0)
        good_img = SimpleUploadedFile('avatar.png', buf.read(), content_type='image/png')
        ok_resp = self.client.patch(
            '/api/v1/auth/me/',
            {'profile_picture': good_img},
            format='multipart',
        )
        self.assertEqual(ok_resp.status_code, status.HTTP_200_OK)

        validate_document_file(SimpleUploadedFile('notebook.ipynb', b'{"cells": []}', content_type='application/json'))
        with self.assertRaises(DjangoValidationError):
            validate_document_file(SimpleUploadedFile('payload.exe', b'MZ\x90\x00', content_type='application/octet-stream'))
        with self.assertRaises(DjangoValidationError):
            validate_image_file(SimpleUploadedFile('empty.png', b'', content_type='image/png'))

        with patch.dict('os.environ', {'CLOUDINARY_URL': 'cloudinary://123456:secretkey@demo_cloud'}, clear=False):
            self.assertTrue(configure_cloudinary_from_env())
        storage = CloudinaryMediaStorage()
        with patch('cloudinary.utils.cloudinary_url', return_value=('https://res.cloudinary.com/demo_cloud/image/upload/v1/sample.png', {})):
            self.assertEqual(
                storage.url('sample.png'),
                'https://res.cloudinary.com/demo_cloud/image/upload/v1/sample.png',
            )

    def test_hardening_csrf_cloudinary_raw_booking_email_and_crm_inlines(self):
        # 1. Cloudinary raw storage preserves extensions for PDF/notebook files
        storage = CloudinaryMediaStorage()
        pdf_file = SimpleUploadedFile('resume.pdf', b'%PDF-1.4\n%test', content_type='application/pdf')
        with patch('cloudinary.uploader.upload', return_value={'public_id': 'docs/resume.pdf'}) as mock_upload:
            saved_id = storage._save('docs/resume.pdf', pdf_file)
            self.assertEqual(saved_id, 'docs/resume.pdf')
            self.assertEqual(mock_upload.call_args.kwargs['resource_type'], 'raw')
            self.assertEqual(mock_upload.call_args.kwargs['public_id'], 'docs/resume.pdf')

        with patch('cloudinary.utils.cloudinary_url', return_value=('https://res.cloudinary.com/demo/raw/upload/docs/resume.pdf', {})) as mock_url:
            self.assertTrue(storage.url('docs/resume.pdf').endswith('docs/resume.pdf'))
            self.assertEqual(mock_url.call_args.kwargs['resource_type'], 'raw')

        # 2. Refresh & Logout enforce CSRF whenever pv2_refresh cookie is sent, even with decoy body
        csrf_client = APIClient(enforce_csrf_checks=True)
        login_resp = csrf_client.post(
            '/api/v1/auth/login/',
            {'identifier': 'learner@example.com', 'password': 'StrongPassword123!'},
            format='json',
        )
        self.assertEqual(login_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(
            csrf_client.post('/api/v1/auth/refresh/', {'refresh': 'decoy'}, format='json').status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            csrf_client.post('/api/v1/auth/logout/', {'refresh': 'decoy'}, format='json').status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # 3. Public booking dispatches confirmation email to both owner and client
        mail.outbox.clear()
        tomorrow = timezone.localdate() + timedelta(days=3)
        booking_resp = self.client.post(
            '/api/v1/core/bookings/',
            {
                'service': self.service.pk,
                'client_name': 'Alice Physicist',
                'client_email': 'alice@example.com',
                'date_from': tomorrow.isoformat(),
                'date_to': tomorrow.isoformat(),
                'time_from': '10:00:00',
                'time_to': '11:00:00',
                'additional_message': 'Quantum simulation consulting',
            },
            format='json',
        )
        self.assertEqual(booking_resp.status_code, status.HTTP_201_CREATED)
        recipients = [addr for msg in mail.outbox for addr in msg.to]
        self.assertIn('alice@example.com', recipients)
        self.assertGreaterEqual(len(mail.outbox), 2)

        # 4. Superuser Custom Admin CRM inline image upload & filter_specs & auth app exposure
        self.client.force_authenticate(user=self.superuser)
        schema_resp = self.client.get(f'{self.admin_prefix}schema/')
        self.assertEqual(schema_resp.status_code, status.HTTP_200_OK)
        apps_schema = schema_resp.json()['apps']
        self.assertIn('auth', apps_schema)
        blog_post_schema = next(m for m in apps_schema['blog'] if m['model_name'] == 'blogpost')
        self.assertTrue(len(blog_post_schema['filter_specs']) >= 1)

        buf = BytesIO()
        Image.new('RGB', (4, 4), color=(16, 185, 129)).save(buf, format='PNG')
        buf.seek(0)
        inline_img = SimpleUploadedFile('gallery.png', buf.read(), content_type='image/png')
        proj_resp = self.client.post(
            f'{self.admin_prefix}models/core/project/',
            {
                '_payload': json.dumps({
                    'settings': self.site_settings.pk,
                    'title': 'Inline Upload Project',
                    'slug': 'inline-upload-project',
                    'description': 'Testing inline multipart image upload.',
                    '_inlines': {'projectimage': [{'caption': 'Diagram 1', 'display_order': 1}]},
                }),
                '__inline_projectimage_0_image': inline_img,
            },
            format='multipart',
        )
        self.assertEqual(proj_resp.status_code, status.HTTP_201_CREATED)
        proj = Project.objects.get(slug='inline-upload-project')
        self.assertEqual(proj.gallery_images.count(), 1)

    def test_stale_jwt_cookie_does_not_block_login_or_public_endpoints(self):
        self.client.cookies[settings.SIMPLE_JWT.get('AUTH_COOKIE', 'pv2_access')] = 'expired.invalid.jwt'
        bootstrap_resp = self.client.get('/api/v1/core/bootstrap/')
        self.assertEqual(bootstrap_resp.status_code, status.HTTP_200_OK)

        login_resp = self.client.post(
            '/api/v1/auth/login/',
            {'identifier': 'sandwip', 'password': 'StrongPassword123!'},
            format='json',
        )
        self.assertEqual(login_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(login_resp.json()['user']['username'], 'sandwip')

        # Protected endpoints still reject stale invalid cookies with 401
        self.client.cookies.clear()
        self.client.cookies[settings.SIMPLE_JWT.get('AUTH_COOKIE', 'pv2_access')] = 'expired.invalid.jwt'
        me_resp = self.client.get('/api/v1/auth/me/')
        self.assertEqual(me_resp.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_blog_reader_auth_isolated_from_lms_and_blocks_privileged_impersonation(self):
        # Even when entering an existing admin or LMS email, Blog reader login NEVER asks for a password
        # and instead issues an isolated passwordless blog-only JWT session.
        admin_email_reader = self.client.post(
            '/api/v1/auth/blog-reader/',
            {'name': 'Reader Testing Admin Email', 'email': self.superuser.email},
            format='json',
        )
        self.assertEqual(admin_email_reader.status_code, status.HTTP_200_OK)
        admin_blog_dto = admin_email_reader.json()['user']
        self.assertTrue(admin_blog_dto['has_blog_access'])
        self.assertFalse(admin_blog_dto['has_lms_access'])
        self.assertIsNone(admin_blog_dto['profile'])

        # Protected Superuser / CRM, LMS, and Account endpoints MUST reject the passwordless blog-only JWT
        self.assertEqual(
            self.client.get(f'{self.admin_prefix}auth/verify/').status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.get('/api/v1/lms/my-progress/').status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.patch('/api/v1/auth/me/', {'first_name': 'Hacked'}, format='json').status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post(
                '/api/v1/auth/change-password/',
                {
                    'old_password': 'StrongPassword123!',
                    'new_password': 'AnotherPassword123!',
                    'confirm_password': 'AnotherPassword123!',
                },
                format='json',
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        # /auth/me/ GET keeps blog_only isolation intact across reloads without mutating superuser record
        me_resp = self.client.get('/api/v1/auth/me/')
        self.assertEqual(me_resp.status_code, status.HTTP_200_OK)
        self.assertFalse(me_resp.json()['has_lms_access'])
        self.superuser.refresh_from_db()
        self.assertNotEqual(self.superuser.first_name, 'Reader Testing Admin Email')

        # Lightweight Username + Email reader signup works for My Blog without granting LMS access
        self.client.cookies.clear()
        blog_auth = self.client.post(
            '/api/v1/auth/blog-reader/',
            {'name': 'Casual Reader', 'email': 'casual@reader.test'},
            format='json',
        )
        self.assertEqual(blog_auth.status_code, status.HTTP_200_OK)
        user_dto = blog_auth.json()['user']
        self.assertTrue(user_dto['has_blog_access'])
        self.assertFalse(user_dto['has_lms_access'])

        # Blog-only user is strictly rejected on LMS student portal endpoints
        lms_prog = self.client.get('/api/v1/lms/my-progress/')
        self.assertEqual(lms_prog.status_code, status.HTTP_403_FORBIDDEN)
        lms_cart = self.client.get('/api/v1/lms/cart/')
        self.assertEqual(lms_cart.status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_crm_logout_permissions_and_accesscode_creation(self):
        admin_client = APIClient()
        login_resp = admin_client.post(
            f'{self.admin_prefix}auth/login/',
            {'identifier': self.superuser.email, 'password': 'StrongPassword123!'},
            format='json',
        )
        self.assertEqual(login_resp.status_code, status.HTTP_200_OK)

        # User permissions M2M autocomplete resolves cleanly
        perms_resp = admin_client.get(f'{self.admin_prefix}fk-options/auth/permission/?q=add')
        self.assertEqual(perms_resp.status_code, status.HTTP_200_OK)
        self.assertGreater(len(perms_resp.json()['results']), 0)

        # Generic Add AccessCode rejects empty raw_code_input cleanly and hashes valid raw_code_input
        bad_code = admin_client.post(
            f'{self.admin_prefix}models/lms/accesscode/',
            {'applies_to_all_paid': True, 'is_active': True, 'max_uses': 1},
            format='json',
        )
        self.assertEqual(bad_code.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('raw_code_input', bad_code.json().get('errors', {}))

        ok_code = admin_client.post(
            f'{self.admin_prefix}models/lms/accesscode/',
            {'raw_code_input': 'CRM-DIRECT-UNLOCK-2026', 'applies_to_all_paid': True, 'is_active': True, 'max_uses': 2},
            format='json',
        )
        self.assertEqual(ok_code.status_code, status.HTTP_201_CREATED)
        self.assertTrue(ok_code.json().get('code_hint'))

        # Admin CRM logout clears JWT cookies
        logout_resp = admin_client.post(f'{self.admin_prefix}auth/logout/')
        self.assertEqual(logout_resp.status_code, status.HTTP_200_OK)
        verify_after = admin_client.get(f'{self.admin_prefix}auth/verify/')
        self.assertEqual(verify_after.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_project_live_demo_and_github_repo_links_in_crm_and_bootstrap(self):
        from .models import Technology

        tech = Technology.objects.create(name='Next.js')
        admin_client = APIClient()
        admin_client.force_authenticate(user=self.superuser)

        create_proj = admin_client.post(
            f'{self.admin_prefix}models/core/project/',
            {
                'title': 'Solar Spectrum Analyzer',
                'description': 'Interactive Python spectroscopy viewer.',
                'live_link': 'demo.sandwipdas.com/solar',
                'repo_link': 'https://github.com/sandwip-das/solar-analyzer',
                'technologies': [tech.pk],
                'is_featured': True,
            },
            format='json',
        )
        self.assertEqual(create_proj.status_code, status.HTTP_201_CREATED)
        proj_data = create_proj.json()
        self.assertEqual(proj_data['live_link'], 'https://demo.sandwipdas.com/solar')
        self.assertEqual(proj_data['repo_link'], 'https://github.com/sandwip-das/solar-analyzer')
        self.assertEqual(len(proj_data['technologies']), 1)

        bootstrap = self.client.get('/api/v1/core/bootstrap/').json()
        match = next(p for p in bootstrap['projects'] if p['id'] == proj_data['id'])
        self.assertEqual(match['live_link'], 'https://demo.sandwipdas.com/solar')
        self.assertEqual(match['repo_link'], 'https://github.com/sandwip-das/solar-analyzer')

    def test_password_confirmation_enforced_and_cookies_encrypted_with_sqli_protection(self):
        # 1. Password confirmation mismatch rejected across registration, reset, change, and admin set-password
        bad_reg = self.client.post(
            '/api/v1/auth/register/',
            {
                'username': 'mismatch_user',
                'email': 'mismatch@example.com',
                'password': 'StrongPassword123!',
                'confirm_password': 'DifferentPassword123!',
            },
            format='json',
        )
        self.assertEqual(bad_reg.status_code, status.HTTP_400_BAD_REQUEST)

        self.client.force_authenticate(user=self.regular_user)
        bad_change_mismatch = self.client.post(
            '/api/v1/auth/change-password/',
            {
                'old_password': 'StrongPassword123!',
                'new_password': 'BrandNewPassword789!',
                'confirm_password': 'MismatchPassword789!',
            },
            format='json',
        )
        self.assertEqual(bad_change_mismatch.status_code, status.HTTP_400_BAD_REQUEST)

        bad_change_reuse = self.client.post(
            '/api/v1/auth/change-password/',
            {
                'old_password': 'StrongPassword123!',
                'new_password': 'StrongPassword123!',
                'confirm_password': 'StrongPassword123!',
            },
            format='json',
        )
        self.assertEqual(bad_change_reuse.status_code, status.HTTP_400_BAD_REQUEST)

        admin_client = APIClient()
        admin_client.force_authenticate(user=self.superuser)
        bad_admin_pw = admin_client.post(
            f'{self.admin_prefix}users/{self.regular_user.pk}/set-password/',
            {'new_password': 'AdminResetPass123!', 'confirm_password': 'WrongConfirm123!'},
            format='json',
        )
        self.assertEqual(bad_admin_pw.status_code, status.HTTP_400_BAD_REQUEST)

        # 2. Cookies issued on login are authenticated-encrypted (pv2e1.*) rather than readable JWT base64
        self.client.force_authenticate(user=None)
        login_resp = self.client.post(
            '/api/v1/auth/login/',
            {'identifier': self.regular_user.email, 'password': 'StrongPassword123!', 'portal': 'lms'},
            format='json',
        )
        self.assertEqual(login_resp.status_code, status.HTTP_200_OK)
        access_cookie = login_resp.cookies['pv2_access'].value
        refresh_cookie = login_resp.cookies['pv2_refresh'].value
        self.assertTrue(access_cookie.startswith('pv2e1.'))
        self.assertTrue(refresh_cookie.startswith('pv2e1.'))
        self.assertFalse(access_cookie.startswith('eyJ'))

        # Tampering with encrypted cookie fails closed
        tampered = access_cookie[:-2] + ('A' if access_cookie[-1] != 'A' else 'B')
        self.client.cookies['pv2_access'] = tampered
        self.assertEqual(self.client.get('/api/v1/auth/me/').status_code, status.HTTP_401_UNAUTHORIZED)

        # 3. 5-strike OTP brute-force lockout invalidates OTP on password reset
        mail.outbox.clear()
        self.client.cookies.clear()
        self.client.post('/api/v1/auth/password-reset/request/', {'email': self.regular_user.email}, format='json')
        real_otp = re.search(r'(\d{6})', mail.outbox[0].body).group(1)
        for attempt in range(5):
            wrong = self.client.post(
                '/api/v1/auth/password-reset/confirm/',
                {
                    'email': self.regular_user.email,
                    'otp': '999999' if real_otp != '999999' else '111111',
                    'new_password': 'BruteForcePass123!',
                    'confirm_password': 'BruteForcePass123!',
                },
                format='json',
            )
            if attempt < 4:
                self.assertEqual(wrong.status_code, status.HTTP_400_BAD_REQUEST)
            else:
                self.assertEqual(wrong.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        # Even the previously valid OTP is now invalidated
        post_lockout = self.client.post(
            '/api/v1/auth/password-reset/confirm/',
            {
                'email': self.regular_user.email,
                'otp': real_otp,
                'new_password': 'BruteForcePass123!',
                'confirm_password': 'BruteForcePass123!',
            },
            format='json',
        )
        self.assertEqual(post_lockout.status_code, status.HTTP_400_BAD_REQUEST)

        # 4. InputHardeningMiddleware blocks SQLi query probes, path traversal, and NUL bytes
        sqli_resp = self.client.get('/api/v1/blog/posts/?q=test UNION SELECT password FROM core_user')
        self.assertEqual(sqli_resp.status_code, status.HTTP_400_BAD_REQUEST)
        nul_resp = self.client.post(
            '/api/v1/core/contact/',
            data='{"sender_name": "Evil\\u0000User"}',
            content_type='application/json',
        )
        self.assertEqual(nul_resp.status_code, status.HTTP_400_BAD_REQUEST)
