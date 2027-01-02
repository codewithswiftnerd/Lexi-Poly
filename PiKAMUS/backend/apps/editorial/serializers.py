from rest_framework import serializers

from apps.contributors.serializers import AdminApplicationSerializer
from apps.dictionary.models import EntryStatus, LexicalEntry
from apps.dictionary.serializers import (
    AudioSerializer,
    ImageSerializer,
    contributor_info,
)
from apps.languages.models import Dialect

from . import access, services
from .models import EditorialRole

Role = EditorialRole.Role
Stage = services.Stage


def _user_name(user):
    return user.full_name if user else "Former member"


class EditorialEntryListSerializer(serializers.ModelSerializer):
    """Light row for queues. Expects reviews/revisions prefetched."""

    dialect = serializers.CharField(source="dialect.slug", read_only=True)
    dialect_name = serializers.CharField(source="dialect.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    deadline = serializers.SerializerMethodField()
    approvals = serializers.SerializerMethodField()
    rejections = serializers.SerializerMethodField()
    my_decision = serializers.SerializerMethodField()
    edited = serializers.SerializerMethodField()
    approvals_required = serializers.SerializerMethodField()
    rejections_to_archive = serializers.SerializerMethodField()

    class Meta:
        model = LexicalEntry
        fields = [
            "id", "headword", "dialect", "dialect_name", "definition_en", "status", "status_display",
            "submitted_at", "stage_started_at", "deadline", "approvals", "rejections", "my_decision", "edited",
            "approvals_required", "rejections_to_archive",
        ]

    def get_approvals_required(self, obj):
        return services.approvals_required()

    def get_rejections_to_archive(self, obj):
        return services.rejections_to_archive()

    def _votes(self, obj):
        stage = services.stage_for(obj)
        return [v for v in obj.reviews.all() if v.is_current and v.stage == stage] if stage else []

    def get_deadline(self, obj):
        d = services.deadline_for(obj)
        return d.isoformat() if d else None

    def get_approvals(self, obj):
        return sum(1 for v in self._votes(obj) if v.decision == "approve")

    def get_rejections(self, obj):
        return sum(1 for v in self._votes(obj) if v.decision == "reject")

    def get_my_decision(self, obj):
        user = self.context["request"].user
        mine = next((v for v in self._votes(obj) if v.user_id == user.id), None)
        return mine.decision if mine else None

    def get_edited(self, obj):
        return len(obj.revisions.all()) > 0


class EditorialEntryDetailSerializer(EditorialEntryListSerializer):
    """Everything a reviewer needs to judge a word. Contact details are never included."""

    images = ImageSerializer(many=True, read_only=True)
    audio = AudioSerializer(many=True, read_only=True)
    part_of_speech_display = serializers.CharField(source="get_part_of_speech_display", read_only=True)
    contributor_credit = serializers.SerializerMethodField()
    my_comment = serializers.SerializerMethodField()
    reviews = serializers.SerializerMethodField()
    revisions = serializers.SerializerMethodField()
    permissions = serializers.SerializerMethodField()

    class Meta(EditorialEntryListSerializer.Meta):
        fields = EditorialEntryListSerializer.Meta.fields + [
            "ipa", "part_of_speech", "part_of_speech_display", "definition_ms", "example_sentence",
            "example_ms", "example_en", "editor_notes", "images", "audio", "contributor_credit",
            "my_comment", "reviews", "revisions", "permissions", "created_at", "updated_at",
        ]

    def get_contributor_credit(self, obj):
        return contributor_info(obj)

    def get_my_comment(self, obj):
        user = self.context["request"].user
        mine = next((v for v in self._votes(obj) if v.user_id == user.id), None)
        return mine.comment if mine else ""

    def _is_editor_side(self, obj):
        user = self.context["request"].user
        return access.has_any_role(user, Role.EDITOR, Role.EDITOR_IN_CHIEF)

    def get_reviews(self, obj):
        # Editors see every vote and comment (the process is meant to be transparent);
        # reviewers only see their own, so they do not influence one another.
        if not self._is_editor_side(obj):
            return []
        return [
            {
                "id": v.id, "stage": v.stage, "decision": v.decision, "comment": v.comment,
                "user_name": _user_name(v.user), "created_at": v.created_at, "current": v.is_current,
            }
            for v in obj.reviews.all()
        ]

    def get_revisions(self, obj):
        return [
            {"id": r.id, "editor_name": _user_name(r.editor), "changes": r.changes, "created_at": r.created_at}
            for r in obj.revisions.all()
        ]

    def get_permissions(self, obj):
        user = self.context["request"].user
        stage = services.stage_for(obj)
        is_chief = access.has_role_for(user, Role.EDITOR_IN_CHIEF, obj.dialect_id)
        is_editor = access.has_role_for(user, Role.EDITOR, obj.dialect_id)
        is_reviewer = access.has_role_for(user, Role.REVIEWER, obj.dialect_id)
        own = obj.contributor_id == user.id
        other_editor_changed = obj.revisions.exclude(editor=user).exists() if obj.pk else False
        return {
            "can_decide": (
                not own and (
                    (stage == Stage.REVIEWER and is_reviewer) or (stage == Stage.EDITOR and is_editor)
                )
            ),
            "can_edit": (
                (is_chief and obj.status in (EntryStatus.REVIEWED, EntryStatus.APPROVED))
                or (is_editor and obj.status == EntryStatus.REVIEWED and not other_editor_changed)
            ),
            "can_finalise": is_chief and obj.status == EntryStatus.APPROVED,
            "can_restore": is_chief and obj.status == EntryStatus.ARCHIVED,
        }


class EditorialApplicationSerializer(AdminApplicationSerializer):
    stage = serializers.SerializerMethodField()
    deadline = serializers.SerializerMethodField()
    approvals = serializers.SerializerMethodField()
    rejections = serializers.SerializerMethodField()
    my_decision = serializers.SerializerMethodField()
    votes = serializers.SerializerMethodField()
    dialect_slug = serializers.CharField(source="dialect.slug", read_only=True)
    approvals_required = serializers.SerializerMethodField()
    rejections_to_archive = serializers.SerializerMethodField()

    class Meta(AdminApplicationSerializer.Meta):
        fields = AdminApplicationSerializer.Meta.fields + [
            "stage", "deadline", "approvals", "rejections", "my_decision", "votes", "dialect_slug",
            "approvals_required", "rejections_to_archive",
        ]

    def get_approvals_required(self, obj):
        return services.approvals_required()

    def get_rejections_to_archive(self, obj):
        return services.rejections_to_archive()

    def get_stage(self, obj):
        return services.application_stage(obj)

    def get_deadline(self, obj):
        d = services.application_deadline(obj)
        return d.isoformat() if d else None

    def get_approvals(self, obj):
        return services.application_votes(obj)[0]

    def get_rejections(self, obj):
        return services.application_votes(obj)[1]

    def get_my_decision(self, obj):
        user = self.context["request"].user
        mine = next((v for v in obj.editor_reviews.all() if v.user_id == user.id), None)
        return mine.decision if mine else None

    def get_votes(self, obj):
        return [
            {"decision": v.decision, "comment": v.comment, "user_name": _user_name(v.user), "created_at": v.created_at}
            for v in obj.editor_reviews.all()
        ]


class EditorialRoleSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    user_name = serializers.CharField(source="user.full_name", read_only=True)
    user_email = serializers.EmailField(source="user.email", read_only=True)
    role_display = serializers.CharField(source="get_role_display", read_only=True)
    dialect = serializers.SlugRelatedField(slug_field="slug", queryset=Dialect.objects.all())
    dialect_name = serializers.CharField(source="dialect.name", read_only=True)

    class Meta:
        model = EditorialRole
        fields = [
            "id", "user_id", "user_name", "user_email", "role", "role_display",
            "dialect", "dialect_name", "created_at",
        ]
        read_only_fields = ["created_at"]
        validators = []  # duplicates are checked in the view (the user comes from the email address)
