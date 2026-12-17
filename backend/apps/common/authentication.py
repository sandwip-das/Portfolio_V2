"""
Authentication backends and HttpOnly Cookie JWT authentication with CSRF protection
and cryptographic credential-version binding.
"""

import hashlib
import hmac

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.backends import ModelBackend
from django.db.models import Q
from rest_framework import exceptions
from rest_framework.authentication import CSRFCheck
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken


def compute_password_version(user) -> str:
    """Return a non-reversible HMAC stamp tied to the user's current password hash."""
    secret = settings.SECRET_KEY.encode('utf-8')
    pw_hash = (getattr(user, 'password', '') or '').encode('utf-8')
    return hmac.new(secret, pw_hash, hashlib.sha256).hexdigest()[:16]


def revoke_user_refresh_tokens(user) -> None:
    """Blacklist all active refresh tokens issued for a user after credential changes."""
    for token_obj in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=token_obj)


def _enforce_csrf(request) -> None:
    """Enforce Django CSRF checks when authenticating via HttpOnly cookies."""
    check = CSRFCheck(lambda req: None)
    check.process_request(request)
    reason = check.process_view(request, None, (), {})
    if reason:
        raise exceptions.PermissionDenied(f'CSRF Failed: {reason}')


class EmailOrUsernameBackend(ModelBackend):
    """
    Authenticates a user by email (case-insensitive) or username so both
    email-first learners and the owner superuser can sign in cleanly.
    """

    def authenticate(self, request, username=None, password=None, **kwargs):
        UserModel = get_user_model()
        login_identifier = (username or kwargs.get(UserModel.USERNAME_FIELD) or '').strip()
        if not login_identifier or not password:
            return None

        user = (
            UserModel.objects.filter(
                Q(email__iexact=login_identifier) | Q(username__iexact=login_identifier)
            )
            .order_by('id')
            .first()
        )
        if user and user.check_password(password) and self.user_can_authenticate(user):
            return user
        return None


class CookieJWTAuthentication(JWTAuthentication):
    """
    Authenticates requests using an HttpOnly JWT cookie (`pv2_access`) first,
    or falls back to the `Authorization: Bearer` header. Enforces CSRF on
    unsafe HTTP methods whenever cookie authentication is used.
    """

    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        token_pwd_v = validated_token.get('pwd_v')
        if token_pwd_v is not None and not hmac.compare_digest(str(token_pwd_v), compute_password_version(user)):
            raise exceptions.AuthenticationFailed('Session invalidated due to password change.')
        return user

    def authenticate(self, request):
        header = self.get_header(request)
        if header is not None:
            raw_token = self.get_raw_token(header)
            if raw_token is None:
                return None
            validated_token = self.get_validated_token(raw_token)
            return self.get_user(validated_token), validated_token

        cookie_name = settings.SIMPLE_JWT.get('AUTH_COOKIE', 'pv2_access')
        raw_token = request.COOKIES.get(cookie_name)
        if not raw_token:
            return None

        try:
            validated_token = self.get_validated_token(raw_token)
            user = self.get_user(validated_token)
        except (TokenError, InvalidToken, exceptions.AuthenticationFailed):
            # Ignore stale/expired HttpOnly cookie so public & login routes do not get locked in 401
            return None

        if request.method not in ('GET', 'HEAD', 'OPTIONS', 'TRACE'):
            _enforce_csrf(request)
        return user, validated_token


def _cookie_kwargs() -> dict:
    return {
        'httponly': True,
        'secure': not settings.DEBUG,
        'samesite': 'Lax',
        'domain': settings.COOKIE_DOMAIN,
        'path': '/',
    }


def set_jwt_cookies(response, user, portal_scope: str | None = None) -> dict[str, str]:
    """Generate a refresh/access pair bound to current credentials and attach HttpOnly cookies."""
    refresh = RefreshToken.for_user(user)
    pwd_v = compute_password_version(user)
    refresh['pwd_v'] = pwd_v
    if portal_scope:
        refresh['portal_scope'] = portal_scope
    access = refresh.access_token
    access['pwd_v'] = pwd_v
    if portal_scope:
        access['portal_scope'] = portal_scope
    access_token = str(access)
    refresh_token = str(refresh)

    common = _cookie_kwargs()
    access_max_age = int(settings.SIMPLE_JWT['ACCESS_TOKEN_LIFETIME'].total_seconds())
    refresh_max_age = int(settings.SIMPLE_JWT['REFRESH_TOKEN_LIFETIME'].total_seconds())

    response.set_cookie(
        key=settings.SIMPLE_JWT.get('AUTH_COOKIE', 'pv2_access'),
        value=access_token,
        max_age=access_max_age,
        **common,
    )
    response.set_cookie(
        key=settings.SIMPLE_JWT.get('AUTH_COOKIE_REFRESH', 'pv2_refresh'),
        value=refresh_token,
        max_age=refresh_max_age,
        **common,
    )
    return {'access': access_token, 'refresh': refresh_token}


def clear_jwt_cookies(response) -> None:
    """Expire both HttpOnly JWT cookies across the configured domain."""
    cookie_domain = settings.COOKIE_DOMAIN
    response.delete_cookie(
        settings.SIMPLE_JWT.get('AUTH_COOKIE', 'pv2_access'),
        path='/',
        domain=cookie_domain,
    )
    response.delete_cookie(
        settings.SIMPLE_JWT.get('AUTH_COOKIE_REFRESH', 'pv2_refresh'),
        path='/',
        domain=cookie_domain,
    )
