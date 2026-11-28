from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import UserProfile
from apps.accounts.permissions import IsPlatformAdmin

from .models import ContributorApplication
from .serializers import AdminApplicationSerializer, ApplicationSerializer


class MyApplicationsView(generics.ListCreateAPIView):
    """Signed-in users apply here and see their own applications."""

    permission_classes = [permissions.IsAuthenticated]
    serializer_class = ApplicationSerializer
    pagination_class = None

    def get_queryset(self):
        return (
            ContributorApplication.objects.filter(user=self.request.user)
            .select_related("dialect")
            .prefetch_related("helpers")
        )


class MyContributionDialectsView(APIView):
    """Dialects the current user may add entries to."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from apps.languages.models import Dialect
        from apps.languages.serializers import DialectSerializer

        qs = Dialect.objects.filter(is_active=True).select_related("cluster")
        if not request.user.is_platform_admin:
            qs = qs.filter(
                contributor_applications__user=request.user,
                contributor_applications__status=ContributorApplication.Status.APPROVED,
            ).distinct()
        return Response(DialectSerializer(qs, many=True).data)


# ---- Admin ----

class AdminApplicationListView(generics.ListAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = AdminApplicationSerializer

    def get_queryset(self):
        qs = ContributorApplication.objects.select_related("dialect", "user", "reviewed_by").prefetch_related("helpers")
        status_filter = self.request.query_params.get("status")
        if status_filter in ContributorApplication.Status.values:
            qs = qs.filter(status=status_filter)
        q = self.request.query_params.get("q", "").strip()
        if q:
            qs = qs.filter(Q(full_name__icontains=q) | Q(email__icontains=q) | Q(village__icontains=q))
        return qs


class AdminApplicationDetailView(generics.RetrieveAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = AdminApplicationSerializer
    queryset = ContributorApplication.objects.select_related("dialect", "user", "reviewed_by").prefetch_related("helpers")


class AdminApplicationDecisionView(APIView):
    """POST {"decision": "approve"|"reject", "notes": "..."}"""

    permission_classes = [IsPlatformAdmin]

    @transaction.atomic
    def post(self, request, pk):
        application = get_object_or_404(ContributorApplication.objects.select_for_update(), pk=pk)
        decision = request.data.get("decision")
        if decision not in ("approve", "reject"):
            return Response({"detail": "Decision must be 'approve' or 'reject'."}, status=status.HTTP_400_BAD_REQUEST)
        if application.status != ContributorApplication.Status.PENDING:
            return Response({"detail": "This application has already been decided."}, status=status.HTTP_409_CONFLICT)

        application.status = (
            ContributorApplication.Status.APPROVED if decision == "approve" else ContributorApplication.Status.REJECTED
        )
        application.admin_notes = str(request.data.get("notes", ""))[:4000]
        application.reviewed_by = request.user
        application.reviewed_at = timezone.now()
        application.save()

        if decision == "approve":
            profile = application.user.profile
            if profile.role == UserProfile.Role.MEMBER:
                profile.role = UserProfile.Role.CONTRIBUTOR
                profile.save(update_fields=["role", "updated_at"])

        return Response(AdminApplicationSerializer(application).data)
