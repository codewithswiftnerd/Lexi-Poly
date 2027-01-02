from rest_framework.permissions import BasePermission


class IsPlatformAdmin(BasePermission):
    """Allows access only to active staff/superusers. Checked on every admin API."""

    message = "Administrator access is required."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_platform_admin)


class IsApprovedContributor(BasePermission):
    message = "Your contributor application must be approved before you can use the workspace."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_approved_contributor)
