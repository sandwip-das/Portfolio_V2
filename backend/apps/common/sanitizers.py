"""
Server-side HTML and plain-text sanitization helpers to block stored XSS payloads.
"""

import re

import bleach

_UNSAFE_CONTROL_RE = re.compile(r'[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]')

ALLOWED_HTML_TAGS = [
    'a', 'abbr', 'acronym', 'b', 'blockquote', 'br', 'code', 'div', 'em',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'img', 'li', 'ol', 'p',
    'pre', 'span', 'strong', 'sub', 'sup', 'table', 'tbody', 'td', 'th',
    'thead', 'tr', 'u', 'ul',
]

ALLOWED_HTML_ATTRIBUTES = {
    'a': ['href', 'title', 'target', 'rel'],
    'img': ['src', 'alt', 'title', 'width', 'height'],
    'code': ['class'],
    'pre': ['class'],
    'span': ['class'],
    'div': ['class'],
}

ALLOWED_PROTOCOLS = ['http', 'https', 'mailto']


def sanitize_html(value: str | None) -> str:
    """Clean rich HTML content while stripping scripts and event handlers."""
    if not value:
        return ''
    cleaned = _UNSAFE_CONTROL_RE.sub('', value)
    return bleach.clean(
        cleaned,
        tags=ALLOWED_HTML_TAGS,
        attributes=ALLOWED_HTML_ATTRIBUTES,
        protocols=ALLOWED_PROTOCOLS,
        strip=True,
    )


def sanitize_plain_text(value: str | None) -> str:
    """Strip all HTML tags and control/bidi characters from user-submitted plain text."""
    if not value:
        return ''
    cleaned = _UNSAFE_CONTROL_RE.sub('', value)
    return bleach.clean(cleaned, tags=[], attributes={}, strip=True).strip()
