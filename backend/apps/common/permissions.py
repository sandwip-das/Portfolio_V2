"""
Strict authorization permissions preventing privilege escalation and IDOR.
"""

from collections.abc import Mapping

from rest_framework.permissions import SAFE_METHODS, BasePermission


def is_blog_only_token(request) -> bool:
    """Return True when authenticated via a passwordless blog-reader session."""
    auth = getattr(request, 'auth', None)
    if auth is None:
        return False
    getter = getattr(auth, 'get', None)
    if callable(getter):
        return getter('portal_scope') == 'blog_only'
    payload = getattr(auth, 'payload', None)
    return isinstance(payload, Mapping) and payload.get('portal_scope') == 'blog_only'


class IsFullAccountUser(BasePermission):
    """Allow access only to credential-authenticated accounts (rejects blog-only sessions)."""

    message = 'Please sign in with your registered account password to access this resource.'

    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and not is_blog_only_token(request)
        )


class IsStrictSuperuser(BasePermission):
    """Allow access exclusively to active authenticated superusers."""

    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and user.is_staff
            and user.is_superuser
            and not is_blog_only_token(request)
        )


class IsOwnerOrSuperuser(BasePermission):
    """Object-level permission scoping user-owned records to their owner or superuser."""

    def has_object_permission(self, request, view, obj):
        user = getattr(request, 'user', None)
        if not user or not user.is_authenticated or is_blog_only_token(request):
            return False
        if user.is_superuser:
            return True
        if obj == user:
            return True
        owner = getattr(obj, 'user', None)
        return owner == user


class IsSuperuserOrReadOnly(BasePermission):
    """Public read access; write access restricted strictly to active superusers."""

    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        return IsStrictSuperuser().has_permission(request, view)


class IsBlogPortalUser(BasePermission):
    """Allows access only to authenticated users registered for the Blog portal (or superusers)."""

    message = 'Please sign in on My Blog using your username and email to interact with articles.'

    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and (user.is_superuser or getattr(user, 'has_blog_access', False) or is_blog_only_token(request))
        )


class IsLMSPortalUser(BasePermission):
    """Allows access only to authenticated learners registered on Learn with Sandwip (or superusers)."""

    message = 'An LMS learner account is required. Please register on Learn with Sandwip with your email.'

    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and not is_blog_only_token(request)
            and (user.is_superuser or getattr(user, 'has_lms_access', False))
        )
