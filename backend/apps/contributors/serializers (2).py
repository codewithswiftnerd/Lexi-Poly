from django.db import transaction
from rest_framework import serializers

from apps.accounts.notifications import notify_users, site_url
from apps.languages.models import Dialect

from .models import ContributorApplication, ContributorHelper

MAX_HELPERS = 3


class HelperSerializer(serializers.ModelSerializer):
    relationship_display = serializers.CharField(source="get_relationship_display", read_only=True)

    class Meta:
        model = ContributorHelper
        fields = ["id", "full_name", "age", "relationship", "relationship_display", "phone_number", "email"]


class ApplicationSerializer(serializers.ModelSerializer):
    helpers = HelperSerializer(many=True, required=False)
    dialect = serializers.SlugRelatedField(slug_field="slug", queryset=Dialect.objects.filter(is_active=True))
    dialect_name = serializers.CharField(source="dialect.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = ContributorApplication
        fields = [
            "id", "full_name", "age", "phone_number", "email", "village", "district", "state",
            "dialect", "dialect_name", "reason", "helpers", "status", "status_display",
            "admin_notes", "reviewed_at", "created_at", "updated_at",
        ]
        read_only_fields = ["status", "admin_notes", "reviewed_at", "created_at", "updated_at"]

    def validate_reason(self, value):
        if len(value.strip()) < 20:
            raise serializers.ValidationError("Please describe your eligibility in at least 20 characters.")
        return value.strip()

    def validate_helpers(self, value):
        if len(value) > MAX_HELPERS:
            raise serializers.ValidationError(f"You can list at most {MAX_HELPERS} helpers.")
        return value

    def validate(self, attrs):
        user = self.context["request"].user
        dialect = attrs.get("dialect")
        if ContributorApplication.objects.filter(
            user=user, dialect=dialect, status=ContributorApplication.Status.PENDING
        ).exists():
            raise serializers.ValidationError("You already have a pending application for this dialect.")
        if ContributorApplication.objects.filter(
            user=user, dialect=dialect, status=ContributorApplication.Status.APPROVED
        ).exists():
            raise serializers.ValidationError("You are already an approved contributor for this dialect.")
        return attrs

    @transaction.atomic
    def create(self, validated):
        helpers = validated.pop("helpers", [])
        application = ContributorApplication.objects.create(user=self.context["request"].user, **validated)
        for helper in helpers:
            ContributorHelper.objects.create(application=application, **helper)
        editors = [r.user for r in application.dialect.editorial_roles.filter(role="editor").select_related("user")]
        notify_users(
            editors,
            f"New application to contribute to {application.dialect.name}",
            f"Hello {{name}},\n\n{application.full_name} has applied to contribute to {application.dialect.name}.\n\n"
            f"{site_url('/editorial/applications')}",
        )
        return application


class AdminApplicationSerializer(ApplicationSerializer):
    applicant_email = serializers.EmailField(source="user.email", read_only=True)
    applicant_id = serializers.IntegerField(source="user.id", read_only=True)
    reviewed_by_name = serializers.SerializerMethodField()

    class Meta(ApplicationSerializer.Meta):
        fields = ApplicationSerializer.Meta.fields + ["applicant_email", "applicant_id", "reviewed_by_name"]

    def get_reviewed_by_name(self, obj):
        return obj.reviewed_by.full_name if obj.reviewed_by else None
