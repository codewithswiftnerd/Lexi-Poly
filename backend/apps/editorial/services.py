"""The review pipeline.

submitted ──(2 reviewers approve)──▶ reviewed ──(2 editors approve)──▶ approved ──(Editor-in-Chief)──▶ published
    │                                    │                                                  │
    └──(3 rejections, or 1 month without enough approvals)──▶ archived ◀──(EIC rejects)────┘

Administrators can still publish or archive directly (see dictionary.services); that is how a
dialect with no reviewers or editors yet is run.
"""
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.accounts.notifications import notify_users, site_url
from apps.contributors.models import ContributorApplication
from apps.contributors.services import decide_application
from apps.dictionary import services as dictionary_services
from apps.dictionary.models import ArchiveEntry, EntryStatus, LexicalEntry, PartOfSpeech

from . import access
from .models import ApplicationReview, Decision, EditorialRole, EntryReview, EntryRevision

Role = EditorialRole.Role
Stage = EntryReview.Stage

EDITABLE_FIELDS = [
    "headword", "ipa", "part_of_speech", "definition_ms", "definition_en",
    "example_sentence", "example_ms", "example_en", "editor_notes",
]
TEXT_LIMITS = {
    "headword": 200, "ipa": 200, "part_of_speech": 20, "definition_ms": 4000, "definition_en": 4000,
    "example_sentence": 2000, "example_ms": 2000, "example_en": 2000, "editor_notes": 4000,
}


def approvals_required():
    return settings.EDITORIAL_APPROVALS_REQUIRED


def rejections_to_archive():
    return settings.EDITORIAL_REJECTIONS_TO_ARCHIVE


def window():
    return timedelta(days=settings.EDITORIAL_WINDOW_DAYS)


def stage_for(entry):
    if entry.status == EntryStatus.SUBMITTED:
        return Stage.REVIEWER
    if entry.status == EntryStatus.REVIEWED:
        return Stage.EDITOR
    return None


def deadline_for(entry):
    """When the current review window closes (None if the word is not waiting for votes)."""
    if stage_for(entry) is None:
        return None
    start = entry.stage_started_at or entry.submitted_at
    return start + window() if start else None


def check_decision(decision):
    if decision not in Decision.values:
        raise ValidationError({"decision": ["Decision must be 'approve' or 'reject'."]})


# ---------------------------------------------------------------- words

@transaction.atomic
def record_entry_decision(entry_id, user, decision, comment=""):
    """A reviewer or editor approves/rejects a word. Changing your mind before the stage ends is allowed."""
    check_decision(decision)
    entry = get_object_or_404(LexicalEntry.objects.select_for_update().select_related("dialect"), pk=entry_id)
    stage = stage_for(entry)
    if stage is None:
        raise ValidationError("This word is not waiting for a decision any more.")
    role = Role.REVIEWER if stage == Stage.REVIEWER else Role.EDITOR
    if not access.has_role_for(user, role, entry.dialect_id):
        raise PermissionDenied(f"You are not a {role} for this dialect.")
    if entry.contributor_id == user.id:
        raise PermissionDenied("You cannot decide on your own word.")

    EntryReview.objects.update_or_create(
        entry=entry, user=user, stage=stage, is_current=True,
        defaults={"decision": decision, "comment": str(comment or "")[:2000]},
    )
    _evaluate_entry(entry, user)
    return LexicalEntry.objects.get(pk=entry.pk)


def _evaluate_entry(entry, user):
    stage = stage_for(entry)
    votes = list(entry.reviews.filter(is_current=True, stage=stage))
    approvals = sum(1 for v in votes if v.decision == Decision.APPROVE)
    rejected = [v for v in votes if v.decision == Decision.REJECT]

    if len(rejected) >= rejections_to_archive():
        reasons = "; ".join(v.comment.strip() for v in rejected if v.comment.strip())
        notes = f"Rejected by {len(rejected)} {stage}s." + (f" Comments: {reasons}" if reasons else "")
        dictionary_services.archive(entry, user, ArchiveEntry.Reason.REJECTED, notes)
        return
    if approvals >= approvals_required():
        entry.status = EntryStatus.REVIEWED if stage == Stage.REVIEWER else EntryStatus.APPROVED
        entry.stage_started_at = timezone.now()
        entry.save(update_fields=["status", "stage_started_at", "updated_at"])
        _notify_next_stage(entry)


def _notify_next_stage(entry):
    if entry.status == EntryStatus.REVIEWED:
        role, subject, text = (
            Role.EDITOR, f"“{entry.headword}” is ready for the editors",
            f"{approvals_required()} reviewers accepted “{entry.headword}” ({entry.dialect.name}). It is now waiting for the editors.",
        )
    else:
        role, subject, text = (
            Role.EDITOR_IN_CHIEF, f"“{entry.headword}” is waiting for final approval",
            f"{approvals_required()} editors approved “{entry.headword}” ({entry.dialect.name}). It is now waiting for your final approval.",
        )
    people = [r.user for r in entry.dialect.editorial_roles.filter(role=role).select_related("user")]
    people = [u for u in people if u.pk != entry.contributor_id]
    notify_users(people, subject, f"Hello {{name}},\n\n{text}\n\n{site_url(f'/editorial/words/{entry.pk}')}")


def edit_entry(entry_id, user, data):
    """An editor changes a word's text. Only the first editor to touch a word may change it;
    after that only the Editor-in-Chief can. Every change is recorded and visible to all editors."""
    with transaction.atomic():
        entry = get_object_or_404(LexicalEntry.objects.select_for_update().select_related("dialect"), pk=entry_id)
        is_chief = access.has_role_for(user, Role.EDITOR_IN_CHIEF, entry.dialect_id)
        is_editor = access.has_role_for(user, Role.EDITOR, entry.dialect_id)
        if not (is_chief or is_editor):
            raise PermissionDenied("You are not an editor for this dialect.")
        allowed = {EntryStatus.REVIEWED, EntryStatus.APPROVED} if is_chief else {EntryStatus.REVIEWED}
        if entry.status not in allowed:
            raise PermissionDenied(
                "This word can no longer be changed by you."
                if entry.status in (EntryStatus.APPROVED,) else "This word is not open for editing."
            )
        if not is_chief and entry.revisions.exclude(editor=user).exists():
            raise PermissionDenied(
                "Another editor has already changed this word. Only the Editor-in-Chief can change it now. "
                "Add a comment to your decision if you disagree."
            )

        changes = {}
        for field in EDITABLE_FIELDS:
            if field not in data:
                continue
            value = " ".join(str(data[field] or "").split()) if field in ("headword", "ipa", "part_of_speech") \
                else str(data[field] or "").strip()
            if len(value) > TEXT_LIMITS[field]:
                raise ValidationError({field: [f"Too long (maximum {TEXT_LIMITS[field]} characters)."]})
            if field == "headword" and not value:
                raise ValidationError({"headword": ["Headword is required."]})
            if field == "part_of_speech" and value and value not in PartOfSpeech.values:
                raise ValidationError({"part_of_speech": ["Unknown part of speech."]})
            old = getattr(entry, field)
            if old != value:
                changes[field] = [old, value]
                setattr(entry, field, value)
        if changes:
            entry.last_edited_by = user
            entry.save()
            EntryRevision.objects.create(entry=entry, editor=user, changes=changes)
        return LexicalEntry.objects.get(pk=entry.pk)


@transaction.atomic
def chief_final_decision(entry_id, user, decision, notes=""):
    """The Editor-in-Chief publishes or rejects a word that two editors approved."""
    check_decision(decision)
    entry = get_object_or_404(LexicalEntry.objects.select_for_update().select_related("dialect"), pk=entry_id)
    if not access.has_role_for(user, Role.EDITOR_IN_CHIEF, entry.dialect_id):
        raise PermissionDenied("Only the Editor-in-Chief of this dialect can give final approval.")
    if entry.status != EntryStatus.APPROVED:
        raise ValidationError("This word is not waiting for final approval.")
    if decision == Decision.APPROVE:
        dictionary_services.publish(entry, user)
    else:
        dictionary_services.archive(entry, user, ArchiveEntry.Reason.REJECTED, notes or "Rejected at final approval.")
    return LexicalEntry.objects.get(pk=entry.pk)


@transaction.atomic
def chief_restore(entry_id, user):
    entry = get_object_or_404(LexicalEntry.objects.select_for_update().select_related("dialect"), pk=entry_id)
    if not access.has_role_for(user, Role.EDITOR_IN_CHIEF, entry.dialect_id):
        raise PermissionDenied("Only the Editor-in-Chief can restore archived words.")
    dictionary_services.restore(entry, user, EntryStatus.SUBMITTED)
    return LexicalEntry.objects.get(pk=entry.pk)


# ---------------------------------------------------------------- applications

def application_votes(application):
    votes = list(application.editor_reviews.all())
    approvals = sum(1 for v in votes if v.decision == Decision.APPROVE)
    rejections = sum(1 for v in votes if v.decision == Decision.REJECT)
    return approvals, rejections


def application_stage(application):
    if application.status != ContributorApplication.Status.PENDING:
        return "decided"
    approvals, _ = application_votes(application)
    return "awaiting_chief" if approvals >= approvals_required() else "awaiting_editors"


def application_deadline(application):
    if application.status != ContributorApplication.Status.PENDING:
        return None
    return application.created_at + window()


@transaction.atomic
def record_application_decision(application_id, user, decision, comment=""):
    check_decision(decision)
    application = get_object_or_404(ContributorApplication.objects.select_for_update(), pk=application_id)
    if application.status != ContributorApplication.Status.PENDING:
        raise ValidationError("This application has already been decided.")
    if not access.has_role_for(user, Role.EDITOR, application.dialect_id):
        raise PermissionDenied("You are not an editor for this dialect.")
    if application.user_id == user.id:
        raise PermissionDenied("You cannot decide on your own application.")
    ApplicationReview.objects.update_or_create(
        application=application, user=user,
        defaults={"decision": decision, "comment": str(comment or "")[:2000]},
    )
    approvals, rejections = application_votes(application)
    if rejections >= rejections_to_archive():
        decide_application(application, user, "reject", f"Rejected by {rejections} editors.")
    return ContributorApplication.objects.get(pk=application.pk)


@transaction.atomic
def chief_application_decision(application_id, user, decision, notes=""):
    check_decision(decision)
    application = get_object_or_404(ContributorApplication.objects.select_for_update(), pk=application_id)
    if not access.has_role_for(user, Role.EDITOR_IN_CHIEF, application.dialect_id):
        raise PermissionDenied("Only the Editor-in-Chief of this dialect can give final approval.")
    if application.status != ContributorApplication.Status.PENDING:
        raise ValidationError("This application has already been decided.")
    if decision == Decision.APPROVE and application_stage(application) != "awaiting_chief":
        raise ValidationError(
            f"At least {approvals_required()} editors must approve before the Editor-in-Chief can accept it."
        )
    decide_application(application, user, decision, notes)
    return ContributorApplication.objects.get(pk=application.pk)


# ---------------------------------------------------------------- deadlines

def process_deadlines(now=None):
    """Archive words, and reject applications, that nobody decided on within the window.

    Only dialects that actually have the relevant reviewers/editors appointed are touched, so a
    dialect that the administrators run alone never expires. Words waiting for the
    Editor-in-Chief are left alone.
    """
    now = now or timezone.now()
    cutoff = now - window()
    result = {"archived_words": 0, "rejected_applications": 0}

    for status, role in ((EntryStatus.SUBMITTED, Role.REVIEWER), (EntryStatus.REVIEWED, Role.EDITOR)):
        staffed = set(EditorialRole.objects.filter(role=role).values_list("dialect_id", flat=True))
        if not staffed:
            continue
        for entry in LexicalEntry.objects.filter(status=status, dialect_id__in=staffed).select_related("dialect"):
            start = entry.stage_started_at or entry.submitted_at or entry.updated_at
            if start and start < cutoff:
                try:
                    dictionary_services.archive(
                        entry, None, ArchiveEntry.Reason.EXPIRED,
                        f"Not enough approvals within {settings.EDITORIAL_WINDOW_DAYS} days.",
                    )
                    result["archived_words"] += 1
                except ValidationError:
                    continue

    staffed = set(EditorialRole.objects.filter(role=Role.EDITOR).values_list("dialect_id", flat=True))
    if staffed:
        pending = ContributorApplication.objects.filter(
            status=ContributorApplication.Status.PENDING, dialect_id__in=staffed, created_at__lt=cutoff
        ).prefetch_related("editor_reviews")
        for application in pending:
            if application_stage(application) == "awaiting_chief":
                continue
            decide_application(
                application, None, "reject",
                f"No decision from the editors within {settings.EDITORIAL_WINDOW_DAYS} days. You may apply again.",
            )
            result["rejected_applications"] += 1
    return result
