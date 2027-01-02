"""Word (.docx) dictionary export: cover page, then two-column A–Z sections.

Uses the same plain-data objects as the PDF templates, so both stay in step.
"""
import io
from collections import OrderedDict

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt

from .pdf_templates.base import ExportDialect, ExportEntry

POS_SHORT = {
    "noun": "n.", "verb": "v.", "adjective": "adj.", "adverb": "adv.", "pronoun": "pron.",
    "preposition": "prep.", "conjunction": "conj.", "interjection": "interj.", "numeral": "num.",
    "classifier": "clf.", "particle": "part.", "determiner": "det.", "phrase": "phr.", "other": "",
}
IPA_FONT = "Charis SIL"


def _set_columns(section, count, space_cm=0.8):
    sect_pr = section._sectPr
    cols = sect_pr.find(qn("w:cols"))
    if cols is None:
        cols = OxmlElement("w:cols")
        sect_pr.append(cols)
    cols.set(qn("w:num"), str(count))
    cols.set(qn("w:space"), str(int(space_cm * 567)))


def _letter_of(headword, alphabet):
    first = (headword or "?")[:1].upper()
    return first if first in alphabet else "#"


def _group(entries, alphabet):
    groups = OrderedDict((letter, []) for letter in alphabet)
    groups["#"] = []
    for e in sorted(entries, key=lambda x: (x.headword or "").lower()):
        groups[_letter_of(e.headword, alphabet)].append(e)
    return [(letter, items) for letter, items in groups.items() if items]


def _run(paragraph, text, bold=False, italic=False, size=None, font=None):
    run = paragraph.add_run(text)
    run.bold = bold
    run.italic = italic
    if size:
        run.font.size = Pt(size)
    if font:
        run.font.name = font
        run._element.rPr.rFonts.set(qn("w:eastAsia"), font)
    return run


def _tight(paragraph, before=0, after=2, left_cm=None):
    fmt = paragraph.paragraph_format
    fmt.space_before = Pt(before)
    fmt.space_after = Pt(after)
    if left_cm is not None:
        fmt.left_indent = Cm(left_cm)


def render_docx(dialect: ExportDialect, entries, include_images=True) -> bytes:
    doc = Document()
    base = doc.styles["Normal"]
    base.font.name = "Cambria"
    base.font.size = Pt(10)

    section = doc.sections[0]
    section.page_width, section.page_height = Cm(21.0), Cm(29.7)
    for side in ("left_margin", "right_margin", "top_margin", "bottom_margin"):
        setattr(section, side, Cm(2.0))

    # ---- cover page ----
    for _ in range(7):
        doc.add_paragraph()
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    _run(p, f"{dialect.name} Dictionary", bold=True, size=30)
    meta = " · ".join(part for part in (dialect.cluster, dialect.region) if part)
    if meta:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        _run(p, meta, italic=True, size=13)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    _run(p, f"{len(entries)} entries", size=11)
    doc.add_paragraph()
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    _run(p, "Add your front pages here (title page, foreword, how to use this dictionary).", italic=True, size=9)

    # ---- dictionary body, two columns ----
    body = doc.add_section(WD_SECTION.NEW_PAGE)
    _set_columns(body, 2)

    alphabet = dialect.alphabet or "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    for letter, items in _group(entries, alphabet):
        heading = doc.add_paragraph()
        _tight(heading, before=10, after=4)
        heading.paragraph_format.keep_with_next = True
        _run(heading, letter, bold=True, size=16)

        for entry in items:
            _write_entry(doc, entry, include_images)

    end = doc.add_section(WD_SECTION.NEW_PAGE)
    _set_columns(end, 1)
    p = doc.add_paragraph()
    _run(p, "Back pages", bold=True, size=14)
    p = doc.add_paragraph()
    _run(
        p,
        "This dictionary was compiled with Pikamus. Add acknowledgements, the contributors' list "
        "and the editorial board here.",
        italic=True,
    )

    out = io.BytesIO()
    doc.save(out)
    return out.getvalue()


def _write_entry(doc, entry: ExportEntry, include_images):
    head = doc.add_paragraph()
    _tight(head, before=4, after=1)
    head.paragraph_format.keep_with_next = True
    _run(head, entry.headword, bold=True, size=11)
    if entry.ipa:
        _run(head, "  /" + entry.ipa.strip("/") + "/", font=IPA_FONT)
    pos = POS_SHORT.get(entry.part_of_speech, entry.part_of_speech)
    if pos:
        _run(head, "  " + pos, italic=True)

    for label, text in (("Malay", entry.definition_ms), ("English", entry.definition_en)):
        if text:
            p = doc.add_paragraph()
            _tight(p, after=1, left_cm=0.4)
            _run(p, f"{label}: ", italic=True, size=9)
            _run(p, text)

    if entry.example_sentence:
        p = doc.add_paragraph()
        _tight(p, after=1, left_cm=0.4)
        _run(p, entry.example_sentence, italic=True)
        for label, text in (("Malay", entry.example_ms), ("English", entry.example_en)):
            if text:
                _run(p, f"  {label}: ", size=9)
                _run(p, text, size=9)

    if include_images:
        for load in entry.image_loaders[:1]:
            data = load()
            if not data:
                continue
            try:
                p = doc.add_paragraph()
                _tight(p, after=2, left_cm=0.4)
                p.add_run().add_picture(io.BytesIO(data), width=Cm(3.5))
            except Exception:  # unreadable image: skip it rather than fail the whole export
                continue
