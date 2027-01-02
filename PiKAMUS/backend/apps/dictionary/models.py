from django.conf import settings
from django.contrib.postgres.indexes import GinIndex
from django.db import models
from django.db.models.functions import Lower
from django.utils.text import slugify

from apps.accounts.models import TimeStampedModel
from apps.languages.models import Dialect

from .storage import entry_audio_path, entry_image_path, select_audio_storage


class EntryStatus(models.TextChoices):
    DRAFT = "draft", "Draft"
    SUBMITTED = "submitted", "Submitted"  # waiting for reviewers
    REVIEWED = "reviewed", "Accepted by reviewers"  # waiting for editors
    APPROVED = "approved", "Approved by editors"  # waiting for the Editor-in-Chief
    PUBLISHED = "published", "Published"
    ARCHIVED = "archived", "Archived"


class PartOfSpeech(models.TextChoices):
    NOUN = "noun", "Noun"
    VERB = "verb", "Verb"
    ADJECTIVE = "adjective", "Adjective"
    ADVERB = "adverb", "Adverb"
    PRONOUN = "pronoun", "Pronoun"
    PREPOSITION = "preposition", "Preposition"
    CONJUNCTION = "conjunction", "Conjunction"
    INTERJECTION = "interjection", "Interjection"
    NUMERAL = "numeral", "Numeral"
    CLASSIFIER = "classifier", "Classifier"
    PARTICLE = "particle", "Particle"
    DETERMINER = "determiner", "Determiner"
    PHRASE = "phrase", "Phrase"
    OTHER = "other", "Other"


# Fields a contributor must fill in before an entry can be submitted.
REQUIRED_CONTRIBUTOR_FIELDS = {
    "headword": "Headword",
    "definition_ms": "Definition in Malay",
    "definition_en": "Definition in English",
    "example_sentence": "Example sentence",
    "example_ms": "Malay translation of example",
    "example_en": "English translation of example",
}


class Submission(TimeStampedModel):
    """A batch of entries a contributor sent for checking at one moment."""

    class Status(models.TextChoices):
        RECEIVED = "received", "Received"
        PROCESSED = "processed", "Processed"

    contributor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="submissions")
    submitted_at = models.DateTimeField(db_index=True)
    entry_count = models.PositiveIntegerField(default=0)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.RECEIVED, db_index=True)
    contributor_note = models.TextField(blank=True, max_length=2000)
    admin_notes = models.TextField(blank=True, max_length=4000)

    class Meta:
        ordering = ["-submitted_at"]

    def __str__(self):
        return f"Submission #{self.pk} by {self.contributor}"


class LexicalEntry(TimeStampedModel):
    dialect = models.ForeignKey(Dialect, on_delete=models.PROTECT, related_name="entries")
    headword = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, allow_unicode=True)

    # Editorial fields (completed by administrators in Phase 1, editors later).
    ipa = models.CharField("IPA pronunciation", max_length=200, blank=True)
    part_of_speech = models.CharField(max_length=20, choices=PartOfSpeech.choices, blank=True)

    definition_ms = models.TextField("definition (Malay)", blank=True, max_length=4000)
    definition_en = models.TextField("definition (English)", blank=True, max_length=4000)
    example_sentence = models.TextField(blank=True, max_length=2000)
    example_ms = models.TextField("example translation (Malay)", blank=True, max_length=2000)
    example_en = models.TextField("example translation (English)", blank=True, max_length=2000)

    declaration_accepted = models.BooleanField(default=False)
    declaration_accepted_at = models.DateTimeField(null=True, blank=True)

    status = models.CharField(max_length=16, choices=EntryStatus.choices, default=EntryStatus.DRAFT, db_index=True)
    contributor = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="lexical_entries"
    )
    submission = models.ForeignKey(Submission, null=True, blank=True, on_delete=models.SET_NULL, related_name="entries")
    submitted_at = models.DateTimeField(null=True, blank=True)
    # When the entry entered its current review stage; the 1-month review window counts from here.
    stage_started_at = models.DateTimeField(null=True, blank=True, db_index=True)
    published_at = models.DateTimeField(null=True, blank=True)
    published_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="published_entries"
    )
    archived_at = models.DateTimeField(null=True, blank=True)
    last_edited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="edited_entries"
    )
    editor_notes = models.TextField(blank=True, max_length=4000)

    class Meta:
        ordering = [Lower("headword"), "id"]
        verbose_name_plural = "lexical entries"
        constraints = [
            # The same headword may exist in several dialects; slugs are unique per dialect.
            models.UniqueConstraint(fields=["dialect", "slug"], name="uniq_entry_slug_per_dialect"),
        ]
        indexes = [
            models.Index(fields=["dialect", "status"], name="lex_dialect_status_idx"),
            models.Index(fields=["contributor", "status"], name="lex_contributor_status_idx"),
            models.Index(Lower("headword"), name="lex_headword_lower_idx"),
            GinIndex(fields=["headword"], opclasses=["gin_trgm_ops"], name="lex_headword_trgm_idx"),
            GinIndex(fields=["definition_en"], opclasses=["gin_trgm_ops"], name="lex_defen_trgm_idx"),
            GinIndex(fields=["definition_ms"], opclasses=["gin_trgm_ops"], name="lex_defms_trgm_idx"),
        ]

    def __str__(self):
        return f"{self.headword} ({self.dialect.slug})"

    # ---- helpers ----
    def build_unique_slug(self):
        base = slugify(self.headword, allow_unicode=True)[:200] or "entry"
        slug, n = base, 2
        siblings = LexicalEntry.objects.filter(dialect_id=self.dialect_id).exclude(pk=self.pk)
        while siblings.filter(slug=slug).exists():
            slug = f"{base}-{n}"
            n += 1
        return slug

    @classmethod
    def from_db(cls, db, field_names, values):
        instance = super().from_db(db, field_names, values)
        instance._loaded_headword = instance.__dict__.get("headword")
        return instance

    def save(self, *args, **kwargs):
        self.headword = " ".join((self.headword or "").split())
        loaded = getattr(self, "_loaded_headword", None)
        headword_changed = loaded is not None and loaded != self.headword
        # Public URLs stay stable once an entry has been published.
        if not self.slug or (headword_changed and self.status != EntryStatus.PUBLISHED and self.published_at is None):
            self.slug = self.build_unique_slug()
            update_fields = kwargs.get("update_fields")
            if update_fields is not None and "slug" not in update_fields:
                kwargs["update_fields"] = list(update_fields) + ["slug"]
        super().save(*args, **kwargs)
        self._loaded_headword = self.headword

    @property
    def missing_fields(self):
        missing = [label for field, label in REQUIRED_CONTRIBUTOR_FIELDS.items() if not str(getattr(self, field) or "").strip()]
        if not self.declaration_accepted:
            missing.append("Declaration")
        return missing

    @property
    def is_complete(self):
        return not self.missing_fields

    @property
    def is_editable_by_contributor(self):
        return self.status == EntryStatus.DRAFT


class LexicalImage(TimeStampedModel):
    entry = models.ForeignKey(LexicalEntry, on_delete=models.CASCADE, related_name="images")
    image = models.ImageField(upload_to=entry_image_path, max_length=300, width_field="width", height_field="height")
    width = models.PositiveIntegerField(null=True, blank=True)
    height = models.PositiveIntegerField(null=True, blank=True)
    caption = models.CharField(max_length=300, blank=True)
    display_order = models.PositiveSmallIntegerField(default=0)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["display_order", "id"]

    def __str__(self):
        return f"Image for {self.entry}"


class LexicalAudio(TimeStampedModel):
    entry = models.ForeignKey(LexicalEntry, on_delete=models.CASCADE, related_name="audio")
    audio = models.FileField(upload_to=entry_audio_path, storage=select_audio_storage, max_length=300)
    label = models.CharField(max_length=200, blank=True, help_text="e.g. speaker name or 'slow pronunciation'")
    mime_type = models.CharField(max_length=60, blank=True)
    file_size = models.PositiveIntegerField(default=0)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["id"]
        verbose_name_plural = "lexical audio"

    def __str__(self):
        return f"Audio for {self.entry}"


class ArchiveEntry(TimeStampedModel):
    """Audit record created whenever an entry is archived (including rejections).

    Entries are never hard-deleted after submission; this keeps the reason,
    who did it, and a snapshot of the text at that moment.
    """

    class Reason(models.TextChoices):
        REJECTED = "rejected", "Rejected submission"
        EXPIRED = "expired", "No decision in time"
        DUPLICATE = "duplicate", "Duplicate"
        SUPERSEDED = "superseded", "Superseded"
        WITHDRAWN = "withdrawn", "Withdrawn from publication"
        OTHER = "other", "Other"

    entry = models.ForeignKey(LexicalEntry, on_delete=models.CASCADE, related_name="archive_records")
    reason = models.CharField(max_length=16, choices=Reason.choices, default=Reason.OTHER, db_index=True)
    notes = models.TextField(blank=True, max_length=4000)
    previous_status = models.CharField(max_length=16, choices=EntryStatus.choices)
    snapshot = models.JSONField(default=dict, blank=True)
    archived_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    restored_at = models.DateTimeField(null=True, blank=True)
    restored_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "archive entries"

    def __str__(self):
        return f"Archive of {self.entry} ({self.reason})"


class WordRequest(TimeStampedModel):
    """A word somebody searched for and did not find.

    Asking for the same word again raises its count instead of adding a row, so the list shows
    contributors which words people want most.
    """

    class Status(models.TextChoices):
        OPEN = "open", "Open"
        ADDED = "added", "Added"
        DISMISSED = "dismissed", "Dismissed"

    text = models.CharField(max_length=80)
    text_key = models.CharField(max_length=80, editable=False)  # lower case, single spaces
    dialect = models.ForeignKey(Dialect, null=True, blank=True, on_delete=models.CASCADE, related_name="word_requests")
    count = models.PositiveIntegerField(default=1)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.OPEN, db_index=True)
    last_requested_at = models.DateTimeField(db_index=True)
    handled_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-count", "-last_requested_at"]
        constraints = [
            models.UniqueConstraint(fields=["text_key", "dialect"], name="uniq_word_request_per_dialect"),
            models.UniqueConstraint(fields=["text_key"], condition=models.Q(dialect__isnull=True), name="uniq_word_request_any_dialect"),
        ]

    def save(self, *args, **kwargs):
        self.text = " ".join(self.text.split())
        self.text_key = self.text.lower()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.text} ({self.count})"
