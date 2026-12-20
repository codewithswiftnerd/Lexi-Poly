from django.contrib.auth import get_user_model
from django.db.models import Count, Prefetch, Q
from django.db.models.functions import Lower
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsPlatformAdmin
from apps.contributors.models import ContributorApplication

from . import services
from .models import ArchiveEntry, EntryStatus, LexicalEntry, Submission
from .serializers import AdminArchiveListSerializer, AdminEntrySerializer, SubmissionSerializer
from .views_workspace import AudioDetailView, EntryAudioUploadView, EntryImageUploadView, ImageDetailView


def admin_entries():
    return LexicalEntry.objects.select_related("dialect", "contributor").prefetch_related(
        "images",
        "audio",
        "archive_records__archived_by",
        Prefetch(
            "contributor__contributor_applications",
            queryset=ContributorApplication.objects.prefetch_related("helpers"),
        ),
    )


class AdminEntryListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = AdminEntrySerializer

    def get_queryset(self):
        qs = admin_entries()
        p = self.request.query_params
        if p.get("status") in EntryStatus.values:
            qs = qs.filter(status=p["status"])
        else:
            # Drafts are private to contributors until they submit.
            qs = qs.exclude(status=EntryStatus.DRAFT)
        if p.get("dialect"):
            qs = qs.filter(dialect__slug=p["dialect"])
        if p.get("submission"):
            qs = qs.filter(submission_id=p["submission"])
        if p.get("contributor"):
            qs = qs.filter(contributor_id=p["contributor"])
        if p.get("needs_editorial") == "true":
            qs = qs.filter(Q(ipa="") | Q(part_of_speech=""))
        q = " ".join(p.get("q", "").split())
        if q:
            qs = qs.filter(Q(headword__icontains=q) | Q(definition_en__icontains=q) | Q(definition_ms__icontains=q))
        ordering = p.get("ordering")
        if ordering == "recent":
            return qs.order_by("-updated_at")
        return qs.order_by(Lower("headword"), "id")


class AdminEntryDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = AdminEntrySerializer

    def get_queryset(self):
        return admin_entries().exclude(status=EntryStatus.DRAFT)


class AdminEntryActionView(APIView):
    """POST /entries/<pk>/<action>/  action ∈ publish | archive | restore"""

    permission_classes = [IsPlatformAdmin]

    def post(self, request, pk, action):
        entry = get_object_or_404(LexicalEntry.objects.select_related("dialect"), pk=pk)
        if action == "publish":
            services.publish(entry, request.user)
        elif action == "archive":
            services.archive(
                entry, request.user,
                reason=request.data.get("reason", ArchiveEntry.Reason.OTHER),
                notes=str(request.data.get("notes", "")),
            )
        elif action == "restore":
            services.restore(entry, request.user, request.data.get("to_status", EntryStatus.SUBMITTED))
        else:
            return Response({"detail": "Unknown action."}, status=status.HTTP_404_NOT_FOUND)
        entry = admin_entries().get(pk=entry.pk)
        return Response(AdminEntrySerializer(entry, context={"request": request}).data)


class AdminBulkActionView(APIView):
    """POST {"ids": [...], "action": "publish"|"archive", "reason": "...", "notes": "..."}"""

    permission_classes = [IsPlatformAdmin]

    def post(self, request):
        ids = request.data.get("ids") or []
        action = request.data.get("action")
        if action not in ("publish", "archive") or not isinstance(ids, list) or not ids:
            raise ValidationError("Provide a list of ids and an action of 'publish' or 'archive'.")
        done, failed = [], []
        for entry in LexicalEntry.objects.filter(pk__in=ids).select_related("dialect"):
            try:
                if action == "publish":
                    services.publish(entry, request.user)
                else:
                    services.archive(entry, request.user, request.data.get("reason", "other"), str(request.data.get("notes", "")))
                done.append(entry.id)
            except ValidationError as exc:
                detail = exc.detail[0] if isinstance(exc.detail, list) else exc.detail
                failed.append({"id": entry.id, "headword": entry.headword, "error": str(detail)})
        return Response({"done": done, "failed": failed})


class AdminEntryImageUploadView(EntryImageUploadView):
    permission_classes = [IsPlatformAdmin]
    admin_mode = True


class AdminEntryAudioUploadView(EntryAudioUploadView):
    permission_classes = [IsPlatformAdmin]
    admin_mode = True


class AdminImageDetailView(ImageDetailView):
    permission_classes = [IsPlatformAdmin]
    admin_mode = True


class AdminAudioDetailView(AudioDetailView):
    permission_classes = [IsPlatformAdmin]
    admin_mode = True


class AdminSubmissionListView(generics.ListAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = SubmissionSerializer

    def get_queryset(self):
        qs = Submission.objects.select_related("contributor").prefetch_related("entries__dialect")
        if self.request.query_params.get("status") in Submission.Status.values:
            qs = qs.filter(status=self.request.query_params["status"])
        return qs


class AdminSubmissionDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = SubmissionSerializer
    queryset = Submission.objects.select_related("contributor").prefetch_related("entries__dialect")
    http_method_names = ["get", "patch", "head", "options"]

    def perform_update(self, serializer):
        allowed = {k: v for k, v in self.request.data.items() if k in ("admin_notes", "status")}
        if "status" in allowed and allowed["status"] not in Submission.Status.values:
            raise ValidationError({"status": ["Invalid status."]})
        for key, value in allowed.items():
            setattr(serializer.instance, key, value)
        serializer.instance.save()


class AdminArchiveListView(generics.ListAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = AdminArchiveListSerializer

    def get_queryset(self):
        qs = ArchiveEntry.objects.select_related("entry__dialect", "archived_by")
        p = self.request.query_params
        if p.get("reason") in ArchiveEntry.Reason.values:
            qs = qs.filter(reason=p["reason"])
        if p.get("dialect"):
            qs = qs.filter(entry__dialect__slug=p["dialect"])
        if p.get("active") == "true":
            qs = qs.filter(restored_at__isnull=True)
        q = p.get("q", "").strip()
        if q:
            qs = qs.filter(entry__headword__icontains=q)
        return qs


class AdminStatsView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        User = get_user_model()
        entries = LexicalEntry.objects.aggregate(
            submitted=Count("id", filter=Q(status=EntryStatus.SUBMITTED)),
            reviewed=Count("id", filter=Q(status=EntryStatus.REVIEWED)),
            approved=Count("id", filter=Q(status=EntryStatus.APPROVED)),
            published=Count("id", filter=Q(status=EntryStatus.PUBLISHED)),
            archived=Count("id", filter=Q(status=EntryStatus.ARCHIVED)),
            drafts=Count("id", filter=Q(status=EntryStatus.DRAFT)),
            needs_editorial=Count(
                "id", filter=Q(status__in=[EntryStatus.SUBMITTED, EntryStatus.REVIEWED, EntryStatus.APPROVED, EntryStatus.PUBLISHED]) & (Q(ipa="") | Q(part_of_speech=""))
            ),
        )
        return Response({
            "users": User.objects.count(),
            "pending_applications": ContributorApplication.objects.filter(status="pending").count(),
            "open_submissions": Submission.objects.filter(status=Submission.Status.RECEIVED).count(),
            "entries": entries,
        })
