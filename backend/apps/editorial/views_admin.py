from django.contrib.auth import get_user_model
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from apps.accounts.permissions import IsPlatformAdmin

from .models import EditorialRole
from .serializers import EditorialRoleSerializer


class RoleListCreateView(generics.ListCreateAPIView):
    """Administrators appoint reviewers, editors and Editors-in-Chief, one dialect at a time."""

    permission_classes = [IsPlatformAdmin]
    serializer_class = EditorialRoleSerializer
    pagination_class = None

    def get_queryset(self):
        qs = EditorialRole.objects.select_related("user", "dialect")
        p = self.request.query_params
        if p.get("role") in EditorialRole.Role.values:
            qs = qs.filter(role=p["role"])
        if p.get("dialect"):
            qs = qs.filter(dialect__slug=p["dialect"])
        return qs

    def create(self, request, *args, **kwargs):
        User = get_user_model()
        email = str(request.data.get("email", "")).strip().lower()
        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user is None:
            raise ValidationError({"email": ["No active account has this email address. Ask them to sign up first."]})
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        dialect = serializer.validated_data["dialect"]
        role = serializer.validated_data["role"]
        if EditorialRole.objects.filter(user=user, role=role, dialect=dialect).exists():
            raise ValidationError("This person already has that role for this dialect.")
        instance = serializer.save(user=user, assigned_by=request.user)
        return Response(self.get_serializer(instance).data, status=status.HTTP_201_CREATED)


class RoleDeleteView(generics.DestroyAPIView):
    permission_classes = [IsPlatformAdmin]
    queryset = EditorialRole.objects.all()
