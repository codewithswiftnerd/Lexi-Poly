from django.db.models import Count, ProtectedError, Q
from rest_framework import generics, status, viewsets
from rest_framework.response import Response

from apps.accounts.permissions import IsPlatformAdmin

from .models import Dialect, LanguageCluster
from .serializers import ClusterSerializer, DialectSerializer

PUBLISHED = "published"


def dialects_with_counts(qs):
    return qs.select_related("cluster").annotate(
        entry_count=Count("entries", filter=Q(entries__status=PUBLISHED), distinct=True)
    )


# ---- Public ----

def wants_private(request):
    """Signed-in users picking a dialect to apply for may also see private libraries."""
    return request.query_params.get("scope") == "apply" and request.user.is_authenticated


def visible_dialects(request, qs):
    return qs if wants_private(request) else qs.filter(is_public=True)

class PublicClusterListView(generics.ListAPIView):
    serializer_class = ClusterSerializer
    pagination_class = None

    def get_queryset(self):
        from django.db.models import Prefetch

        dialects = visible_dialects(self.request, Dialect.objects.filter(is_active=True))
        return LanguageCluster.objects.filter(is_active=True).prefetch_related(
            Prefetch("dialects", queryset=dialects_with_counts(dialects))
        )


class PublicDialectListView(generics.ListAPIView):
    serializer_class = DialectSerializer
    pagination_class = None

    def get_queryset(self):
        qs = Dialect.objects.filter(is_active=True, cluster__is_active=True)
        return dialects_with_counts(visible_dialects(self.request, qs))


class PublicDialectDetailView(generics.RetrieveAPIView):
    serializer_class = DialectSerializer
    lookup_field = "slug"

    def get_queryset(self):
        return dialects_with_counts(Dialect.objects.filter(is_active=True, is_public=True, cluster__is_active=True))


# ---- Admin ----

class ProtectedDeleteMixin:
    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response(
                {"detail": "This item still has dependent records. Deactivate it instead of deleting."},
                status=status.HTTP_409_CONFLICT,
            )


class AdminClusterViewSet(ProtectedDeleteMixin, viewsets.ModelViewSet):
    permission_classes = [IsPlatformAdmin]
    serializer_class = ClusterSerializer
    pagination_class = None

    def get_queryset(self):
        from django.db.models import Prefetch

        return LanguageCluster.objects.prefetch_related(
            Prefetch("dialects", queryset=dialects_with_counts(Dialect.objects.all()))
        )

    def get_serializer_context(self):
        return {**super().get_serializer_context(), "include_inactive": True}


class AdminDialectViewSet(ProtectedDeleteMixin, viewsets.ModelViewSet):
    permission_classes = [IsPlatformAdmin]
    serializer_class = DialectSerializer
    pagination_class = None

    def get_queryset(self):
        return dialects_with_counts(Dialect.objects.all())

    def destroy(self, request, *args, **kwargs):
        dialect = self.get_object()
        if dialect.entries.exists():
            return Response(
                {"detail": "This dialect has lexical entries. Deactivate it instead of deleting."},
                status=status.HTTP_409_CONFLICT,
            )
        return super().destroy(request, *args, **kwargs)
