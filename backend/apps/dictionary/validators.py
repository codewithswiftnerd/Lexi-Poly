"""Server-side validation and sanitisation for uploaded images and audio.

Never trust the browser: we check size, extension and the file's real
content (magic bytes / Pillow decode), then re-encode images so any
embedded metadata or payload is discarded.
"""
import io
import os

from django.conf import settings
from django.core.files.base import ContentFile
from PIL import Image, ImageOps, UnidentifiedImageError
from rest_framework.exceptions import ValidationError

Image.MAX_IMAGE_PIXELS = 40_000_000  # guard against decompression bombs

IMAGE_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}
IMAGE_FORMATS = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp"}
MAX_IMAGE_EDGE = 2000

AUDIO_EXTENSIONS = {"mp3", "wav", "ogg", "oga", "opus", "webm", "m4a", "mp4", "aac"}
AUDIO_MIME = {
    "mp3": "audio/mpeg", "wav": "audio/wav", "ogg": "audio/ogg", "oga": "audio/ogg", "opus": "audio/ogg",
    "webm": "audio/webm", "m4a": "audio/mp4", "mp4": "audio/mp4", "aac": "audio/aac",
}


def _ext(name):
    return os.path.splitext(name or "")[1].lower().lstrip(".")


def sanitize_image(upload):
    """Validate an uploaded image and return a clean, re-encoded ContentFile."""
    max_bytes = settings.MAX_IMAGE_UPLOAD_MB * 1024 * 1024
    if upload.size > max_bytes:
        raise ValidationError({"image": [f"Images must be {settings.MAX_IMAGE_UPLOAD_MB} MB or smaller."]})
    if _ext(upload.name) not in IMAGE_EXTENSIONS:
        raise ValidationError({"image": ["Only JPG, PNG or WebP images are allowed."]})
    try:
        upload.seek(0)
        probe = Image.open(upload)
        probe.verify()
        upload.seek(0)
        img = Image.open(upload)
        fmt = img.format
        img.load()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, SyntaxError):
        raise ValidationError({"image": ["This file is not a valid image."]})
    if fmt not in IMAGE_FORMATS:
        raise ValidationError({"image": ["Only JPG, PNG or WebP images are allowed."]})

    img = ImageOps.exif_transpose(img)
    img.thumbnail((MAX_IMAGE_EDGE, MAX_IMAGE_EDGE))
    out = io.BytesIO()
    if fmt == "JPEG":
        img.convert("RGB").save(out, "JPEG", quality=86, optimize=True)
    elif fmt == "PNG":
        img.save(out, "PNG", optimize=True)
    else:
        img.save(out, "WEBP", quality=86)
    ext = IMAGE_FORMATS[fmt]
    return ContentFile(out.getvalue(), name=f"upload.{ext}")


def _sniff_audio(head):
    if head[:3] == b"ID3" or (len(head) > 1 and head[0] == 0xFF and (head[1] & 0xE0) == 0xE0):
        return "mp3_or_aac"
    if head[:4] == b"RIFF" and head[8:12] == b"WAVE":
        return "wav"
    if head[:4] == b"OggS":
        return "ogg"
    if head[:4] == b"\x1a\x45\xdf\xa3":
        return "webm"
    if head[4:8] == b"ftyp":
        return "mp4"
    return None


SNIFF_TO_EXT = {
    "mp3_or_aac": {"mp3", "aac"},
    "wav": {"wav"},
    "ogg": {"ogg", "oga", "opus"},
    "webm": {"webm"},
    "mp4": {"m4a", "mp4"},
}


def validate_audio(upload):
    """Validate an uploaded audio file. Returns its MIME type."""
    max_bytes = settings.MAX_AUDIO_UPLOAD_MB * 1024 * 1024
    if upload.size > max_bytes:
        raise ValidationError({"audio": [f"Audio files must be {settings.MAX_AUDIO_UPLOAD_MB} MB or smaller."]})
    if upload.size < 64:
        raise ValidationError({"audio": ["This audio file is empty."]})
    ext = _ext(upload.name)
    if ext not in AUDIO_EXTENSIONS:
        raise ValidationError({"audio": ["Allowed audio formats: MP3, WAV, OGG, WebM, M4A, AAC."]})
    upload.seek(0)
    head = upload.read(16)
    upload.seek(0)
    kind = _sniff_audio(head)
    if kind is None or ext not in SNIFF_TO_EXT[kind]:
        raise ValidationError({"audio": ["The file content does not match a supported audio format."]})
    return AUDIO_MIME[ext]
