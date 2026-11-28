"""Classic two-column print dictionary layout (ReportLab).

Uses DejaVu fonts, which cover the IPA Extensions and Spacing Modifier
Letters blocks, so pronunciations such as /ˈbaʔ.ŋɨh/ render correctly.
"""
import io
import os
from datetime import date
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate, CondPageBreak, Frame, Image, KeepTogether, NextPageTemplate,
    PageBreak, PageTemplate, Paragraph, Spacer,
)

from .base import DictionaryTemplate, register

INK = colors.HexColor("#1F2421")
MUTED = colors.HexColor("#5C635E")
ACCENT = colors.HexColor("#2F5D50")
RULE = colors.HexColor("#D9D3C7")

POS_ABBR = {
    "noun": "n.", "verb": "v.", "adjective": "adj.", "adverb": "adv.", "pronoun": "pron.",
    "preposition": "prep.", "conjunction": "conj.", "interjection": "interj.", "numeral": "num.",
    "classifier": "clf.", "particle": "part.", "determiner": "det.", "phrase": "phr.", "other": "",
}

_FONTS_READY = False


def register_fonts(font_dir):
    global _FONTS_READY
    if _FONTS_READY:
        return
    files = {
        "LexiSerif": "DejaVuSerif.ttf",
        "LexiSerif-Bold": "DejaVuSerif-Bold.ttf",
        "LexiSerif-Italic": "DejaVuSerif-Italic.ttf",
        "LexiSerif-BoldItalic": "DejaVuSerif-BoldItalic.ttf",
        "LexiSans": "DejaVuSans.ttf",
        "LexiSans-Bold": "DejaVuSans-Bold.ttf",
    }
    for name, filename in files.items():
        pdfmetrics.registerFont(TTFont(name, os.path.join(str(font_dir), filename)))
    pdfmetrics.registerFontFamily(
        "LexiSerif", normal="LexiSerif", bold="LexiSerif-Bold",
        italic="LexiSerif-Italic", boldItalic="LexiSerif-BoldItalic",
    )
    pdfmetrics.registerFontFamily("LexiSans", normal="LexiSans", bold="LexiSans-Bold", italic="LexiSans", boldItalic="LexiSans-Bold")
    _FONTS_READY = True


def esc(text):
    return escape(" ".join(str(text or "").split()))


class HeadwordParagraph(Paragraph):
    """Records which headwords land on each page, for running guide words."""

    def __init__(self, text, style, headword):
        super().__init__(text, style)
        self.headword = headword

    def draw(self):
        words = getattr(self.canv, "_lexi_words", None)
        if words is not None:
            words.append(self.headword)
        super().draw()


class _Doc(BaseDocTemplate):
    def __init__(self, buffer, dialect, **kw):
        super().__init__(buffer, pagesize=A4, **kw)
        self.dialect = dialect
        w, h = A4
        margin_x, top, bottom, gutter = 18 * mm, 24 * mm, 20 * mm, 8 * mm
        col_w = (w - 2 * margin_x - gutter) / 2
        body_h = h - top - bottom
        title_frame = Frame(margin_x, bottom, w - 2 * margin_x, body_h, id="title")
        left = Frame(margin_x, bottom, col_w, body_h, id="left", leftPadding=0, rightPadding=0)
        right = Frame(margin_x + col_w + gutter, bottom, col_w, body_h, id="right", leftPadding=0, rightPadding=0)
        self.addPageTemplates([
            PageTemplate(id="Title", frames=[title_frame], onPage=self._title_page),
            PageTemplate(id="Body", frames=[left, right], onPage=self._start_page, onPageEnd=self._end_page),
        ])

    def _title_page(self, canv, doc):
        canv._lexi_words = None

    def _start_page(self, canv, doc):
        canv._lexi_words = []

    def _end_page(self, canv, doc):
        w, h = A4
        words = getattr(canv, "_lexi_words", None) or []
        canv.saveState()
        canv.setStrokeColor(RULE)
        canv.setLineWidth(0.6)
        canv.line(18 * mm, h - 17 * mm, w - 18 * mm, h - 17 * mm)
        canv.setFont("LexiSerif-Bold", 9)
        canv.setFillColor(INK)
        if words:
            canv.drawString(18 * mm, h - 15 * mm, words[0])
            canv.drawRightString(w - 18 * mm, h - 15 * mm, words[-1])
        canv.setFont("LexiSans", 8)
        canv.setFillColor(MUTED)
        canv.drawCentredString(w / 2, h - 15 * mm, self.dialect.name)
        canv.drawCentredString(w / 2, 11 * mm, str(doc.page))
        canv.restoreState()


@register
class ClassicTemplate(DictionaryTemplate):
    key = "classic"
    name = "Classic two-column"
    description = "Print-dictionary layout: two columns, guide words, letter sections, optional thumbnails."

    def __init__(self, font_dir=None):
        self.font_dir = font_dir

    def styles(self):
        return {
            "title": ParagraphStyle("title", fontName="LexiSerif-Bold", fontSize=34, leading=40, alignment=TA_CENTER, textColor=INK),
            "kicker": ParagraphStyle("kicker", fontName="LexiSans", fontSize=10, leading=14, alignment=TA_CENTER, textColor=ACCENT, spaceAfter=10),
            "subtitle": ParagraphStyle("subtitle", fontName="LexiSerif-Italic", fontSize=13, leading=18, alignment=TA_CENTER, textColor=MUTED),
            "meta": ParagraphStyle("meta", fontName="LexiSans", fontSize=9, leading=13, alignment=TA_CENTER, textColor=MUTED),
            "letter": ParagraphStyle("letter", fontName="LexiSerif-Bold", fontSize=22, leading=26, textColor=ACCENT, spaceBefore=6, spaceAfter=6),
            "head": ParagraphStyle("head", fontName="LexiSerif", fontSize=9.4, leading=12.4, textColor=INK, spaceBefore=5),
            "body": ParagraphStyle("body", fontName="LexiSerif", fontSize=8.8, leading=11.6, textColor=INK, leftIndent=8),
            "example": ParagraphStyle("example", fontName="LexiSerif-Italic", fontSize=8.6, leading=11.2, textColor=INK, leftIndent=8, spaceBefore=1.5),
            "trans": ParagraphStyle("trans", fontName="LexiSerif", fontSize=8.4, leading=11, textColor=MUTED, leftIndent=8),
        }

    def _title_flowables(self, dialect, count, st):
        today = date.today().strftime("%d %B %Y")
        parts = [Spacer(1, 70 * mm)]
        if dialect.cluster:
            parts.append(Paragraph(esc(dialect.cluster.upper()) + " LANGUAGE CLUSTER", st["kicker"]))
        parts += [
            Paragraph(esc(dialect.name), st["title"]),
            Spacer(1, 6 * mm),
            Paragraph("A community dictionary", st["subtitle"]),
            Spacer(1, 40 * mm),
        ]
        if dialect.region:
            parts.append(Paragraph(esc(dialect.region), st["meta"]))
        parts += [
            Paragraph(f"{count} published entr{'y' if count == 1 else 'ies'} · Generated {today}", st["meta"]),
            Paragraph("Lexi-Poly · Indigenous Language Documentation Platform", st["meta"]),
            Spacer(1, 10 * mm),
            Paragraph(
                "Abbreviations: BM — Bahasa Melayu (Malay); EN — English; "
                "n. noun · v. verb · adj. adjective · adv. adverb · pron. pronoun · prep. preposition · "
                "conj. conjunction · interj. interjection · num. numeral · clf. classifier · part. particle · "
                "det. determiner · phr. phrase",
                st["meta"],
            ),
        ]
        return parts

    def _image(self, loader, max_w):
        try:
            data = loader()
            if not data:
                return None
            reader = ImageReader(io.BytesIO(data))
            iw, ih = reader.getSize()
            scale = min(max_w / iw, (24 * mm) / ih, 1.0)
            img = Image(io.BytesIO(data), width=iw * scale, height=ih * scale)
            img.hAlign = "LEFT"
            return img
        except Exception:  # a broken image must never break the whole export
            return None

    def _entry(self, e, st, include_images, col_w):
        head = f"<b>{esc(e.headword)}</b>"
        if e.ipa:
            ipa = esc(e.ipa).strip("/[] ")
            head += f' <font name="LexiSans" color="#5C635E">/{ipa}/</font>'
        abbr = POS_ABBR.get(e.part_of_speech, e.part_of_speech)
        if abbr:
            head += f" <i>{esc(abbr)}</i>"
        flow = [HeadwordParagraph(head, st["head"], e.headword)]
        if e.definition_ms:
            flow.append(Paragraph(f'<font name="LexiSans-Bold" size="6.8" color="#2F5D50">BM</font>  {esc(e.definition_ms)}', st["body"]))
        if e.definition_en:
            flow.append(Paragraph(f'<font name="LexiSans-Bold" size="6.8" color="#2F5D50">EN</font>  {esc(e.definition_en)}', st["body"]))
        if e.example_sentence:
            flow.append(Paragraph(f"◆ {esc(e.example_sentence)}", st["example"]))
            if e.example_ms:
                flow.append(Paragraph(f"BM: {esc(e.example_ms)}", st["trans"]))
            if e.example_en:
                flow.append(Paragraph(f"EN: {esc(e.example_en)}", st["trans"]))
        if include_images and e.image_loaders:
            img = self._image(e.image_loaders[0], col_w * 0.55)
            if img:
                img.hAlign = "LEFT"
                flow += [Spacer(1, 2), img]
        return KeepTogether(flow)

    def render(self, dialect, entries, options):
        font_dir = self.font_dir
        if font_dir is None:
            from django.conf import settings  # lazy, so the template can be tested without Django

            font_dir = settings.PDF_FONT_DIR
        register_fonts(font_dir)
        st = self.styles()
        include_images = options.get("include_images", True)
        buffer = io.BytesIO()
        doc = _Doc(
            buffer, dialect,
            title=f"{dialect.name} Dictionary", author="Lexi-Poly", subject="Community dictionary",
        )
        col_w = doc.pageTemplates[1].frames[0].width

        story = self._title_flowables(dialect, len(entries), st)
        story += [NextPageTemplate("Body"), PageBreak()]

        ordered = sorted(entries, key=lambda e: (e.headword.casefold(), e.headword))
        current = None
        for e in ordered:
            first = (e.headword[:1] or "#").upper()
            letter = first if first in dialect.alphabet else "#"
            if letter != current:
                current = letter
                story += [CondPageBreak(40 * mm), Paragraph(letter, st["letter"])]
            story.append(self._entry(e, st, include_images, col_w))

        if not ordered:
            story.append(Paragraph("No published entries yet.", st["body"]))
        doc.build(story)
        return buffer.getvalue()
