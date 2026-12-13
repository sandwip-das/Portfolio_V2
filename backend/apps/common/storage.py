"""
Django 6 native Storage backend wrapping the official Cloudinary Python SDK.
Activated automatically when CLOUDINARY_URL or CLOUDINARY_CLOUD_NAME is configured.
"""

import os
from urllib.parse import urlparse

import cloudinary
import cloudinary.uploader
import cloudinary.utils
from django.core.files.storage import Storage
from django.utils.deconstruct import deconstructible


def configure_cloudinary_from_env() -> bool:
    """Configure Cloudinary SDK from CLOUDINARY_URL or split credentials."""
    url = os.environ.get('CLOUDINARY_URL', '').strip()
    if url:
        cloudinary.config(cloudinary_url=url, secure=True)
        return True
    cloud_name = os.environ.get('CLOUDINARY_CLOUD_NAME', '').strip()
    api_key = os.environ.get('CLOUDINARY_API_KEY', '').strip()
    api_secret = os.environ.get('CLOUDINARY_API_SECRET', '').strip()
    if cloud_name and api_key and api_secret:
        cloudinary.config(cloud_name=cloud_name, api_key=api_key, api_secret=api_secret, secure=True)
        return True
    return False


RAW_EXTENSIONS = {'.pdf', '.ipynb', '.txt', '.md', '.csv', '.json', '.zip'}


@deconstructible
class CloudinaryMediaStorage(Storage):
    """Stores uploaded images and files securely on Cloudinary CDN."""

    def _save(self, name, content):
        configure_cloudinary_from_env()
        clean_name = name.lstrip('/').replace('\\', '/')
        ext = os.path.splitext(clean_name)[1].lower()
        resource_type = 'raw' if ext in RAW_EXTENSIONS else 'image'
        # Keep extension in public_id for raw assets so url() and delete() preserve resource_type='raw'
        public_id = clean_name if resource_type == 'raw' else os.path.splitext(clean_name)[0]

        content.seek(0)
        result = cloudinary.uploader.upload(
            content,
            public_id=public_id,
            resource_type=resource_type,
            overwrite=True,
            use_filename=False,
        )
        return result.get('public_id', public_id)

    def url(self, name):
        configure_cloudinary_from_env()
        if not name:
            return ''
        if str(name).startswith(('http://', 'https://')):
            return str(name)
        ext = os.path.splitext(str(name))[1].lower()
        resource_type = 'raw' if ext in RAW_EXTENSIONS else 'image'
        url, _ = cloudinary.utils.cloudinary_url(name, resource_type=resource_type, secure=True)
        return url

    def exists(self, name):
        return False

    def delete(self, name):
        configure_cloudinary_from_env()
        if name:
            ext = os.path.splitext(str(name))[1].lower()
            resource_type = 'raw' if ext in RAW_EXTENSIONS else 'image'
            cloudinary.uploader.destroy(name, resource_type=resource_type, invalidate=True)

    def size(self, name):
        return 0
