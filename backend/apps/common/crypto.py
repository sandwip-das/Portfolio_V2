"""
Authenticated symmetric encryption helpers (Encrypt-then-MAC) for HttpOnly auth
cookies and sensitive application tokens using domain-separated HMAC-SHA256 keys.
"""

import base64
import hashlib
import hmac
import secrets

from django.conf import settings

_ENVELOPE_PREFIX = 'pv2e1.'
_NONCE_LEN = 16
_MAC_LEN = 32


def _derive_keys() -> tuple[bytes, bytes]:
    master = (
        getattr(settings, 'COOKIE_ENCRYPTION_KEY', '') or settings.SECRET_KEY
    ).encode('utf-8')
    enc_key = hmac.new(master, b'pv2-cookie-enc-v1', hashlib.sha256).digest()
    mac_key = hmac.new(master, b'pv2-cookie-mac-v1', hashlib.sha256).digest()
    return enc_key, mac_key


def _keystream(enc_key: bytes, nonce: bytes, length: int) -> bytes:
    blocks = []
    counter = 0
    produced = 0
    while produced < length:
        block = hashlib.sha256(enc_key + nonce + counter.to_bytes(4, 'big')).digest()
        blocks.append(block)
        produced += len(block)
        counter += 1
    return b''.join(blocks)[:length]


def encrypt_secret_token(plaintext: str) -> str:
    """Encrypt a sensitive string token with random nonce + Encrypt-then-MAC."""
    raw = (plaintext or '').encode('utf-8')
    enc_key, mac_key = _derive_keys()
    nonce = secrets.token_bytes(_NONCE_LEN)
    stream = _keystream(enc_key, nonce, len(raw))
    ciphertext = bytes(a ^ b for a, b in zip(raw, stream))
    payload = b'\x01' + nonce + ciphertext
    tag = hmac.new(mac_key, payload, hashlib.sha256).digest()
    encoded = base64.urlsafe_b64encode(payload + tag).decode('ascii').rstrip('=')
    return f'{_ENVELOPE_PREFIX}{encoded}'


def decrypt_secret_token(token: str) -> str | None:
    """Verify MAC in constant time and decrypt token; return None if tampered."""
    if not token or not isinstance(token, str) or not token.startswith(_ENVELOPE_PREFIX):
        return None
    body = token[len(_ENVELOPE_PREFIX):]
    pad = '=' * (-len(body) % 4)
    try:
        blob = base64.urlsafe_b64decode((body + pad).encode('ascii'))
    except Exception:
        return None

    if len(blob) < 1 + _NONCE_LEN + _MAC_LEN:
        return None

    payload, tag = blob[:-_MAC_LEN], blob[-_MAC_LEN:]
    if payload[:1] != b'\x01':
        return None

    enc_key, mac_key = _derive_keys()
    expected_tag = hmac.new(mac_key, payload, hashlib.sha256).digest()
    if not hmac.compare_digest(tag, expected_tag):
        return None

    nonce = payload[1:1 + _NONCE_LEN]
    ciphertext = payload[1 + _NONCE_LEN:]
    stream = _keystream(enc_key, nonce, len(ciphertext))
    plaintext = bytes(a ^ b for a, b in zip(ciphertext, stream))
    try:
        return plaintext.decode('utf-8')
    except UnicodeDecodeError:
        return None
