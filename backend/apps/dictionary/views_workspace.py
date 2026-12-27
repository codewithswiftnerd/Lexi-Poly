from django.db.models import Count, Q
from django.http import Http404
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsApprovedContributor

from . import services
from .models import EntryStatus, LexicalAudio, LexicalEntry, LexicalImage, Submission, WordRequest
from .serializers import (
    AudioSerializer,
    ImageSerializer,
    SubmissionSerializer,
    WordRequestSerializer,
    WorkspaceEntrySerializer,
)


def own_entries(user):
    return LexicalEntry.objects.filter(contributor=user).select_related("dialect").prefetch_related("images", "audio")


class WorkspaceEntryListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsApprovedContributor]
    serializer_class = WorkspaceEntrySerializer
    pagination_class = None

    def get_queryset(self):
        qs = own_entries(self.request.user).order_by("-updated_at")
        status_filter = self.request.query_params.get("status")
        if status_filter in EntryStatus.values:
            qs = qs.filter(status=status_filter)
        return qs


class WorkspaceEntryDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsApprovedContributor]
    serializer_class = WorkspaceEntrySerializer

    def get_queryset(self):
        return own_entries(self.request.user)

    def perform_update(self, serializer):
        services.ensure_contributor_can_edit(serializer.instance, self.request.user)
        serializer.save()

    def perform_destroy(self, instance):
        services.ensure_contributor_can_edit(instance, self.request.user)
        services.delete_draft(instance)


class WorkspaceSummaryView(APIView):
    permission_classes = [IsApprovedContributor]

    def get(self, request):
        counts = own_entries(request.user).aggregate(
            total=Count("id"),
            draft=Count("id", filter=Q(status=EntryStatus.DRAFT)),
            submitted=Count(
                "id", filter=Q(status__in=[EntryStatus.SUBMITTED, EntryStatus.REVIEWED, EntryStatus.APPROVED])
            ),
            published=Count("id", filter=Q(status=EntryStatus.PUBLISHED)),
            archived=Count("id", filter=Q(status=EntryStatus.ARCHIVED)),
        )
        return Response(counts)


# ---------- media (shared by contributor and admin routes) ----------

class EntryMediaMixin:
    admin_mode = False
    parser_classes = [MultiPartParser, FormParser]

    def get_entry(self, request, pk):
        if self.admin_mode:
            return get_object_or_404(LexicalEntry, pk=pk)
        entry = get_object_or_404(LexicalEntry, pk=pk, contributor=request.user)
        services.ensure_contributor_can_edit(entry, request.user)
        return entry


class EntryImageUploadView(EntryMediaMixin, APIView):
    permission_classes = [IsApprovedContributor]

    def post(self, request, pk):
        entry = self.get_entry(request, pk)
        upload = request.FILES.get("image")
        if not upload:
            raise ValidationError({"image": ["Choose an image to upload."]})
        image = services.add_image(entry, upload, request.user, request.data.get("caption", ""))
        return Response(ImageSerializer(image, context={"request": request}).data, status=status.HTTP_201_CREATED)


class EntryAudioUploadView(EntryMediaMixin, APIView):
    permission_classes = [IsApprovedContributor]

    def post(self, request, pk):
        entry = self.get_entry(request, pk)
        upload = request.FILES.get("audio")
        if not upload:
            raise ValidationError({"audio": ["Choose or record an audio file."]})
        audio = services.add_audio(entry, upload, request.user, request.data.get("label", ""))
        return Response(AudioSerializer(audio, context={"request": request}).data, status=status.HTTP_201_CREATED)


class ImageDetailView(APIView):
    permission_classes = [IsApprovedContributor]
    admin_mode = False

    def get_image(self, request, pk):
        image = get_object_or_404(LexicalImage.objects.select_related("entry"), pk=pk)
        if not self.admin_mode:
            if image.entry.contributor_id != request.user.id:
                raise Http404
            services.ensure_contributor_can_edit(image.entry, request.user)
        return image

    def patch(self, request, pk):
        image = self.get_image(request, pk)
        if "caption" in request.data:
            image.caption = str(request.data["caption"])[:300]
        if "display_order" in request.data:
            try:
                image.display_order = max(0, int(request.data["display_order"]))
            except (TypeError, ValueError):
                raise ValidationError({"display_order": ["Must be a number."]})
        image.save()
        return Response(ImageSerializer(image, context={"request": request}).data)

    def delete(self, request, pk):
        services.delete_image(self.get_image(request, pk))
        return Response(status=status.HTTP_204_NO_CONTENT)


class AudioDetailView(APIView):
    permission_classes = [IsApprovedContributor]
    admin_mode = False

    def get_audio(self, request, pk):
        audio = get_object_or_404(LexicalAudio.objects.select_related("entry"), pk=pk)
        if not self.admin_mode:
            if audio.entry.contributor_id != request.user.id:
                raise Http404
            services.ensure_contributor_can_edit(audio.entry, request.user)
        return audio

    def patch(self, request, pk):
        audio = self.get_audio(request, pk)
        if "label" in request.data:
            audio.label = str(request.data["label"])[:200]
            audio.save(update_fields=["label", "updated_at"])
        return Response(AudioSerializer(audio, context={"request": request}).data)

    def delete(self, request, pk):
        services.delete_audio(self.get_audio(request, pk))
        return Response(status=status.HTTP_204_NO_CONTENT)


# ---------- submission ----------

class SubmitEntriesView(APIView):
    """POST {"entry_ids": [..], "note": ""} — locks the entries and records a Submission."""

    permission_classes = [IsApprovedContributor]

    def post(self, request):
        ids = request.data.get("entry_ids") or []
        if not isinstance(ids, list):
            raise ValidationError({"entry_ids": ["Must be a list of entry IDs."]})
        try:
            ids = [int(i) for i in ids]
        except (TypeError, ValueError):
            raise ValidationError({"entry_ids": ["Entry IDs must be numbers."]})
        submission = services.submit_entries(request.user, ids, str(request.data.get("note", "")))
        submission = Submission.objects.prefetch_related("entries__dialect").get(pk=submission.pk)
        return Response(SubmissionSerializer(submission).data, status=status.HTTP_201_CREATED)


class MySubmissionsView(generics.ListAPIView):
    permission_classes = [IsApprovedContributor]
    serializer_class = SubmissionSerializer
    pagination_class = None

    def get_queryset(self):
        return Submission.objects.filter(contributor=self.request.user).select_related("contributor").prefetch_related("entries__dialect")


class WantedWordsView(APIView):
    """Words visitors asked for, limited to the dialects this contributor may write in."""

    permission_classes = [IsApprovedContributor]

    def get(self, request):
        qs = WordRequest.objects.filter(status=WordRequest.Status.OPEN).select_related("dialect")
        if not request.user.is_platform_admin:
            mine = request.user.contributor_applications.filter(status="approved").values("dialect_id")
            qs = qs.filter(Q(dialect__isnull=True) | Q(dialect_id__in=mine))
        return Response(WordRequestSerializer(qs[:12], many=True).data)
