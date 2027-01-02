import logging

from django.contrib.auth import update_session_auth_hash
from django.db import transaction
from django.db.models import Q
from rest_framework import generics, permissions, status
from rest_framework.authtoken.models import Token
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .models import User, UserProfile
from .permissions import IsPlatformAdmin
from .serializers import (
    AdminUserSerializer,
    ChangePasswordSerializer,
    LoginSerializer,
    RegisterSerializer,
    UpdateMeSerializer,
    UserSerializer,
)

logger = logging.getLogger(__name__)


def _auth_payload(user):
    token, _ = Token.objects.get_or_create(user=user)
    return {"token": token.key, "user": UserSerializer(user).data}


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(_auth_payload(user), status=status.HTTP_201_CREATED)


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        return Response(_auth_payload(user))


class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        Token.objects.filter(user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        serializer = UpdateMeSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.update(request.user, serializer.validated_data)
        return Response(UserSerializer(request.user).data)


class ChangePasswordView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = request.user
        user.set_password(serializer.validated_data["new_password"])
        user.save()
        update_session_auth_hash(request, user)
        # Rotate the token so other sessions are signed out.
        Token.objects.filter(user=user).delete()
        return Response(_auth_payload(user))


# ---- Admin ----

class AdminUserListView(generics.ListAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = AdminUserSerializer

    def get_queryset(self):
        qs = User.objects.select_related("profile").prefetch_related("contributor_applications", "editorial_roles__dialect")
        q = self.request.query_params.get("q", "").strip()
        if q:
            qs = qs.filter(Q(email__icontains=q) | Q(first_name__icontains=q) | Q(last_name__icontains=q))
        role = self.request.query_params.get("role")
        if role in UserProfile.Role.values:
            qs = qs.filter(profile__role=role)
        return qs


class AdminUserDetailView(APIView):
    """Activate or deactivate an account, revoke contributor status, or make someone an administrator.

    Only owners (superusers, created with `createsuperuser`) decide who is an administrator or change
    an administrator's account. Owners themselves cannot be changed here, so nobody can be locked out.
    """

    permission_classes = [IsPlatformAdmin]

    @transaction.atomic
    def patch(self, request, pk):
        user = generics.get_object_or_404(User.objects.select_for_update(), pk=pk)
        if user == request.user:
            return Response({"detail": "You cannot change your own account here."}, status=400)
        for field in ("is_admin", "is_active"):
            if field in request.data and not isinstance(request.data[field], bool):
                return Response({field: ["Must be true or false."]}, status=400)
        if user.is_superuser:
            return Response({"detail": "An owner's account cannot be changed here."}, status=403)
        if ("is_admin" in request.data or user.is_staff) and not request.user.is_superuser:
            return Response({"detail": "Only an owner can change administrators."}, status=403)

        if "is_active" in request.data:
            user.is_active = request.data["is_active"]
            user.save(update_fields=["is_active"])
            if not user.is_active:
                Token.objects.filter(user=user).delete()
        if "is_admin" in request.data and request.data["is_admin"] != user.is_staff:
            make_admin = request.data["is_admin"]
            if make_admin and not user.is_active:
                return Response({"detail": "Reactivate this account first."}, status=400)
            user.is_staff = make_admin
            user.save(update_fields=["is_staff"])
            if make_admin:
                role = UserProfile.Role.ADMIN
            elif user.contributor_applications.filter(status="approved").exists():
                role = UserProfile.Role.CONTRIBUTOR  # back to what they were before
            else:
                role = UserProfile.Role.MEMBER
            self._set_role(user, role)
            logger.info("User %s %s administrator by %s", user.pk, "made" if make_admin else "removed as", request.user.pk)
        role = request.data.get("role")
        if role in (UserProfile.Role.MEMBER, UserProfile.Role.CONTRIBUTOR) and not user.is_staff:
            self._set_role(user, role)
        return Response(AdminUserSerializer(user).data)

    @staticmethod
    def _set_role(user, role):
        user.profile.role = role
        user.profile.save(update_fields=["role", "updated_at"])
