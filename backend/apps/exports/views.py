import csv
import io
import json
import logging

from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.text import slugify
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsPlatformAdmin
from apps.dictionary.models import EntryStatus, LexicalEntry
from apps.dictionary.serializers import contributor_info
from apps.languages.models import Dialect

from .docx_export import render_docx
from .pdf_templates import get_template, list_templates
from .pdf_templates.base import ExportDialect, ExportEntry

logger = logging.getLogger(__name__)


def _image_loader(image_field):
    def load():
        try:
            with image_field.storage.open(image_field.name, "rb") as fh:
                return fh.read()
        except Exception:
            logger.warning("Could not read image %s for PDF export", image_field.name)
            return None
    return load


def published_for_export(dialect):
    return (
        LexicalEntry.objects.filter(dialect=dialect, status=EntryStatus.PUBLISHED)
        .select_related("contributor")
        .prefetch_related("images", "contributor__contributor_applications__helpers")
    )


class TemplateListView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        return Response(list_templates())


def build_export(request):
    """Shared by the PDF and Word exports: the dialect, its published entries and the image option."""
    slug = request.query_params.get("dialect", "")
    dialect = get_object_or_404(Dialect.objects.select_related("cluster"), slug=slug)
    include_images = request.query_params.get("images", "true") != "false"
    entries = [
        ExportEntry(
            headword=e.headword, ipa=e.ipa, part_of_speech=e.part_of_speech,
            definition_ms=e.definition_ms, definition_en=e.definition_en,
            example_sentence=e.example_sentence, example_ms=e.example_ms, example_en=e.example_en,
            contributor=(contributor_info(e) or {}).get("name", ""),
            image_loaders=[_image_loader(img.image) for img in e.images.all()],
        )
        for e in published_for_export(dialect)
    ]
    info = ExportDialect(
        name=dialect.name, cluster=dialect.cluster.name, region=dialect.region or dialect.cluster.region,
        description=dialect.description, alphabet=dialect.alphabet,
    )
    return dialect, info, entries, include_images


class PdfExportView(APIView):
    """GET ?dialect=<slug>&template=classic&images=true → application/pdf"""

    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        template = get_template(request.query_params.get("template", "classic"))
        if template is None:
            raise ValidationError({"template": ["Unknown template."]})
        dialect, info, entries, include_images = build_export(request)
        pdf = template.render(info, entries, {"include_images": include_images})
        filename = f"{slugify(dialect.name)}-dictionary-{timezone.now():%Y%m%d}.pdf"
        response = HttpResponse(pdf, content_type="application/pdf")
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        return response


class DocxExportView(APIView):
    """GET ?dialect=<slug>&images=true → a Word file, so the editorial board can add front and back pages."""

    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        dialect, info, entries, include_images = build_export(request)
        data = render_docx(info, entries, include_images)
        filename = f"{slugify(dialect.name)}-dictionary-{timezone.now():%Y%m%d}.docx"
        response = HttpResponse(
            data, content_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        )
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        return response


DATA_FIELDS = [
    "headword", "ipa", "part_of_speech", "definition_ms", "definition_en",
    "example_sentence", "example_ms", "example_en", "status", "published_at",
]


class DataExportView(APIView):
    """GET ?dialect=<slug>&format=csv|json&status=published|all → raw dictionary data."""

    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        slug = request.query_params.get("dialect", "")
        dialect = get_object_or_404(Dialect, slug=slug)
        fmt = request.query_params.get("format", "csv")
        status_param = request.query_params.get("status", "published")
        qs = LexicalEntry.objects.filter(dialect=dialect).prefetch_related("images", "audio")
        if status_param != "all":
            if status_param not in EntryStatus.values:
                raise ValidationError({"status": ["Unknown status."]})
            qs = qs.filter(status=status_param)
        else:
            qs = qs.exclude(status=EntryStatus.DRAFT)

        rows = []
        for e in qs:
            row = {f: getattr(e, f) for f in DATA_FIELDS}
            row["published_at"] = e.published_at.isoformat() if e.published_at else ""
            row["dialect"] = dialect.slug
            row["image_urls"] = [request.build_absolute_uri(i.image.url) if i.image.url.startswith("/") else i.image.url for i in e.images.all()]
            row["audio_urls"] = [request.build_absolute_uri(a.audio.url) if a.audio.url.startswith("/") else a.audio.url for a in e.audio.all()]
            rows.append(row)

        stamp = f"{timezone.now():%Y%m%d}"
        if fmt == "json":
            body = json.dumps({"dialect": dialect.name, "exported_at": timezone.now().isoformat(), "entries": rows}, ensure_ascii=False, indent=2)
            resp = HttpResponse(body, content_type="application/json; charset=utf-8")
            resp["Content-Disposition"] = f'attachment; filename="{dialect.slug}-{stamp}.json"'
            return resp
        if fmt != "csv":
            raise ValidationError({"format": ["Use csv or json."]})

        out = io.StringIO()
        out.write("﻿")  # BOM so Excel opens UTF-8/IPA correctly
        writer = csv.writer(out)
        header = ["dialect"] + DATA_FIELDS + ["image_urls", "audio_urls"]
        writer.writerow(header)
        for row in rows:
            writer.writerow(
                [row["dialect"]] + [row[f] for f in DATA_FIELDS] + [" ".join(row["image_urls"]), " ".join(row["audio_urls"])]
            )
        resp = HttpResponse(out.getvalue(), content_type="text/csv; charset=utf-8")
        resp["Content-Disposition"] = f'attachment; filename="{dialect.slug}-{stamp}.csv"'
        return resp
