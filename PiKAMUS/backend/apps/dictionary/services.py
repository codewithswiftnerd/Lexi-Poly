"""Domain operations for lexical entries. Views stay thin; rules live here."""
from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from . import notifications
from .models import ArchiveEntry, EntryStatus, LexicalAudio, LexicalEntry, LexicalImage, Submission
from .validators import sanitize_image, validate_audio

SNAPSHOT_FIELDS = [
    "headword", "ipa", "part_of_speech", "definition_ms", "definition_en",
    "example_sentence", "example_ms", "example_en", "editor_notes",
]


def snapshot(entry):
    data = {f: getattr(entry, f) for f in SNAPSHOT_FIELDS}
    data["dialect"] = entry.dialect.slug
    data["status"] = entry.status
    return data


def ensure_contributor_can_edit(entry, user):
    if user.is_platform_admin:
        return
    if entry.contributor_id != user.id:
        raise PermissionDenied("You can only change your own entries.")
    if entry.status != EntryStatus.DRAFT:
        raise PermissionDenied("Submitted entries are locked and can no longer be changed.")


# ---------- media ----------

def add_image(entry, upload, user, caption=""):
    if entry.images.count() >= settings.MAX_IMAGES_PER_ENTRY:
        raise ValidationError({"image": [f"An entry can have at most {settings.MAX_IMAGES_PER_ENTRY} images."]})
    clean = sanitize_image(upload)
    order = entry.images.count()
    return LexicalImage.objects.create(
        entry=entry, image=clean, caption=caption[:300], display_order=order, uploaded_by=user
    )


def add_audio(entry, upload, user, label=""):
    if entry.audio.count() >= settings.MAX_AUDIO_PER_ENTRY:
        raise ValidationError({"audio": [f"An entry can have at most {settings.MAX_AUDIO_PER_ENTRY} audio files."]})
    mime = validate_audio(upload)
    return LexicalAudio.objects.create(
        entry=entry, audio=upload, label=label[:200], mime_type=mime, file_size=upload.size, uploaded_by=user
    )


def delete_image(image):
    image.image.delete(save=False)
    image.delete()


def delete_audio(audio):
    audio.audio.delete(save=False)
    audio.delete()


def delete_draft(entry):
    if entry.status != EntryStatus.DRAFT:
        raise PermissionDenied("Only drafts can be deleted.")
    for img in entry.images.all():
        delete_image(img)
    for aud in entry.audio.all():
        delete_audio(aud)
    entry.delete()


# ---------- workflow ----------

@transaction.atomic
def submit_entries(user, entry_ids, note=""):
    if not entry_ids:
        raise ValidationError("Select at least one entry to submit.")
    entries = list(
        LexicalEntry.objects.select_for_update().filter(pk__in=entry_ids, contributor=user)
    )
    limit = settings.MAX_ENTRIES_PER_SUBMISSION
    if len(set(entry_ids)) > limit:
        raise ValidationError(f"You can submit at most {limit} words at a time. Please submit the rest in another batch.")
    if len(entries) != len(set(entry_ids)):
        raise ValidationError("Some selected entries were not found in your workspace.")
    not_draft = [e.headword for e in entries if e.status != EntryStatus.DRAFT]
    if not_draft:
        raise ValidationError(f"Already submitted: {', '.join(not_draft)}.")
    incomplete = [f"{e.headword or 'Untitled'} (missing: {', '.join(e.missing_fields)})" for e in entries if not e.is_complete]
    if incomplete:
        raise ValidationError("Complete these entries before submitting: " + "; ".join(incomplete))

    now = timezone.now()
    submission = Submission.objects.create(
        contributor=user, submitted_at=now, entry_count=len(entries), contributor_note=note[:2000]
    )
    for e in entries:
        e.status = EntryStatus.SUBMITTED
        e.submitted_at = now
        e.stage_started_at = now
        e.submission = submission
        e.save(update_fields=["status", "submitted_at", "stage_started_at", "submission", "updated_at"])
    notifications.new_words_for_reviewers(submission, entries)
    return submission


def _refresh_submission(submission_id):
    if not submission_id:
        return
    sub = Submission.objects.filter(pk=submission_id).first()
    if sub is None:
        return
    pending = sub.entries.filter(
        status__in=[EntryStatus.SUBMITTED, EntryStatus.REVIEWED, EntryStatus.APPROVED]
    ).exists()
    new_status = Submission.Status.RECEIVED if pending else Submission.Status.PROCESSED
    if sub.status != new_status:
        sub.status = new_status
        sub.save(update_fields=["status", "updated_at"])


PUBLISH_REQUIRED = {"headword": "Headword", "definition_ms": "Malay definition", "definition_en": "English definition"}


@transaction.atomic
def publish(entry, user):
    if entry.status == EntryStatus.PUBLISHED:
        return entry
    if entry.status == EntryStatus.DRAFT:
        raise ValidationError("Drafts must be submitted by the contributor before publication.")
    missing = [label for f, label in PUBLISH_REQUIRED.items() if not str(getattr(entry, f) or "").strip()]
    if missing:
        raise ValidationError(f"Cannot publish: missing {', '.join(missing)}.")
    entry.status = EntryStatus.PUBLISHED
    entry.published_at = timezone.now()
    entry.published_by = user
    entry.archived_at = None
    entry.stage_started_at = None
    entry.last_edited_by = user
    entry.save()
    _refresh_submission(entry.submission_id)
    notifications.published(entry, user)
    return entry


@transaction.atomic
def archive(entry, user, reason=ArchiveEntry.Reason.OTHER, notes=""):
    if entry.status == EntryStatus.ARCHIVED:
        raise ValidationError("This entry is already archived.")
    if entry.status == EntryStatus.DRAFT:
        raise ValidationError("Drafts belong to the contributor and cannot be archived.")
    if reason not in ArchiveEntry.Reason.values:
        reason = ArchiveEntry.Reason.OTHER
    previous_status = entry.status
    ArchiveEntry.objects.create(
        entry=entry, reason=reason, notes=notes[:4000], previous_status=previous_status,
        snapshot=snapshot(entry), archived_by=user,
    )
    entry.status = EntryStatus.ARCHIVED
    entry.archived_at = timezone.now()
    entry.stage_started_at = None
    if user is not None:  # automatic archiving (expired window) has no acting user
        entry.last_edited_by = user
    entry.save()
    _refresh_submission(entry.submission_id)
    if previous_status != EntryStatus.PUBLISHED:  # taking a published word down is not a rejection
        notifications.not_accepted(entry, user)
    return entry


@transaction.atomic
def restore(entry, user, to_status=EntryStatus.SUBMITTED):
    if entry.status != EntryStatus.ARCHIVED:
        raise ValidationError("Only archived entries can be restored.")
    if to_status not in (EntryStatus.SUBMITTED, EntryStatus.PUBLISHED):
        raise ValidationError("Entries can be restored to 'submitted' or 'published'.")
    record = entry.archive_records.filter(restored_at__isnull=True).first()
    if record:
        record.restored_at = timezone.now()
        record.restored_by = user
        record.save(update_fields=["restored_at", "restored_by", "updated_at"])
    entry.status = EntryStatus.SUBMITTED
    entry.archived_at = None
    entry.stage_started_at = timezone.now()
    entry.save()
    # A restored word goes through review again, so earlier decisions no longer count.
    entry.reviews.filter(is_current=True).update(is_current=False)
    if to_status == EntryStatus.PUBLISHED:
        publish(entry, user)
    else:
        _refresh_submission(entry.submission_id)
    return entry
