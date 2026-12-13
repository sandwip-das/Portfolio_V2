"""
Strict file upload validators verifying image signatures via Pillow and file size limits
to guard against disguised scripts or oversized payloads.
"""

import os

from django.core.exceptions import ValidationError
from PIL import Image, UnidentifiedImageError

MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_DOCUMENT_BYTES = 15 * 1024 * 1024
ALLOWED_IMAGE_FORMATS = {'JPEG', 'PNG', 'WEBP', 'GIF'}
ALLOWED_DOCUMENT_EXTS = {'.pdf', '.ipynb', '.txt', '.md', '.csv'}


def validate_image_file(uploaded_file) -> None:
    """Ensure uploaded image is <= 5MB and parses cleanly as a safe raster image."""
    if not uploaded_file:
        return
    if getattr(uploaded_file, 'size', 0) > MAX_IMAGE_BYTES:
        raise ValidationError('Image file exceeds maximum allowed size of 5 MB.')

    pos = uploaded_file.tell() if hasattr(uploaded_file, 'tell') else None
    try:
        img = Image.open(uploaded_file)
        img.verify()
        if (img.format or '').upper() not in ALLOWED_IMAGE_FORMATS:
            raise ValidationError('Unsupported image format. Allowed: JPEG, PNG, WEBP, GIF.')
    except (UnidentifiedImageError, OSError) as exc:
        raise ValidationError('Uploaded file is not a valid image.') from exc
    finally:
        if pos is not None and hasattr(uploaded_file, 'seek'):
            uploaded_file.seek(pos)


def validate_document_file(uploaded_file) -> None:
    """Ensure uploaded documents (e.g., resumes, lesson notebooks) have safe extensions and size."""
    if not uploaded_file:
        return
    if getattr(uploaded_file, 'size', 0) > MAX_DOCUMENT_BYTES:
        raise ValidationError('Document exceeds maximum allowed size of 15 MB.')
    ext = os.path.splitext(getattr(uploaded_file, 'name', ''))[1].lower()
    if ext not in ALLOWED_DOCUMENT_EXTS:
        raise ValidationError(f'Unsupported document extension "{ext}". Allowed: {", ".join(sorted(ALLOWED_DOCUMENT_EXTS))}.')
