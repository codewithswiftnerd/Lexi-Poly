"""Storage selection for uploaded media.

Images use the default storage (local disk or Cloudinary image storage).
Audio needs Cloudinary's 'video' resource type, which also covers audio.
"""
import os
import uuid

from django.conf import settings
from django.core.files.storage import default_storage


def select_audio_storage():
    if getattr(settings, "USE_CLOUDINARY", False):
        from cloudinary_storage.storage import VideoMediaCloudinaryStorage

        return VideoMediaCloudinaryStorage()
    return default_storage


def _safe_ext(filename, fallback):
    ext = os.path.splitext(filename or "")[1].lower().lstrip(".")
    return ext if ext.isalnum() and len(ext) <= 5 else fallback


def entry_image_path(instance, filename):
    return f"lexipoly/images/{instance.entry.dialect.slug}/{uuid.uuid4().hex}.{_safe_ext(filename, 'jpg')}"


def entry_audio_path(instance, filename):
    return f"lexipoly/audio/{instance.entry.dialect.slug}/{uuid.uuid4().hex}.{_safe_ext(filename, 'webm')}"
