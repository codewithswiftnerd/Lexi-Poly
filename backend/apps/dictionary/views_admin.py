from django.conf import settings
from django.contrib.auth import get_user_model
from django.db.models import Count, Exists, OuterRef, Prefetch, Q
from django.db.models.functions import Lower
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsPlatformAdmin
from apps.contributors.models import ContributorApplication
from apps.editorial.models import EditorialRole
from apps.languages.models import Dialect

from . import services
from .models import ArchiveEntry, EntryStatus, LexicalAudio, LexicalEntry, LexicalImage, Submission, WordRequest
from .serializers import AdminArchiveListSerializer, AdminEntrySerializer, SubmissionSerializer, WordRequestSerializer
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


IN_REVIEW = [EntryStatus.SUBMITTED, EntryStatus.REVIEWED, EntryStatus.APPROVED]

# ?missing=audio lists the words that still have no recording, and so on.
MISSING = {
    "ipa": Q(ipa=""),
    "pos": Q(part_of_speech=""),
    "audio": ~Exists(LexicalAudio.objects.filter(entry=OuterRef("pk"))),
    "image": ~Exists(LexicalImage.objects.filter(entry=OuterRef("pk"))),
    "example": Q(example_sentence=""),
}


def filter_admin_entries(qs, p):
    """The filters of the Words page. Also used to find the next word of the same list."""
    if p.get("status") == "in_review":
        qs = qs.filter(status__in=IN_REVIEW)
    elif p.get("status") in EntryStatus.values:
        qs = qs.filter(status=p["status"])
    else:
        # Drafts are private to contributors until they submit.
        qs = qs.exclude(status=EntryStatus.DRAFT)
    if p.get("dialect"):
        qs = qs.filter(dialect__slug=p["dialect"])
    if p.get("submission", "").isdecimal():
        qs = qs.filter(submission_id=p["submission"])
    if p.get("contributor", "").isdecimal():
        qs = qs.filter(contributor_id=p["contributor"])
    if p.get("needs_editorial") == "true":
        qs = qs.filter(Q(ipa="") | Q(part_of_speech=""))
    if p.get("missing") in MISSING:
        qs = qs.filter(MISSING[p["missing"]])
        if not p.get("status"):
            qs = qs.exclude(status=EntryStatus.ARCHIVED)
    q = " ".join(p.get("q", "").split())
    if q:
        qs = qs.filter(Q(headword__icontains=q) | Q(definition_en__icontains=q) | Q(definition_ms__icontains=q))
    ordering = p.get("ordering")
    if ordering == "recent":
        return qs.order_by("-updated_at", "-id")
    if ordering == "waiting":  # longest wait first
        return qs.order_by("submitted_at", "id")
    return qs.order_by(Lower("headword"), "id")


class AdminEntryListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = AdminEntrySerializer

    def get_queryset(self):
        return filter_admin_entries(admin_entries(), self.request.query_params)


class AdminEntryNeighboursView(APIView):
    """The words before and after this one in the list the administrator came from."""

    permission_classes = [IsPlatformAdmin]

    def get(self, request, pk):
        ids = list(filter_admin_entries(LexicalEntry.objects.all(), request.query_params).values_list("id", flat=True))
        if pk not in ids:
            return Response({"position": None, "total": len(ids), "previous": None, "next": ids[0] if ids else None})
        i = ids.index(pk)
        return Response({
            "position": i + 1, "total": len(ids),
            "previous": ids[i - 1] if i else None, "next": ids[i + 1] if i + 1 < len(ids) else None,
        })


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


class AdminWordRequestListView(generics.ListAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = WordRequestSerializer

    def get_queryset(self):
        qs = WordRequest.objects.select_related("dialect")
        p = self.request.query_params
        if p.get("status") in WordRequest.Status.values:
            qs = qs.filter(status=p["status"])
        if p.get("dialect"):
            qs = qs.filter(dialect__slug=p["dialect"])
        return qs


class AdminWordRequestDetailView(APIView):
    permission_classes = [IsPlatformAdmin]

    def patch(self, request, pk):
        wanted = get_object_or_404(WordRequest, pk=pk)
        if request.data.get("status") not in WordRequest.Status.values:
            raise ValidationError({"status": ["Invalid status."]})
        wanted.status = request.data["status"]
        wanted.handled_by = request.user
        wanted.save(update_fields=["status", "handled_by", "updated_at"])
        return Response(WordRequestSerializer(wanted).data)


def dialect_progress():
    """Per dialect: how many words, what they still lack, and who is there to check them."""
    published = Q(status=EntryStatus.PUBLISHED)
    counts = {
        row["dialect_id"]: row
        for row in LexicalEntry.objects.order_by().annotate(
            has_audio=Exists(LexicalAudio.objects.filter(entry=OuterRef("pk"))),
            has_image=Exists(LexicalImage.objects.filter(entry=OuterRef("pk"))),
        ).values("dialect_id").annotate(
            published=Count("id", filter=published),
            in_review=Count("id", filter=Q(status__in=IN_REVIEW)),
            with_audio=Count("id", filter=published & Q(has_audio=True)),
            with_image=Count("id", filter=published & Q(has_image=True)),
            with_ipa=Count("id", filter=published & ~Q(ipa="")),
            with_pos=Count("id", filter=published & ~Q(part_of_speech="")),
        )
    }
    people = {}
    for row in EditorialRole.objects.order_by().values("dialect_id", "role").annotate(n=Count("id")):
        people.setdefault(row["dialect_id"], {})[row["role"]] = row["n"]
    keys = ("published", "in_review", "with_audio", "with_image", "with_ipa", "with_pos")
    return [
        {
            "slug": d.slug, "name": d.name, "is_public": d.is_public,
            **{k: counts.get(d.id, {}).get(k, 0) for k in keys},
            "people": people.get(d.id, {}),
        }
        for d in Dialect.objects.filter(is_active=True).select_related("cluster")
    ]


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
            "approvals_required": settings.EDITORIAL_APPROVALS_REQUIRED,
            "users": User.objects.count(),
            "pending_applications": ContributorApplication.objects.filter(status="pending").count(),
            "open_submissions": Submission.objects.filter(status=Submission.Status.RECEIVED).count(),
            "open_requests": WordRequest.objects.filter(status=WordRequest.Status.OPEN).count(),
            "entries": entries,
        })


class AdminOverviewView(APIView):
    """What the Overview page shows below the to-do list."""

    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        def brief(entry, when):
            return {
                "id": entry.id, "headword": entry.headword, "dialect_name": entry.dialect.name,
                "definition_en": entry.definition_en[:120], "status": entry.status,
                "contributor_name": entry.contributor.full_name if entry.contributor else None, "at": when,
            }

        base = LexicalEntry.objects.select_related("dialect", "contributor")
        waiting = base.filter(status__in=IN_REVIEW, submitted_at__isnull=False).order_by("submitted_at", "id")[:5]
        latest = base.filter(status=EntryStatus.PUBLISHED, published_at__isnull=False).order_by("-published_at", "-id")[:5]
        return Response({
            "dialects": dialect_progress(),
            "waiting": [brief(e, e.submitted_at) for e in waiting],
            "latest": [brief(e, e.published_at) for e in latest],
        })
