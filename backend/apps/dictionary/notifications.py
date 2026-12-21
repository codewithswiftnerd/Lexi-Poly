"""Emails about words. Called from services.py after the change itself is made."""
from apps.accounts.notifications import notify_users, site_url


def _own_action(entry, acting_user):
    return acting_user is not None and entry.contributor_id == acting_user.id


def published(entry, acting_user=None):
    if entry.contributor is None or _own_action(entry, acting_user):
        return
    link = site_url(f"/dictionary/{entry.dialect.slug}/{entry.slug}")
    notify_users(
        [entry.contributor],
        f"Your word “{entry.headword}” is now in the dictionary",
        f"Hello {{name}},\n\nYour word “{entry.headword}” has been checked and published in the "
        f"{entry.dialect.name} dictionary, with your name as its contributor.\n\n{link}\n\n"
        "Thank you for helping to keep the language alive.",
    )


def not_accepted(entry, acting_user=None):
    """The word was archived while still being checked (rejected, or nobody decided in time)."""
    if entry.contributor is None or _own_action(entry, acting_user):
        return
    notify_users(
        [entry.contributor],
        f"About your word “{entry.headword}”",
        f"Hello {{name}},\n\nThe editors could not publish your word “{entry.headword}” "
        f"({entry.dialect.name}) for now.\n\nIt has not been deleted. It is kept in the archive, and an editor "
        "may contact you to check it, because some words are only remembered by a few elders. "
        f"You can keep adding other words from your workspace:\n\n{site_url('/workspace')}\n\n"
        "Thank you for your contribution.",
    )


def new_words_for_reviewers(submission, entries):
    """Tell the reviewers of each dialect that new words are waiting."""
    by_dialect = {}
    for entry in entries:
        by_dialect.setdefault(entry.dialect, []).append(entry)
    for dialect, words in by_dialect.items():
        reviewers = [r.user for r in dialect.editorial_roles.filter(role="reviewer").select_related("user")]
        reviewers = [u for u in reviewers if u.pk != submission.contributor_id]
        count = len(words)
        notify_users(
            reviewers,
            f"{count} new {'word' if count == 1 else 'words'} to review ({dialect.name})",
            f"Hello {{name}},\n\n{count} new {'word was' if count == 1 else 'words were'} submitted for "
            f"{dialect.name} and {'is' if count == 1 else 'are'} waiting for reviewers.\n\n{site_url('/review')}",
        )
