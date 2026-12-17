"""
Global request/response security middleware:
- Rejects null-byte (`\\x00`) injection attempts in paths, query params, and JSON/form payloads.
- Enforces `no-store` cache controls on authentication and secret administrative endpoints.
"""

import json

from django.conf import settings
from django.http import JsonResponse


def _contains_null_byte(value) -> bool:
    if isinstance(value, str):
        return '\x00' in value
    if isinstance(value, dict):
        return any(_contains_null_byte(k) or _contains_null_byte(v) for k, v in value.items())
    if isinstance(value, list):
        return any(_contains_null_byte(item) for item in value)
    return False


class InputSecurityMiddleware:
    """Blocks null-byte payloads early and disables caching on sensitive auth/admin routes."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        raw_qs = request.META.get('QUERY_STRING', '')
        if '\x00' in request.path_info or '\x00' in raw_qs or '%00' in raw_qs.lower():
            return JsonResponse({'detail': 'Invalid character detected in request.'}, status=400)

        for key, vals in request.GET.lists():
            if '\x00' in key or any('\x00' in v for v in vals):
                return JsonResponse({'detail': 'Invalid character detected in query parameter.'}, status=400)

        content_type = (request.META.get('CONTENT_TYPE') or '').lower()
        if request.method in ('POST', 'PUT', 'PATCH') and content_type.startswith('application/json'):
            raw_body = request.body
            if raw_body and (b'\x00' in raw_body or b'\\u0000' in raw_body.lower()):
                return JsonResponse({'detail': 'Invalid null byte detected in payload.'}, status=400)
            if raw_body:
                try:
                    parsed = json.loads(raw_body.decode('utf-8'))
                    if _contains_null_byte(parsed):
                        return JsonResponse({'detail': 'Invalid null byte detected in JSON payload.'}, status=400)
                except (UnicodeDecodeError, json.JSONDecodeError):
                    pass

        response = self.get_response(request)

        admin_prefix = '/' + settings.CUSTOM_ADMIN_API_PREFIX.lstrip('/')
        if request.path_info.startswith('/api/v1/auth/') or request.path_info.startswith(admin_prefix):
            response['Cache-Control'] = 'no-store, no-cache, must-revalidate, private'
            response['Pragma'] = 'no-cache'
            response['Expires'] = '0'

        return response
