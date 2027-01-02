import re
import zlib

from django.contrib.postgres.search import TrigramSimilarity, TrigramWordSimilarity
from django.db import IntegrityError, transaction
from django.db.models import Case, Count, F, IntegerField, Prefetch, Q, Value, When
from django.db.models.functions import Greatest, Length, Lower, Substr, Upper
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.contributors.models import ContributorApplication
from apps.languages.models import Dialect

from .models import EntryStatus, LexicalEntry, WordRequest
from .serializers import PublicEntryDetailSerializer, PublicEntryListSerializer, absolute_url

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
        data["other_dialects"] = [_card(e, request) for e in same_meaning(entry)]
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


# ---------- the same meaning in other dialects ----------

def main_meaning(text):
    """The first meaning of a definition: "To eat; to consume" becomes "eat"."""
    first = re.split(r"[;,.(/]", text or "", maxsplit=1)[0]
    return re.sub(r"^(?:a|an|the|to)\s+", "", " ".join(first.split()), flags=re.IGNORECASE)


def _starts_with_meaning(meaning):
    """PostgreSQL pattern: the definition's first meaning is exactly this one."""
    return r"^\s*((a|an|the|to)\s+)?" + re.escape(meaning) + r"\s*([;,.(/]|$)"


def same_meaning(entry, limit=12):
    """Words in the other dialects of the same language whose first meaning is the same."""
    match = Q()
    for field in ("definition_en", "definition_ms"):
        meaning = main_meaning(getattr(entry, field))
        if meaning and len(meaning) <= 60:
            match |= Q(**{f"{field}__iregex": _starts_with_meaning(meaning)})
    if not match:
        return []
    return list(
        published_entries().filter(match, dialect__cluster_id=entry.dialect.cluster_id)
        .exclude(dialect_id=entry.dialect_id).prefetch_related("audio")
        .order_by("dialect__display_order", "dialect__name", Lower("headword"))[:limit]
    )


def _card(entry, request):
    audio = next(iter(entry.audio.all()), None)
    return {
        "id": entry.id,
        "headword": entry.headword,
        "slug": entry.slug,
        "ipa": entry.ipa,
        "part_of_speech": entry.part_of_speech,
        "definition_en": entry.definition_en,
        "definition_ms": entry.definition_ms,
        "dialect": entry.dialect.slug,
        "dialect_name": entry.dialect.name,
        "audio_url": absolute_url(request, audio.audio) if audio else None,
    }


class CompareView(APIView):
    """One meaning, every dialect side by side: /compare/?q=house"""

    PER_DIALECT = 6

    def get(self, request):
        q = clean_query(request)
        meaning = main_meaning(q) or q
        whole_word = r"\y" + re.escape(meaning) + r"\y"
        closest = _starts_with_meaning(meaning)
        qs = (
            published_entries()
            .filter(
                Q(headword__iexact=q) | Q(definition_en__iregex=whole_word) | Q(definition_ms__iregex=whole_word)
            )
            .annotate(rank=Case(
                When(Q(definition_en__iregex=closest) | Q(definition_ms__iregex=closest), then=Value(0)),
                When(headword__iexact=q, then=Value(1)),
                default=Value(2), output_field=IntegerField(),
            ))
            .prefetch_related("audio")
            .order_by("rank", Length("definition_en"), Lower("headword"))[:200]
        )
        found = {}
        for entry in qs:
            words = found.setdefault(entry.dialect_id, [])
            if len(words) < self.PER_DIALECT:
                words.append(_card(entry, request))
        dialects = Dialect.objects.filter(is_active=True, is_public=True, cluster__is_active=True).select_related("cluster")
        return Response({
            "query": q,
            "found": len(found),
            "dialects": [
                {"slug": d.slug, "name": d.name, "cluster_name": d.cluster.name, "words": found.get(d.id, [])}
                for d in dialects
            ],
        })


# ---------- word of the day and practice ----------

class WordOfTheDayView(APIView):
    """The same word for everyone all day. Words with a recording are preferred."""

    def get(self, request):
        today = timezone.localdate()
        start = timezone.localtime().replace(hour=0, minute=0, second=0, microsecond=0)
        with_meaning = published_entries().exclude(definition_en="", definition_ms="")
        # Words published today join tomorrow, so the choice does not change during the day.
        for qs in (with_meaning.filter(published_at__lt=start, audio__isnull=False),
                   with_meaning.filter(published_at__lt=start), with_meaning):
            ids = list(qs.order_by("id").values_list("id", flat=True).distinct())
            if ids:
                pick = ids[zlib.crc32(today.isoformat().encode()) % len(ids)]
                return Response({"date": today, "word": _card(published_entries().get(pk=pick), request)})
        return Response({"date": today, "word": None})


class CardsView(APIView):
    """Words for the practice page and the saved list.

    ?ids=1,2,3 returns those words. Otherwise it returns a random set, from ?dialect= if given.
    """

    MAX_CARDS = 60

    def get(self, request):
        qs = published_entries(dialect_param(request)).prefetch_related("audio")
        if "ids" in request.query_params:
            ids = [int(i) for i in request.query_params["ids"].split(",") if i.isdecimal() and len(i) < 16][:200]
            by_id = {e.id: e for e in qs.filter(pk__in=ids)}
            entries = [by_id[i] for i in dict.fromkeys(ids) if i in by_id]
        else:
            entries = qs.exclude(definition_en="", definition_ms="").order_by("?")[: self.MAX_CARDS]
        return Response({"results": [_card(e, request) for e in entries]})


# ---------- asking for a missing word ----------

class WordRequestCreateView(APIView):
    """Anyone can ask for a word the dictionary does not have yet. No account and no personal data."""

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "word_request"

    def post(self, request):
        text = " ".join(str(request.data.get("text") or "").split())
        if not text or not any(ch.isalpha() for ch in text):
            raise ValidationError({"text": ["Enter the word you are looking for."]})
        if len(text) > 80:
            raise ValidationError({"text": ["Keep it to a word or a short phrase."]})
        slug = str(request.data.get("dialect") or "").strip().lower()
        dialect = None
        if slug:
            dialect = Dialect.objects.filter(slug=slug, is_active=True, is_public=True).first()
            if dialect is None:
                raise ValidationError({"dialect": ["Unknown dialect."]})

        now = timezone.now()
        same = WordRequest.objects.filter(text_key=text.lower(), dialect=dialect)
        if not self._ask_again(same, now):
            try:
                with transaction.atomic():
                    WordRequest.objects.create(text=text, dialect=dialect, last_requested_at=now)
            except IntegrityError:  # someone asked for the same word at the same moment
                self._ask_again(same, now)
        return Response({"text": text, "count": same.values_list("count", flat=True).first()}, status=201)

    @staticmethod
    def _ask_again(same, now):
        updated = same.update(count=F("count") + 1, last_requested_at=now, updated_at=now)
        # Still missing although it was marked as added, so it goes back on the list.
        same.filter(status=WordRequest.Status.ADDED).update(status=WordRequest.Status.OPEN)
        return updated
