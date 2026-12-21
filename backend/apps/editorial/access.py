"""Who may do what, per dialect. Administrators manage roles but do not vote as reviewers/editors."""
from .models import EditorialRole

Role = EditorialRole.Role


def dialect_ids(user, *roles):
    if not user or not user.is_authenticated or not user.is_active:
        return set()
    return set(
        EditorialRole.objects.filter(user=user, role__in=roles).values_list("dialect_id", flat=True)
    )


def has_any_role(user, *roles):
    if not user or not user.is_authenticated or not user.is_active:
        return False
    return EditorialRole.objects.filter(user=user, role__in=roles).exists()


def has_role_for(user, role, dialect_id):
    return dialect_id in dialect_ids(user, role)
