"""Contributor application decisions, shared by the administrator and the editorial board."""
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import UserProfile
from apps.accounts.notifications import notify_users, site_url

from .models import ContributorApplication


@transaction.atomic
def decide_application(application, user, decision, notes=""):
    """Finalise a pending application. `decision` is "approve" or "reject".

    `user` is the administrator or Editor-in-Chief who made the final call (None for the
    automatic expiry of an application nobody answered).
    """
    if application.status != ContributorApplication.Status.PENDING:
        raise ValueError("This application has already been decided.")
    application.status = (
        ContributorApplication.Status.APPROVED if decision == "approve" else ContributorApplication.Status.REJECTED
    )
    application.admin_notes = str(notes or "")[:4000]
    application.reviewed_by = user
    application.reviewed_at = timezone.now()
    application.save()

    if decision == "approve":
        profile = application.user.profile
        if profile.role == UserProfile.Role.MEMBER:
            profile.role = UserProfile.Role.CONTRIBUTOR
            profile.save(update_fields=["role", "updated_at"])
        notify_users(
            [application.user],
            f"You can now add words for {application.dialect.name}",
            f"Hello {{name}},\n\nYour application to contribute to {application.dialect.name} has been approved. "
            f"You can start adding words from your workspace:\n\n{site_url('/workspace')}\n\nThank you.",
        )
    else:
        note = f"\n\nNote from the editors: {application.admin_notes}" if application.admin_notes else ""
        notify_users(
            [application.user],
            "About your application to contribute",
            f"Hello {{name}},\n\nYour application to contribute to {application.dialect.name} was not approved "
            f"this time.{note}\n\nThank you for your interest.",
        )
    return application
