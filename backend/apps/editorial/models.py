from django.conf import settings
from django.db import models

from apps.accounts.models import TimeStampedModel
from apps.contributors.models import ContributorApplication
from apps.dictionary.models import LexicalEntry
from apps.languages.models import Dialect


class EditorialRole(TimeStampedModel):
    """A reviewer / editor / Editor-in-Chief appointment for one dialect.

    Roles are separate from UserProfile.role so one person can be a contributor and also hold
    editorial roles, and can be appointed for several dialects. Only administrators appoint.
    """

    class Role(models.TextChoices):
        REVIEWER = "reviewer", "Reviewer"
        EDITOR = "editor", "Editor"
        EDITOR_IN_CHIEF = "editor_in_chief", "Editor-in-Chief"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="editorial_roles")
    role = models.CharField(max_length=20, choices=Role.choices, db_index=True)
    dialect = models.ForeignKey(Dialect, on_delete=models.CASCADE, related_name="editorial_roles")
    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        ordering = ["dialect__name", "role", "user__first_name"]
        constraints = [
            models.UniqueConstraint(fields=["user", "role", "dialect"], name="uniq_editorial_role_per_dialect"),
        ]

    def __str__(self):
        return f"{self.user} · {self.get_role_display()} · {self.dialect}"


class Decision(models.TextChoices):
    APPROVE = "approve", "Approve"
    REJECT = "reject", "Reject"


class EntryReview(TimeStampedModel):
    """One reviewer's (or editor's) decision on one word at one stage."""

    class Stage(models.TextChoices):
        REVIEWER = "reviewer", "Reviewer"
        EDITOR = "editor", "Editor"

    entry = models.ForeignKey(LexicalEntry, on_delete=models.CASCADE, related_name="reviews")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    stage = models.CharField(max_length=10, choices=Stage.choices)
    decision = models.CharField(max_length=10, choices=Decision.choices)
    comment = models.TextField(blank=True, max_length=2000)
    # Set to False when a word is restored from the archive, so it is reviewed afresh.
    is_current = models.BooleanField(default=True, db_index=True)

    class Meta:
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["entry", "user", "stage"],
                condition=models.Q(is_current=True),
                name="uniq_current_review_per_user_stage",
            ),
        ]

    def __str__(self):
        return f"{self.user} {self.decision} {self.entry} ({self.stage})"


class EntryRevision(TimeStampedModel):
    """A visible record of what an editor changed: {"field": [before, after]}."""

    entry = models.ForeignKey(LexicalEntry, on_delete=models.CASCADE, related_name="revisions")
    editor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    changes = models.JSONField(default=dict)

    class Meta:
        ordering = ["created_at"]

    def __str__(self):
        return f"Revision of {self.entry} by {self.editor}"


class ApplicationReview(TimeStampedModel):
    """An editor's vote on a Be a Contributor application."""

    application = models.ForeignKey(ContributorApplication, on_delete=models.CASCADE, related_name="editor_reviews")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    decision = models.CharField(max_length=10, choices=Decision.choices)
    comment = models.TextField(blank=True, max_length=2000)

    class Meta:
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(fields=["application", "user"], name="uniq_application_review_per_user"),
        ]

    def __str__(self):
        return f"{self.user} {self.decision} {self.application}"
