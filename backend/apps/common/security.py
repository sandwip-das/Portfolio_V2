"""
Application-wide input security middleware guarding against NUL byte truncation,
path traversal, SQL injection probes in query parameters, and missing security headers.
"""

import re
from urllib.parse import unquote

from django.http import JsonResponse

_SQLI_QUERY_RE = re.compile(
    r"(?is)("
    r"\bunion\s+(?:all\s+)?select\b|"
    r"\bwaitfor\s+delay\b|"
    r"\b(?:pg_sleep|sleep|benchmark)\s*\(|"
    r"\bxp_cmdshell\b|"
    r"\binto\s+(?:outfile|dumpfile)\b|"
    r"\binformation_schema\b|"
    r"(?:--|#|/\*)\s*(?:drop|alter|truncate|delete)\s+table\b"
    r")"
)
_XSS_QUERY_RE = re.compile(r"(?is)(<\s*script\b|javascript\s*:|on(?:error|load|click)\s*=)")
_PATH_TRAVERSAL_RE = re.compile(r"(?:^|[\\/])\.\.(?:[\\/]|$)")
_DISALLOWED_CONTROL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")


class InputHardeningMiddleware:
    """Reject dangerous payloads in query strings/paths and enforce strict response headers."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        raw_path = unquote(request.path_info or '')
        if '\x00' in raw_path or _PATH_TRAVERSAL_RE.search(raw_path):
            return JsonResponse({'detail': 'Invalid request path.'}, status=400)

        for key, val in request.GET.items():
            combined = f'{key}={val}'
            if (
                _DISALLOWED_CONTROL_RE.search(combined)
                or _SQLI_QUERY_RE.search(combined)
                or _XSS_QUERY_RE.search(combined)
            ):
                return JsonResponse({'detail': 'Suspicious query parameter rejected by security policy.'}, status=400)

        # Block binary NUL-byte truncation attempts inside incoming request bodies
        if request.method in ('POST', 'PUT', 'PATCH'):
            content_type = (request.META.get('CONTENT_TYPE') or '').lower()
            if 'application/json' in content_type or 'application/x-www-form-urlencoded' in content_type:
                try:
                    raw_body = request.body
                except Exception:
                    raw_body = b''
                if b'\x00' in raw_body or b'\\u0000' in raw_body:
                    return JsonResponse({'detail': 'Null bytes are not permitted in request input.'}, status=400)

        response = self.get_response(request)
        response.setdefault('X-Content-Type-Options', 'nosniff')
        response.setdefault('Referrer-Policy', 'strict-origin-when-cross-origin')
        response.setdefault('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')

        path = request.path_info or ''
        if path.startswith('/api/v1/auth/') or path.startswith('/api/v1/secret-'):
            response['Cache-Control'] = 'no-store, no-cache, must-revalidate, private'
            response['Pragma'] = 'no-cache'

        return response
