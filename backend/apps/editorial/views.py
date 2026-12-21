from django.db.models import Count, Prefetch, Q
from django.shortcuts import get_object_or_404
from rest_framework import generics
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.contributors.models import ContributorApplication
from apps.dictionary.models import ArchiveEntry, EntryStatus, LexicalEntry
from apps.dictionary.serializers import AdminArchiveListSerializer

from . import access, services
from .models import EditorialRole, EntryReview
from .serializers import (
    EditorialApplicationSerializer,
    EditorialEntryDetailSerializer,
    EditorialEntryListSerializer,
)

Role = EditorialRole.Role


class HasEditorialRole(BasePermission):
    roles = ()
    message = "You do not have this editorial role."

    def has_permission(self, request, view):
        return access.has_any_role(request.user, *self.roles)


class IsReviewer(HasEditorialRole):
    roles = (Role.REVIEWER,)
    message = "Reviewer access is required."


class IsEditorSide(HasEditorialRole):
    roles = (Role.EDITOR, Role.EDITOR_IN_CHIEF)
    message = "Editor access is required."


class IsEditorOnly(HasEditorialRole):
    roles = (Role.EDITOR,)
    message = "Editor access is required."


class IsChief(HasEditorialRole):
    roles = (Role.EDITOR_IN_CHIEF,)
    message = "Editor-in-Chief access is required."


def entry_queryset():
    return LexicalEntry.objects.select_related("dialect", "contributor").prefetch_related(
        "images", "audio", "reviews__user", "revisions__editor",
        Prefetch(
            "contributor__contributor_applications",
            queryset=ContributorApplication.objects.prefetch_related("helpers"),
        ),
    )


def application_queryset():
    return ContributorApplication.objects.select_related("dialect", "user", "reviewed_by").prefetch_related(
        "helpers", "editor_reviews__user"
    )


def detail(entry_pk, request):
    entry = get_object_or_404(entry_queryset(), pk=entry_pk)
    return Response(EditorialEntryDetailSerializer(entry, context={"request": request}).data)


def voted_entry_ids(user, stage):
    return EntryReview.objects.filter(user=user, is_current=True, stage=stage).values("entry_id")


def filter_common(qs, params):
    if params.get("dialect"):
        qs = qs.filter(dialect__slug=params["dialect"])
    q = " ".join(params.get("q", "").split())
    if q:
        qs = qs.filter(Q(headword__icontains=q) | Q(definition_en__icontains=q) | Q(definition_ms__icontains=q))
    return qs


# ------------------------------------------------------------------ reviewers

class ReviewQueueView(generics.ListAPIView):
    """Words waiting for reviewers in the dialects this reviewer was appointed to."""

    permission_classes = [IsReviewer]
    serializer_class = EditorialEntryListSerializer

    def get_queryset(self):
        user = self.request.user
        qs = entry_queryset().filter(
            status=EntryStatus.SUBMITTED, dialect_id__in=access.dialect_ids(user, Role.REVIEWER)
        ).exclude(contributor=user)
        qs = filter_common(qs, self.request.query_params)
        if self.request.query_params.get("pending") == "true":
            qs = qs.exclude(pk__in=voted_entry_ids(user, "reviewer"))
        return qs.order_by("submitted_at", "id")


class ReviewEntryDetailView(APIView):
    permission_classes = [IsReviewer]

    def get(self, request, pk):
        entry = get_object_or_404(LexicalEntry, pk=pk)
        user = request.user
        if entry.dialect_id not in access.dialect_ids(user, Role.REVIEWER) or entry.contributor_id == user.id:
            raise PermissionDenied("You are not a reviewer for this word.")
        voted = entry.reviews.filter(user=user, stage="reviewer").exists()
        if entry.status != EntryStatus.SUBMITTED and not voted:
            raise PermissionDenied("This word is no longer with the reviewers.")
        return detail(pk, request)


class ReviewDecisionView(APIView):
    permission_classes = [IsReviewer]

    def post(self, request, pk):
        services.record_entry_decision(pk, request.user, request.data.get("decision"), request.data.get("comment", ""))
        return detail(pk, request)


# ------------------------------------------------------------------ editors

def editor_dialects(user):
    return access.dialect_ids(user, Role.EDITOR, Role.EDITOR_IN_CHIEF)


class EditorSummaryView(APIView):
    permission_classes = [IsEditorSide]

    def get(self, request):
        user = request.user
        dialects = editor_dialects(user)
        chief = access.dialect_ids(user, Role.EDITOR_IN_CHIEF)
        editor = access.dialect_ids(user, Role.EDITOR)
        entries = LexicalEntry.objects.aggregate(
            for_review=Count("id", filter=Q(status=EntryStatus.REVIEWED, dialect_id__in=dialects)),
            for_final=Count("id", filter=Q(status=EntryStatus.APPROVED, dialect_id__in=chief)),
            archived=Count("id", filter=Q(status=EntryStatus.ARCHIVED, dialect_id__in=dialects)),
        )
        applications = ContributorApplication.objects.filter(
            status=ContributorApplication.Status.PENDING, dialect_id__in=dialects
        ).count()
        return Response({**entries, "applications": applications, "is_chief": bool(chief), "is_editor": bool(editor)})


class ForReviewView(generics.ListAPIView):
    permission_classes = [IsEditorSide]
    serializer_class = EditorialEntryListSerializer

    def get_queryset(self):
        user = self.request.user
        qs = entry_queryset().filter(status=EntryStatus.REVIEWED, dialect_id__in=editor_dialects(user))
        qs = filter_common(qs, self.request.query_params).exclude(contributor=user)
        if self.request.query_params.get("pending") == "true":
            qs = qs.exclude(pk__in=voted_entry_ids(user, "editor"))
        return qs.order_by("stage_started_at", "id")


class ForFinalApprovalView(generics.ListAPIView):
    permission_classes = [IsChief]
    serializer_class = EditorialEntryListSerializer

    def get_queryset(self):
        qs = entry_queryset().filter(
            status=EntryStatus.APPROVED, dialect_id__in=access.dialect_ids(self.request.user, Role.EDITOR_IN_CHIEF)
        )
        return filter_common(qs, self.request.query_params).order_by("stage_started_at", "id")


class EditorEntryView(APIView):
    """GET a word with its votes and edit history; PATCH to change its text."""

    permission_classes = [IsEditorSide]

    def get(self, request, pk):
        entry = get_object_or_404(LexicalEntry.objects.exclude(status=EntryStatus.DRAFT), pk=pk)
        if entry.dialect_id not in editor_dialects(request.user):
            raise PermissionDenied("You are not an editor for this dialect.")
        return detail(pk, request)

    def patch(self, request, pk):
        services.edit_entry(pk, request.user, request.data)
        return detail(pk, request)


class EditorDecisionView(APIView):
    permission_classes = [IsEditorOnly]

    def post(self, request, pk):
        services.record_entry_decision(pk, request.user, request.data.get("decision"), request.data.get("comment", ""))
        return detail(pk, request)


class ChiefFinalView(APIView):
    permission_classes = [IsChief]

    def post(self, request, pk):
        services.chief_final_decision(pk, request.user, request.data.get("decision"), request.data.get("notes", ""))
        return detail(pk, request)


class EditorArchiveView(generics.ListAPIView):
    permission_classes = [IsEditorSide]
    serializer_class = AdminArchiveListSerializer

    def get_queryset(self):
        qs = ArchiveEntry.objects.select_related("entry__dialect", "archived_by").filter(
            entry__dialect_id__in=editor_dialects(self.request.user)
        )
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


class ChiefRestoreView(APIView):
    permission_classes = [IsChief]

    def post(self, request, pk):
        services.chief_restore(pk, request.user)
        return detail(pk, request)


# ------------------------------------------------------------------ applications

class EditorApplicationListView(generics.ListAPIView):
    permission_classes = [IsEditorSide]
    serializer_class = EditorialApplicationSerializer
    pagination_class = None

    def get_queryset(self):
        user = self.request.user
        qs = application_queryset().filter(
            status=ContributorApplication.Status.PENDING, dialect_id__in=editor_dialects(user)
        ).exclude(user=user)
        stage = self.request.query_params.get("stage")
        items = list(qs.order_by("created_at"))
        if stage in ("awaiting_editors", "awaiting_chief"):
            items = [a for a in items if services.application_stage(a) == stage]
        return items


class EditorApplicationDecisionView(APIView):
    permission_classes = [IsEditorOnly]

    def post(self, request, pk):
        services.record_application_decision(pk, request.user, request.data.get("decision"), request.data.get("comment", ""))
        app = get_object_or_404(application_queryset(), pk=pk)
        return Response(EditorialApplicationSerializer(app, context={"request": request}).data)


class ChiefApplicationFinalView(APIView):
    permission_classes = [IsChief]

    def post(self, request, pk):
        services.chief_application_decision(pk, request.user, request.data.get("decision"), request.data.get("notes", ""))
        app = get_object_or_404(application_queryset(), pk=pk)
        return Response(EditorialApplicationSerializer(app, context={"request": request}).data)
