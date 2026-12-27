from django.utils import timezone
from rest_framework import serializers

from apps.contributors.models import ContributorApplication
from apps.languages.models import Dialect

from .models import ArchiveEntry, EntryStatus, LexicalAudio, LexicalEntry, LexicalImage, Submission, WordRequest


def absolute_url(request, file_field):
    if not file_field:
        return None
    url = file_field.url
    if request is not None and url.startswith("/"):
        return request.build_absolute_uri(url)
    return url


class ImageSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = LexicalImage
        fields = ["id", "url", "caption", "display_order", "width", "height", "created_at"]

    def get_url(self, obj):
        return absolute_url(self.context.get("request"), obj.image)


class AudioSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = LexicalAudio
        fields = ["id", "url", "label", "mime_type", "file_size", "created_at"]

    def get_url(self, obj):
        return absolute_url(self.context.get("request"), obj.audio)


def contributor_info(entry):
    """Public contributor credit: name and village from the approved application."""
    user = entry.contributor
    if user is None:
        return None
    apps = [
        a for a in user.contributor_applications.all()
        if a.status == ContributorApplication.Status.APPROVED
    ]
    app = next((a for a in apps if a.dialect_id == entry.dialect_id), apps[0] if apps else None)
    info = {"name": (app.full_name if app else user.full_name) or "Community contributor"}
    if app:
        info["village"] = app.village
        info["district"] = app.district
        helpers = list(app.helpers.all())
        if helpers:
            info["helpers"] = [{"name": h.full_name, "relationship": h.get_relationship_display()} for h in helpers]
    return info


class DialectMiniSerializer(serializers.ModelSerializer):
    class Meta:
        model = Dialect
        fields = ["id", "name", "slug"]


# ---------- Public ----------

class PublicEntryListSerializer(serializers.ModelSerializer):
    dialect = DialectMiniSerializer(read_only=True)

    class Meta:
        model = LexicalEntry
        fields = ["id", "headword", "slug", "dialect", "part_of_speech", "definition_en", "definition_ms"]


class PublicEntryDetailSerializer(serializers.ModelSerializer):
    dialect = DialectMiniSerializer(read_only=True)
    images = ImageSerializer(many=True, read_only=True)
    audio = AudioSerializer(many=True, read_only=True)
    part_of_speech_display = serializers.CharField(source="get_part_of_speech_display", read_only=True)
    contributor = serializers.SerializerMethodField()

    class Meta:
        model = LexicalEntry
        fields = [
            "id", "headword", "slug", "dialect", "ipa", "part_of_speech", "part_of_speech_display",
            "definition_ms", "definition_en", "example_sentence", "example_ms", "example_en",
            "images", "audio", "contributor", "published_at", "updated_at",
        ]

    def get_contributor(self, obj):
        return contributor_info(obj)


# ---------- Contributor workspace ----------

class WorkspaceEntrySerializer(serializers.ModelSerializer):
    dialect = serializers.SlugRelatedField(slug_field="slug", queryset=Dialect.objects.filter(is_active=True))
    dialect_name = serializers.CharField(source="dialect.name", read_only=True)
    images = ImageSerializer(many=True, read_only=True)
    audio = AudioSerializer(many=True, read_only=True)
    is_complete = serializers.BooleanField(read_only=True)
    missing_fields = serializers.ListField(child=serializers.CharField(), read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    is_editable = serializers.BooleanField(source="is_editable_by_contributor", read_only=True)

    class Meta:
        model = LexicalEntry
        fields = [
            "id", "dialect", "dialect_name", "headword", "slug",
            "definition_ms", "definition_en", "example_sentence", "example_ms", "example_en",
            "declaration_accepted", "ipa", "part_of_speech",
            "images", "audio", "status", "status_display", "is_complete", "missing_fields", "is_editable",
            "submission", "submitted_at", "published_at", "created_at", "updated_at",
        ]
        read_only_fields = [
            "slug", "ipa", "part_of_speech", "status", "submission", "submitted_at", "published_at",
            "created_at", "updated_at",
        ]

    def validate_headword(self, value):
        value = " ".join(value.split())
        if not value:
            raise serializers.ValidationError("Headword is required.")
        return value

    def validate_dialect(self, dialect):
        user = self.context["request"].user
        if user.is_platform_admin:
            return dialect
        allowed = ContributorApplication.objects.filter(
            user=user, dialect=dialect, status=ContributorApplication.Status.APPROVED
        ).exists()
        if not allowed:
            raise serializers.ValidationError("You are not an approved contributor for this dialect.")
        return dialect

    def _stamp_declaration(self, validated, instance=None):
        accepted = validated.get("declaration_accepted")
        if accepted and not (instance and instance.declaration_accepted):
            validated["declaration_accepted_at"] = timezone.now()
        elif accepted is False:
            validated["declaration_accepted_at"] = None

    def create(self, validated):
        self._stamp_declaration(validated)
        user = self.context["request"].user
        return LexicalEntry.objects.create(contributor=user, last_edited_by=user, status=EntryStatus.DRAFT, **validated)

    def update(self, instance, validated):
        self._stamp_declaration(validated, instance)
        validated["last_edited_by"] = self.context["request"].user
        return super().update(instance, validated)


class SubmissionSerializer(serializers.ModelSerializer):
    entries = serializers.SerializerMethodField()
    contributor_name = serializers.CharField(source="contributor.full_name", read_only=True)
    contributor_email = serializers.EmailField(source="contributor.email", read_only=True)

    class Meta:
        model = Submission
        fields = [
            "id", "submitted_at", "entry_count", "status", "contributor_note", "admin_notes",
            "contributor", "contributor_name", "contributor_email", "entries", "created_at",
        ]

    def get_entries(self, obj):
        return [
            {
                "id": e.id, "headword": e.headword, "slug": e.slug, "status": e.status,
                "dialect": e.dialect.slug, "dialect_name": e.dialect.name,
                "definition_en": e.definition_en[:140], "ipa": e.ipa, "part_of_speech": e.part_of_speech,
            }
            for e in obj.entries.all()
        ]


# ---------- Admin ----------

class AdminEntrySerializer(serializers.ModelSerializer):
    dialect = serializers.SlugRelatedField(slug_field="slug", queryset=Dialect.objects.all())
    dialect_name = serializers.CharField(source="dialect.name", read_only=True)
    images = ImageSerializer(many=True, read_only=True)
    audio = AudioSerializer(many=True, read_only=True)
    is_complete = serializers.BooleanField(read_only=True)
    missing_fields = serializers.ListField(child=serializers.CharField(), read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    contributor_name = serializers.SerializerMethodField()
    contributor_email = serializers.SerializerMethodField()
    contributor_credit = serializers.SerializerMethodField()
    archive_records = serializers.SerializerMethodField()

    class Meta:
        model = LexicalEntry
        fields = [
            "id", "dialect", "dialect_name", "headword", "slug", "ipa", "part_of_speech",
            "definition_ms", "definition_en", "example_sentence", "example_ms", "example_en",
            "declaration_accepted", "editor_notes",
            "images", "audio", "status", "status_display", "is_complete", "missing_fields",
            "contributor", "contributor_name", "contributor_email", "contributor_credit",
            "submission", "submitted_at", "published_at", "archived_at", "archive_records",
            "created_at", "updated_at",
        ]
        read_only_fields = [
            "slug", "status", "contributor", "submission", "submitted_at", "published_at",
            "archived_at", "declaration_accepted", "created_at", "updated_at",
        ]

    def get_contributor_name(self, obj):
        return obj.contributor.full_name if obj.contributor else None

    def get_contributor_email(self, obj):
        return obj.contributor.email if obj.contributor else None

    def get_contributor_credit(self, obj):
        return contributor_info(obj)

    def get_archive_records(self, obj):
        return ArchiveRecordSerializer(obj.archive_records.all(), many=True).data

    def validate_headword(self, value):
        value = " ".join(value.split())
        if not value:
            raise serializers.ValidationError("Headword is required.")
        return value

    def create(self, validated):
        user = self.context["request"].user
        return LexicalEntry.objects.create(
            contributor=user, last_edited_by=user, status=EntryStatus.SUBMITTED,
            submitted_at=timezone.now(), declaration_accepted=True,
            declaration_accepted_at=timezone.now(), **validated,
        )

    def update(self, instance, validated):
        validated["last_edited_by"] = self.context["request"].user
        return super().update(instance, validated)


class ArchiveRecordSerializer(serializers.ModelSerializer):
    reason_display = serializers.CharField(source="get_reason_display", read_only=True)
    archived_by_name = serializers.SerializerMethodField()

    class Meta:
        model = ArchiveEntry
        fields = [
            "id", "reason", "reason_display", "notes", "previous_status", "snapshot",
            "archived_by_name", "created_at", "restored_at",
        ]

    def get_archived_by_name(self, obj):
        return obj.archived_by.full_name if obj.archived_by else None


class AdminArchiveListSerializer(ArchiveRecordSerializer):
    entry = serializers.SerializerMethodField()

    class Meta(ArchiveRecordSerializer.Meta):
        fields = ArchiveRecordSerializer.Meta.fields + ["entry"]

    def get_entry(self, obj):
        e = obj.entry
        return {
            "id": e.id, "headword": e.headword, "status": e.status,
            "dialect": e.dialect.slug, "dialect_name": e.dialect.name,
        }


class WordRequestSerializer(serializers.ModelSerializer):
    dialect = serializers.CharField(source="dialect.slug", default=None, read_only=True)
    dialect_name = serializers.CharField(source="dialect.name", default=None, read_only=True)

    class Meta:
        model = WordRequest
        fields = ["id", "text", "dialect", "dialect_name", "count", "status", "last_requested_at", "created_at"]
        read_only_fields = ["id", "text", "count", "last_requested_at", "created_at"]
