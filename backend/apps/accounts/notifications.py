"""Plain email notices. Sending never blocks or breaks the action that caused it."""
import logging

from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction

logger = logging.getLogger(__name__)

FOOTER = "\n\n— Pikamus\nYou get this email because of your part in the Pikamus dictionary project."


def site_url(path=""):
    return settings.SITE_URL.rstrip("/") + path


def notify_users(users, subject, body):
    """Email each user once, after the current database transaction commits.

    `body` may start with "Hello {name}," — the first {name} becomes the person's first name.
    Inactive accounts and accounts without an email address are skipped. Failures are logged.
    """
    seen, recipients = set(), []
    for user in users:
        if user is None or not user.is_active or not user.email or user.pk in seen:
            continue
        seen.add(user.pk)
        recipients.append((user.first_name, user.email))
    if not recipients:
        return

    def send():
        for first_name, email in recipients:
            text = body.replace("{name}", first_name or "there", 1) + FOOTER
            try:
                send_mail(subject, text, settings.DEFAULT_FROM_EMAIL, [email])
            except Exception:  # a mail server problem must never undo or hide the real action
                logger.exception("Could not send an email to %s", email)

    transaction.on_commit(send)
