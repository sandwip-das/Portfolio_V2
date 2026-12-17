"""
Server-side HTML, plain-text, and CSV sanitization helpers to block XSS,
null-byte injection, control characters, and spreadsheet formula injection.
"""

import re

import bleach

_CONTROL_CHAR_RE = re.compile(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]')
_CSV_FORMULA_PREFIXES = ('=', '+', '-', '@', '\t', '\r')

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
    """Clean rich HTML content while stripping scripts, event handlers, and control bytes."""
    if not value:
        return ''
    cleaned_ctrl = _CONTROL_CHAR_RE.sub('', str(value))
    return bleach.clean(
        cleaned_ctrl,
        tags=ALLOWED_HTML_TAGS,
        attributes=ALLOWED_HTML_ATTRIBUTES,
        protocols=ALLOWED_PROTOCOLS,
        strip=True,
    )


def sanitize_plain_text(value: str | None) -> str:
    """Strip all HTML tags and unsafe control bytes from user-submitted plain text inputs."""
    if not value:
        return ''
    cleaned_ctrl = _CONTROL_CHAR_RE.sub('', str(value))
    return bleach.clean(cleaned_ctrl, tags=[], attributes={}, strip=True).strip()


def sanitize_csv_cell(value) -> str:
    """Neutralize leading formula characters before writing values to exported CSV files."""
    text = _CONTROL_CHAR_RE.sub('', '' if value is None else str(value))
    if text.startswith(_CSV_FORMULA_PREFIXES):
        return f"'{text}"
    return text
