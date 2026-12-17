"""
Authentication endpoints using HttpOnly cross-subdomain JWT cookies,
Gmail OTP verification, OTP password reset, OAuth token exchange, and IDOR-safe profile management.
"""

import hmac
import secrets
from datetime import timedelta

import requests as http_requests
from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.password_validation import validate_password
from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.middleware.csrf import get_token
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from apps.common.authentication import (
    _enforce_csrf,
    clear_jwt_cookies,
    compute_password_version,
    revoke_user_refresh_tokens,
    set_jwt_cookies,
)
from apps.common.email_utils import dispatch_email
from apps.common.permissions import IsFullAccountUser, is_blog_only_token
from apps.common.sanitizers import sanitize_plain_text
from apps.common.throttles import AuthRateThrottle, OTPRateThrottle
from apps.common.validators import validate_image_file

from .models import PendingRegistration, UserProfile
from .serializers import (
    BlogReaderAuthSerializer,
    ChangePasswordSerializer,
    LoginSerializer,
    OAuthExchangeSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    PublicUserSerializer,
    RegisterSerializer,
    ResendOTPSerializer,
    UserProfileSerializer,
    VerifyOTPSerializer,
)

User = get_user_model()
OTP_TTL_MINUTES = 5


def _generate_six_digit_otp() -> str:
    return f'{secrets.randbelow(1_000_000):06d}'


class CSRFCookieView(APIView):
    """Issues a fresh CSRF cookie for Next.js frontend form and cookie mutations."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        token = get_token(request)
        return Response({'csrfToken': token}, status=status.HTTP_200_OK)


class BlogReaderAuthView(APIView):
    """
    Lightweight Name + Email authentication exclusively for My Blog.
    Grants `has_blog_access=True` without granting LMS portal access.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [AuthRateThrottle]

    def post(self, request):
        serializer = BlogReaderAuthSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        name = serializer.validated_data['name']
        email = serializer.validated_data['email']

        from django.utils.text import slugify

        user = User.objects.filter(email__iexact=email).first()
        if user:
            if not user.is_active:
                return Response({'detail': 'Account is disabled.'}, status=status.HTTP_403_FORBIDDEN)
            # Only update display name for pure passwordless blog reader accounts;
            # never mutate protected/LMS accounts on passwordless blog sign-in.
            is_pure_blog_reader = (
                not user.is_superuser
                and not user.is_staff
                and not user.has_lms_access
                and not user.has_usable_password()
            )
            if is_pure_blog_reader:
                updated_fields = []
                if name and name != user.first_name:
                    user.first_name = name[:150]
                    updated_fields.append('first_name')
                if not user.has_blog_access:
                    user.has_blog_access = True
                    updated_fields.append('has_blog_access')
                if updated_fields:
                    user.save(update_fields=updated_fields)
        else:
            base_username = slugify(name).replace('-', '_')[:30] or email.split('@')[0][:30]
            username = base_username
            counter = 1
            while User.objects.filter(username__iexact=username).exists():
                username = f'{base_username}_{counter}'
                counter += 1
            parts = name.strip().split(None, 1)
            user = User(
                username=username,
                email=email,
                first_name=parts[0][:150] if parts else name[:150],
                last_name=parts[1][:150] if len(parts) > 1 else '',
                has_blog_access=True,
                has_lms_access=False,
                is_active=True,
                is_staff=False,
                is_superuser=False,
            )
            user.set_unusable_password()
            user.save()

        user.last_login = timezone.now()
        user.save(update_fields=['last_login'])
        if (
            not user.is_superuser
            and not user.is_staff
            and not user.has_lms_access
            and not user.has_usable_password()
        ):
            UserProfile.objects.get_or_create(user=user)

        response = Response(
            {
                'detail': 'Signed in to My Blog.',
                'user': PublicUserSerializer(user, context={'request': request, 'blog_only': True}).data,
            },
            status=status.HTTP_200_OK,
        )
        set_jwt_cookies(response, user, portal_scope='blog_only')
        get_token(request)
        return response


class RegisterView(APIView):
    """Step 1 of signup: stages user data and emails a 5-minute 6-digit OTP."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [AuthRateThrottle]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        otp_code = _generate_six_digit_otp()
        PendingRegistration.objects.filter(email=data['email']).delete()

        pending = PendingRegistration.objects.create(
            username=data['username'],
            email=data['email'],
            password_hash=make_password(data['password']),
            full_name=data.get('full_name', ''),
            otp_code_hash=make_password(otp_code),
            portal=data.get('portal', 'lms'),
            expires_at=timezone.now() + timedelta(minutes=OTP_TTL_MINUTES),
        )

        dispatch_email(
            subject='Verify your Portfolio V2 account',
            body=(
                f'Hello {pending.full_name or pending.username},\n\n'
                f'Your 6-digit verification code is: {otp_code}\n'
                f'This code expires in {OTP_TTL_MINUTES} minutes.'
            ),
            to_email=pending.email,
        )

        return Response(
            {
                'detail': 'Verification code sent to your email.',
                'verification_token': str(pending.verification_token),
                'email': pending.email,
                'expires_in_seconds': OTP_TTL_MINUTES * 60,
            },
            status=status.HTTP_201_CREATED,
        )


class VerifyOTPView(APIView):
    """Verifies signup OTP, creates active user + profile, and sets HttpOnly JWT cookies."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [OTPRateThrottle]

    def post(self, request):
        serializer = VerifyOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        token = serializer.validated_data['verification_token']
        otp = serializer.validated_data['otp']

        pending = PendingRegistration.objects.filter(verification_token=token).first()
        if not pending:
            return Response({'detail': 'Invalid or already consumed verification session.'}, status=status.HTTP_400_BAD_REQUEST)

        if timezone.now() > pending.expires_at:
            pending.delete()
            return Response({'detail': 'Verification code has expired. Please register again.'}, status=status.HTTP_400_BAD_REQUEST)

        if not check_password(otp, pending.otp_code_hash):
            fail_key = f'otp_fail_reg:{token}'
            failures = cache.get(fail_key, 0) + 1
            if failures >= 5:
                pending.delete()
                cache.delete(fail_key)
                return Response({'detail': 'Too many invalid OTP attempts. Please register again.'}, status=status.HTTP_400_BAD_REQUEST)
            cache.set(fail_key, failures, timeout=OTP_TTL_MINUTES * 60)
            return Response({'detail': 'Invalid verification code.'}, status=status.HTTP_400_BAD_REQUEST)

        cache.delete(f'otp_fail_reg:{token}')

        existing = User.objects.filter(email__iexact=pending.email).first()
        if existing and (existing.has_lms_access or existing.has_usable_password()):
            pending.delete()
            return Response({'detail': 'Email is already registered.'}, status=status.HTTP_409_CONFLICT)

        parts = (pending.full_name or '').strip().split(None, 1)
        first_name = parts[0] if parts else ''
        last_name = parts[1] if len(parts) > 1 else ''
        is_lms_portal = pending.portal != 'blog'

        with transaction.atomic():
            if existing:
                # Upgrade passwordless blog-only reader to full LMS account
                user = existing
                if not User.objects.filter(username__iexact=pending.username).exclude(pk=user.pk).exists():
                    user.username = pending.username
                user.password = pending.password_hash
                if first_name:
                    user.first_name = first_name
                if last_name:
                    user.last_name = last_name
                if is_lms_portal:
                    user.has_lms_access = True
                else:
                    user.has_blog_access = True
                user.save()
            else:
                user = User(
                    username=pending.username,
                    email=pending.email,
                    password=pending.password_hash,
                    first_name=first_name,
                    last_name=last_name,
                    has_lms_access=is_lms_portal,
                    has_blog_access=not is_lms_portal,
                    is_active=True,
                    is_staff=False,
                    is_superuser=False,
                )
                user.save()
            pending.delete()

        response = Response(
            {
                'detail': 'Email verified and account activated.',
                'user': PublicUserSerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )
        set_jwt_cookies(response, user)
        get_token(request)
        return response


class ResendOTPView(APIView):
    """Rotates and resends a fresh 6-digit signup OTP."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [OTPRateThrottle]

    def post(self, request):
        serializer = ResendOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        pending = PendingRegistration.objects.filter(
            verification_token=serializer.validated_data['verification_token']
        ).first()
        if not pending:
            return Response({'detail': 'Pending registration not found.'}, status=status.HTTP_404_NOT_FOUND)

        otp_code = _generate_six_digit_otp()
        pending.otp_code_hash = make_password(otp_code)
        pending.expires_at = timezone.now() + timedelta(minutes=OTP_TTL_MINUTES)
        pending.save(update_fields=['otp_code_hash', 'expires_at'])

        dispatch_email(
            subject='Your new Portfolio V2 verification code',
            body=(
                f'Your new 6-digit verification code is: {otp_code}\n'
                f'This code expires in {OTP_TTL_MINUTES} minutes.'
            ),
            to_email=pending.email,
        )
        return Response({'detail': 'A new verification code has been sent.'}, status=status.HTTP_200_OK)


class LoginView(APIView):
    """Authenticates regular users/learners and sets HttpOnly JWT cookies."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [AuthRateThrottle]

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data['user']
        user.last_login = timezone.now()
        user.save(update_fields=['last_login'])

        response = Response(
            {
                'detail': 'Signed in successfully.',
                'user': PublicUserSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )
        set_jwt_cookies(response, user)
        get_token(request)
        return response


class RefreshTokenView(APIView):
    """Rotates refresh token stored in HttpOnly cookie and blacklists the consumed token."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [AuthRateThrottle]

    def post(self, request):
        cookie_name = settings.SIMPLE_JWT.get('AUTH_COOKIE_REFRESH', 'pv2_refresh')
        cookie_refresh = request.COOKIES.get(cookie_name)
        if cookie_refresh:
            _enforce_csrf(request)
        raw_refresh = cookie_refresh or request.data.get('refresh')
        if not raw_refresh:
            return Response({'detail': 'Refresh token missing.'}, status=status.HTTP_401_UNAUTHORIZED)

        try:
            old_refresh = RefreshToken(raw_refresh)
            user_id = old_refresh.get('user_id')
            portal_scope = old_refresh.get('portal_scope')
            user = User.objects.filter(pk=user_id, is_active=True).first()
            if not user:
                return Response({'detail': 'User no longer active.'}, status=status.HTTP_401_UNAUTHORIZED)
            token_pwd_v = old_refresh.get('pwd_v')
            if token_pwd_v is not None and not hmac.compare_digest(str(token_pwd_v), compute_password_version(user)):
                return Response({'detail': 'Session expired due to password change.'}, status=status.HTTP_401_UNAUTHORIZED)
            old_refresh.blacklist()
        except TokenError:
            response = Response({'detail': 'Invalid or expired refresh token.'}, status=status.HTTP_401_UNAUTHORIZED)
            clear_jwt_cookies(response)
            return response

        response = Response({'detail': 'Session refreshed.'}, status=status.HTTP_200_OK)
        set_jwt_cookies(response, user, portal_scope=portal_scope if isinstance(portal_scope, str) else None)
        return response


class LogoutView(APIView):
    """Blacklists refresh token and clears HttpOnly JWT cookies."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        cookie_name = settings.SIMPLE_JWT.get('AUTH_COOKIE_REFRESH', 'pv2_refresh')
        cookie_refresh = request.COOKIES.get(cookie_name)
        if cookie_refresh:
            _enforce_csrf(request)
        raw_refresh = cookie_refresh or request.data.get('refresh')
        if raw_refresh:
            try:
                token = RefreshToken(raw_refresh)
                token.blacklist()
            except TokenError:
                pass

        response = Response({'detail': 'Signed out cleanly.'}, status=status.HTTP_200_OK)
        clear_jwt_cookies(response)
        return response


class PasswordResetRequestView(APIView):
    """Dispatches a 5-minute 6-digit OTP for password recovery without revealing email existence."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [OTPRateThrottle]

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email'].strip().lower()

        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user:
            otp_code = _generate_six_digit_otp()
            cache.set(f'pwd_reset_otp:{email}', make_password(otp_code), timeout=OTP_TTL_MINUTES * 60)
            dispatch_email(
                subject='Portfolio V2 Password Reset Code',
                body=(
                    f'Hello {user.first_name or user.username},\n\n'
                    f'Your 6-digit password reset code is: {otp_code}\n'
                    f'This code expires in {OTP_TTL_MINUTES} minutes.'
                ),
                to_email=user.email,
            )

        return Response(
            {'detail': 'If an active account matches that email, a reset code has been sent.'},
            status=status.HTTP_200_OK,
        )


class PasswordResetConfirmView(APIView):
    """Validates OTP and sets the user's new password."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [OTPRateThrottle]

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email'].strip().lower()
        otp = serializer.validated_data['otp']
        new_password = serializer.validated_data['new_password']

        cached_hash = cache.get(f'pwd_reset_otp:{email}')
        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if not cached_hash or not user or not check_password(otp, cached_hash):
            fail_key = f'otp_fail_rst:{email}'
            failures = cache.get(fail_key, 0) + 1
            if failures >= 5:
                cache.delete(f'pwd_reset_otp:{email}')
                cache.delete(fail_key)
                return Response({'detail': 'Too many failed OTP attempts. Please request a new code.'}, status=status.HTTP_400_BAD_REQUEST)
            cache.set(fail_key, failures, timeout=OTP_TTL_MINUTES * 60)
            return Response({'detail': 'Invalid or expired reset code.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            validate_password(new_password, user=user)
        except DjangoValidationError as exc:
            return Response({'new_password': exc.messages}, status=status.HTTP_400_BAD_REQUEST)

        user.set_password(new_password)
        user.save(update_fields=['password'])
        revoke_user_refresh_tokens(user)
        cache.delete(f'pwd_reset_otp:{email}')
        cache.delete(f'otp_fail_rst:{email}')
        response = Response({'detail': 'Password reset successful. Please sign in with your new password.'}, status=status.HTTP_200_OK)
        clear_jwt_cookies(response)
        return response


class OAuthExchangeView(APIView):
    """
    Verifies a Google ID token or Facebook access token server-side and issues
    matching HttpOnly JWT cookies without creating privileged roles.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [AuthRateThrottle]

    def post(self, request):
        serializer = OAuthExchangeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        provider = serializer.validated_data['provider']
        token = serializer.validated_data['token']

        email = None
        first_name = ''
        last_name = ''

        if provider == 'google':
            client_id = settings.GOOGLE_OAUTH_CLIENT_ID
            if not client_id:
                return Response({'detail': 'Google OAuth is not configured on this server.'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
            resp = http_requests.get(
                'https://oauth2.googleapis.com/tokeninfo',
                params={'id_token': token},
                timeout=5,
            )
            if resp.status_code != 200:
                return Response({'detail': 'Invalid Google token.'}, status=status.HTTP_401_UNAUTHORIZED)
            payload = resp.json()
            if payload.get('aud') != client_id or payload.get('email_verified') not in (True, 'true'):
                return Response({'detail': 'Google token audience or verification mismatch.'}, status=status.HTTP_401_UNAUTHORIZED)
            email = payload.get('email')
            first_name = payload.get('given_name', '')
            last_name = payload.get('family_name', '')

        elif provider == 'facebook':
            app_id = settings.FACEBOOK_APP_ID
            app_secret = settings.FACEBOOK_APP_SECRET
            if not app_id or not app_secret:
                return Response({'detail': 'Facebook OAuth is not configured on this server.'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
            debug_resp = http_requests.get(
                'https://graph.facebook.com/debug_token',
                params={'input_token': token, 'access_token': f'{app_id}|{app_secret}'},
                timeout=5,
            )
            if debug_resp.status_code != 200 or not debug_resp.json().get('data', {}).get('is_valid'):
                return Response({'detail': 'Invalid Facebook token.'}, status=status.HTTP_401_UNAUTHORIZED)
            me_resp = http_requests.get(
                'https://graph.facebook.com/me',
                params={'fields': 'id,email,first_name,last_name', 'access_token': token},
                timeout=5,
            )
            if me_resp.status_code != 200:
                return Response({'detail': 'Unable to fetch Facebook profile.'}, status=status.HTTP_401_UNAUTHORIZED)
            payload = me_resp.json()
            email = payload.get('email')
            first_name = payload.get('first_name', '')
            last_name = payload.get('last_name', '')

        if not email:
            return Response({'detail': 'Email address was not returned by provider.'}, status=status.HTTP_400_BAD_REQUEST)

        normalized_email = email.strip().lower()
        user = User.objects.filter(email__iexact=normalized_email).first()
        if not user:
            base_username = normalized_email.split('@')[0][:30]
            username = base_username
            counter = 1
            while User.objects.filter(username__iexact=username).exists():
                username = f'{base_username}_{counter}'
                counter += 1
            user = User.objects.create_user(
                username=username,
                email=normalized_email,
                password=None,
                first_name=first_name[:150],
                last_name=last_name[:150],
                is_active=True,
                is_staff=False,
                is_superuser=False,
            )
            user.set_unusable_password()
            user.save(update_fields=['password'])

        if not user.is_active:
            return Response({'detail': 'Account is disabled.'}, status=status.HTTP_403_FORBIDDEN)

        response = Response({'user': PublicUserSerializer(user).data}, status=status.HTTP_200_OK)
        set_jwt_cookies(response, user)
        return response


class OAuthConfigView(APIView):
    """Public OAuth capability check exposing only non-secret client IDs."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        google_client_id = (getattr(settings, 'GOOGLE_OAUTH_CLIENT_ID', '') or '').strip()
        facebook_app_id = (getattr(settings, 'FACEBOOK_APP_ID', '') or '').strip()
        facebook_secret_present = bool((getattr(settings, 'FACEBOOK_APP_SECRET', '') or '').strip())
        facebook_enabled = bool(facebook_app_id and facebook_secret_present)
        return Response(
            {
                'google_enabled': bool(google_client_id),
                'google_client_id': google_client_id,
                'facebook_enabled': facebook_enabled,
                'facebook_app_id': facebook_app_id if facebook_enabled else '',
            },
            status=status.HTTP_200_OK,
        )


class CurrentUserProfileView(APIView):
    """IDOR-safe endpoint for reading and updating the authenticated user's own profile."""

    permission_classes = [IsAuthenticated]

    def get_permissions(self):
        if self.request.method != 'GET':
            return [IsFullAccountUser()]
        return [IsAuthenticated()]

    def get(self, request):
        blog_only = is_blog_only_token(request)
        is_protected = (
            request.user.is_superuser
            or request.user.is_staff
            or getattr(request.user, 'has_lms_access', False)
            or request.user.has_usable_password()
        )
        if not blog_only or not is_protected:
            UserProfile.objects.get_or_create(user=request.user)
        return Response(
            PublicUserSerializer(request.user, context={'request': request, 'blog_only': blog_only}).data,
            status=status.HTTP_200_OK,
        )

    def patch(self, request):
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        user_updated = False
        if 'first_name' in request.data:
            request.user.first_name = sanitize_plain_text(str(request.data['first_name']))[:150]
            user_updated = True
        if 'last_name' in request.data:
            request.user.last_name = sanitize_plain_text(str(request.data['last_name']))[:150]
            user_updated = True
        if user_updated:
            request.user.save(update_fields=['first_name', 'last_name'])

        profile_payload = request.data.get('profile', request.data)
        if isinstance(profile_payload, str):
            import json

            profile_payload = json.loads(profile_payload or '{}')
        if hasattr(profile_payload, 'dict'):
            profile_payload = profile_payload.dict()
        else:
            profile_payload = dict(profile_payload)

        if 'profile_picture' in request.FILES:
            uploaded = request.FILES['profile_picture']
            try:
                validate_image_file(uploaded)
            except DjangoValidationError as exc:
                return Response({'profile_picture': exc.messages}, status=status.HTTP_400_BAD_REQUEST)
            profile_payload['profile_picture'] = uploaded

        profile_serializer = UserProfileSerializer(profile, data=profile_payload, partial=True)
        profile_serializer.is_valid(raise_exception=True)
        profile_serializer.save()

        request.user.refresh_from_db()
        return Response(PublicUserSerializer(request.user).data, status=status.HTTP_200_OK)


class ChangePasswordView(APIView):
    """Allows an authenticated user to change their own password with full confirmation and token rotation."""

    permission_classes = [IsFullAccountUser]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        revoke_user_refresh_tokens(request.user)
        request.user.set_password(serializer.validated_data['new_password'])
        request.user.save(update_fields=['password'])

        response = Response({'detail': 'Password updated successfully.'}, status=status.HTTP_200_OK)
        set_jwt_cookies(response, request.user)
        get_token(request)
        return response
