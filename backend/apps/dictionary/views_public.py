import re

from django.contrib.postgres.search import TrigramSimilarity, TrigramWordSimilarity
from django.db.models import Case, Count, IntegerField, Prefetch, Q, Value, When
from django.db.models.functions import Greatest, Lower, Substr, Upper
from django.shortcuts import get_object_or_404
from rest_framework import generics
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.contributors.models import ContributorApplication
from apps.languages.models import Dialect

from .models import EntryStatus, LexicalEntry
from .serializers import PublicEntryDetailSerializer, PublicEntryListSerializer

MAX_QUERY_LENGTH = 100
SIMILARITY_THRESHOLD = 0.2


def published_entries(dialect_slug=None):
    qs = LexicalEntry.objects.filter(
        status=EntryStatus.PUBLISHED, dialect__is_active=True, dialect__is_public=True,
        dialect__cluster__is_active=True
    ).select_related("dialect")
    if dialect_slug:
        qs = qs.filter(dialect__slug=dialect_slug)
    return qs


def clean_query(request, required=True):
    q = " ".join(request.query_params.get("q", "").split())
    if required and not q:
        raise ValidationError({"q": ["Enter a word to search for."]})
    return q[:MAX_QUERY_LENGTH]


def dialect_param(request):
    slug = request.query_params.get("dialect", "").strip().lower()
    if slug and not Dialect.objects.filter(slug=slug, is_active=True, is_public=True).exists():
        raise ValidationError({"dialect": ["Unknown dialect."]})
    return slug or None


def similar_words(q, dialect_slug, limit=8):
    """Trigram similarity (pg_trgm) on headwords — real fuzzy matching, not random picks."""
    qs = published_entries(dialect_slug).annotate(
        similarity=Greatest(TrigramSimilarity("headword", q), TrigramWordSimilarity(q, "headword"))
    ).filter(similarity__gte=SIMILARITY_THRESHOLD).order_by("-similarity", Lower("headword"))
    return qs[:limit]


class EntryListView(generics.ListAPIView):
    """Published entries of a dialect, optionally filtered by starting letter."""

    serializer_class = PublicEntryListSerializer

    def get_queryset(self):
        dialect = dialect_param(self.request)
        qs = published_entries(dialect)
        letter = self.request.query_params.get("letter", "").strip()
        if letter == "#":
            dialect_obj = Dialect.objects.filter(slug=dialect).first() if dialect else None
            letters = dialect_obj.letters if dialect_obj else list("ABCDEFGHIJKLMNOPQRSTUVWXYZ")
            qs = qs.annotate(first=Upper(Substr("headword", 1, 1))).exclude(first__in=letters)
        elif letter:
            qs = qs.filter(headword__istartswith=letter[:3])
        q = clean_query(self.request, required=False)
        if q:
            qs = qs.filter(headword__icontains=q)
        return qs.order_by(Lower("headword"), "id")


class LetterIndexView(APIView):
    """Which letters have published words, so the A–Z bar can dim empty letters."""

    def get(self, request):
        dialect = dialect_param(request)
        counts = (
            published_entries(dialect)
            .annotate(first=Upper(Substr("headword", 1, 1)))
            .values("first")
            .annotate(count=Count("id"))
        )
        by_letter = {row["first"]: row["count"] for row in counts}
        dialect_obj = Dialect.objects.filter(slug=dialect).first() if dialect else None
        alphabet = dialect_obj.letters if dialect_obj else list("ABCDEFGHIJKLMNOPQRSTUVWXYZ")
        other = sum(c for letter, c in by_letter.items() if letter not in alphabet)
        return Response({
            "letters": [{"letter": letter, "count": by_letter.get(letter, 0)} for letter in alphabet],
            "other": other,
            "total": sum(by_letter.values()),
        })


class EntryDetailView(APIView):
    def get(self, request, dialect, slug):
        qs = published_entries(dialect).prefetch_related(
            "images",
            "audio",
            Prefetch(
                "contributor__contributor_applications",
                queryset=ContributorApplication.objects.prefetch_related("helpers"),
            ),
        ).select_related("contributor")
        entry = get_object_or_404(qs, slug=slug)

        key = entry.headword.lower()
        base = published_entries(dialect).annotate(lh=Lower("headword"))
        prev_entry = base.filter(Q(lh__lt=key) | Q(lh=key, id__lt=entry.id)).order_by("-lh", "-id").first()
        next_entry = base.filter(Q(lh__gt=key) | Q(lh=key, id__gt=entry.id)).order_by("lh", "id").first()

        data = PublicEntryDetailSerializer(entry, context={"request": request}).data
        data["previous"] = {"headword": prev_entry.headword, "slug": prev_entry.slug} if prev_entry else None
        data["next"] = {"headword": next_entry.headword, "slug": next_entry.slug} if next_entry else None
        return Response(data)


def _suggestion(entry):
    return {
        "headword": entry.headword,
        "slug": entry.slug,
        "dialect": entry.dialect.slug,
        "dialect_name": entry.dialect.name,
        "definition_en": (entry.definition_en or "")[:90],
    }


class SuggestView(APIView):
    """Type-ahead: headwords that start with (then contain) the typed text."""

    def get(self, request):
        q = clean_query(request, required=False)
        if not q:
            return Response({"results": []})
        dialect = dialect_param(request)
        qs = (
            published_entries(dialect)
            .filter(headword__icontains=q)
            .annotate(
                rank=Case(
                    When(headword__iexact=q, then=Value(0)),
                    When(headword__istartswith=q, then=Value(1)),
                    default=Value(2),
                    output_field=IntegerField(),
                )
            )
            .order_by("rank", Lower("headword"))[:8]
        )
        return Response({"results": [_suggestion(e) for e in qs]})


class SearchView(APIView):
    """Search by headword, and by meaning (English or Malay), with a similar-word fallback.

    Headword matches come first. A word is also found when the search text appears as a whole
    word in its English or Malay meaning, so someone who does not know the Bidayuh word can
    type "house" or "rumah". Whole words only, so "house" does not bring up "warehouse".
    """

    def get(self, request):
        q = clean_query(request)
        dialect = dialect_param(request)
        whole_word = r"\y" + re.escape(q) + r"\y"  # \y = word boundary in PostgreSQL regular expressions
        qs = (
            published_entries(dialect)
            .filter(
                Q(headword__icontains=q)
                | Q(definition_en__iregex=whole_word)
                | Q(definition_ms__iregex=whole_word)
            )
            .annotate(
                rank=Case(
                    When(headword__iexact=q, then=Value(0)),
                    When(headword__istartswith=q, then=Value(1)),
                    When(headword__icontains=q, then=Value(2)),
                    default=Value(3),
                    output_field=IntegerField(),
                )
            )
            .order_by("rank", Lower("headword"), "dialect__name")[:100]
        )
        results = PublicEntryListSerializer(qs, many=True).data
        needle = q.lower()
        for r in results:
            r["matched_on"] = "headword" if needle in r["headword"].lower() else "meaning"
        exact = any(r["headword"].lower() == q.lower() for r in results)
        similar = []
        if not exact:
            exclude_ids = {r["id"] for r in results}
            similar = [_suggestion(e) for e in similar_words(q, dialect) if e.id not in exclude_ids]
        return Response({"query": q, "dialect": dialect, "count": len(results), "results": results, "similar": similar})
