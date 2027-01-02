from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator, RegexValidator
from django.db import models

from apps.accounts.models import TimeStampedModel
from apps.languages.models import Dialect

phone_validator = RegexValidator(
    r"^\+?[0-9 ()\-]{7,20}$", "Enter a valid phone number (digits, spaces, +, - and brackets only)."
)


class ContributorApplication(TimeStampedModel):
    """Phase 1: approval is a single administrator decision.

    Phase 2 reviewer/editor workflows can hang additional review records off
    this model without changing its shape.
    """

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="contributor_applications")
    full_name = models.CharField(max_length=200)
    age = models.PositiveSmallIntegerField(validators=[MinValueValidator(5), MaxValueValidator(120)])
    phone_number = models.CharField(max_length=32, validators=[phone_validator])
    email = models.EmailField()
    village = models.CharField("village of origin", max_length=160)
    district = models.CharField("district/division", max_length=160)
    state = models.CharField(max_length=120)
    dialect = models.ForeignKey(Dialect, on_delete=models.PROTECT, related_name="contributor_applications")
    reason = models.TextField("reason for eligibility", max_length=4000)

    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING, db_index=True)
    admin_notes = models.TextField(blank=True, max_length=4000)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="reviewed_applications"
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["status", "created_at"], name="contrib_app_status_created_idx")]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "dialect"],
                condition=models.Q(status="pending"),
                name="uniq_pending_application_per_user_dialect",
            ),
        ]

    def __str__(self):
        return f"{self.full_name} → {self.dialect} ({self.status})"


class ContributorHelper(TimeStampedModel):
    """A person who assists the original contributor (often a younger relative)."""

    class Relationship(models.TextChoices):
        CHILD = "child", "Child"
        GRANDCHILD = "grandchild", "Grandchild"
        GREAT_GRANDCHILD = "great_grandchild", "Great-grandchild"
        GENERAL_HELPER = "general_helper", "General helper"

    application = models.ForeignKey(ContributorApplication, on_delete=models.CASCADE, related_name="helpers")
    full_name = models.CharField(max_length=200)
    age = models.PositiveSmallIntegerField(validators=[MinValueValidator(5), MaxValueValidator(120)])
    relationship = models.CharField(max_length=24, choices=Relationship.choices)
    phone_number = models.CharField(max_length=32, validators=[phone_validator])
    email = models.EmailField(blank=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self):
        return f"{self.full_name} ({self.get_relationship_display()})"
