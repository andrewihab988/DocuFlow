import base64
import re
import zipfile
from io import BytesIO

import markdown
from docx import Document
from docx.enum.text import WD_PARAGRAPH_ALIGNMENT
from docx.shared import Inches, Pt, RGBColor
from lxml import html as lxml_html
from PIL import Image

MARKDOWN_EXTENSIONS = ["tables", "fenced_code", "nl2br", "sane_lists"]
MAX_IMAGE_WIDTH_PX = 3200
DOCX_IMAGE_MAX_WIDTH = Inches(6.25)
DOCX_IMAGE_MAX_HEIGHT = Inches(7.0)
DATA_URL_PATTERN = re.compile(
    r"data:image/(?P<format>[a-zA-Z0-9.+-]+);base64,(?P<data>[A-Za-z0-9+/=\s]+)"
)
INVALID_XML_CHARS = re.compile(r"[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]")


def _sanitize_text(value: str) -> str:
    if not value:
        return ""
    return INVALID_XML_CHARS.sub("", value)


def _decode_data_url(src: str) -> tuple[bytes, str]:
    match = DATA_URL_PATTERN.search(src)
    if not match:
        raise ValueError("Unsupported image source.")
    raw = base64.b64decode(match.group("data"))
    fmt = match.group("format").lower().replace("jpg", "jpeg")
    return raw, fmt


def _prepare_image_bytes(raw: bytes) -> tuple[BytesIO, int, int]:
    with Image.open(BytesIO(raw)) as image:
        width, height = image.size
        if width > MAX_IMAGE_WIDTH_PX:
            scale = MAX_IMAGE_WIDTH_PX / width
            image = image.resize(
                (MAX_IMAGE_WIDTH_PX, max(1, int(height * scale))),
                Image.Resampling.LANCZOS,
            )
            width, height = image.size

        if image.mode in ("RGBA", "LA", "P"):
            background = Image.new("RGB", image.size, (12, 16, 24))
            if image.mode == "P":
                image = image.convert("RGBA")
            alpha = image.split()[-1] if "A" in image.mode else None
            rgb = image.convert("RGB")
            if alpha:
                background.paste(rgb, mask=alpha)
            else:
                background = rgb
            image = background
        elif image.mode != "RGB":
            image = image.convert("RGB")

        buffer = BytesIO()
        image.save(buffer, format="PNG", compress_level=3)
        buffer.seek(0)
        return buffer, width, height


def _image_display_size_inches(
    width_px: int, height_px: int
) -> tuple[float, float]:
    width_in = min(DOCX_IMAGE_MAX_WIDTH.inches, width_px / 96)
    height_in = width_in * (height_px / width_px if width_px else 1)
    if height_in > DOCX_IMAGE_MAX_HEIGHT.inches:
        height_in = DOCX_IMAGE_MAX_HEIGHT.inches
        width_in = height_in * (width_px / height_px if height_px else 1)
    return width_in, height_in


def _optimize_embedded_images(markdown_text: str) -> str:
    def _replace(match: re.Match[str]) -> str:
        try:
            raw, _ = _decode_data_url(match.group(0))
            buffer, _, _ = _prepare_image_bytes(raw)
            encoded = base64.b64encode(buffer.getvalue()).decode("ascii")
            return f"data:image/png;base64,{encoded}"
        except Exception:
            return match.group(0)

    return DATA_URL_PATTERN.sub(_replace, markdown_text)


def _markdown_to_html(markdown_text: str) -> str:
    optimized = _optimize_embedded_images(markdown_text)
    return markdown.markdown(optimized, extensions=MARKDOWN_EXTENSIONS)


def _validate_docx_bytes(content: bytes) -> bytes:
    if not content.startswith(b"PK"):
        raise ValueError("Generated Word file is invalid.")
    with zipfile.ZipFile(BytesIO(content)) as archive:
        corrupt_entry = archive.testzip()
        if corrupt_entry:
            raise ValueError(f"Generated Word file is corrupt: {corrupt_entry}")
    return content


def _configure_doc_page(doc: Document) -> None:
    section = doc.sections[0]
    section.top_margin = Inches(0.9)
    section.bottom_margin = Inches(0.9)
    section.left_margin = Inches(1.0)
    section.right_margin = Inches(1.0)


def _add_title(doc: Document, title: str) -> None:
    paragraph = doc.add_paragraph()
    paragraph.alignment = WD_PARAGRAPH_ALIGNMENT.LEFT
    run = paragraph.add_run(_sanitize_text(title))
    run.bold = True
    run.font.size = Pt(22)
    run.font.color.rgb = RGBColor(26, 26, 46)
    paragraph.paragraph_format.space_after = Pt(14)


def _add_heading(doc: Document, text: str, level: int) -> None:
    sizes = {1: 20, 2: 16, 3: 13, 4: 12}
    colors = {
        1: RGBColor(26, 26, 46),
        2: RGBColor(45, 55, 72),
        3: RGBColor(74, 85, 104),
        4: RGBColor(74, 85, 104),
    }
    paragraph = doc.add_paragraph()
    run = paragraph.add_run(_sanitize_text(text))
    run.bold = True
    run.font.size = Pt(sizes.get(level, 12))
    run.font.color.rgb = colors.get(level, RGBColor(74, 85, 104))
    paragraph.paragraph_format.space_before = Pt(16 if level <= 2 else 12)
    paragraph.paragraph_format.space_after = Pt(8)


def _add_inline_runs(paragraph, element) -> None:
    if element.text:
        paragraph.add_run(_sanitize_text(element.text))

    for child in element:
        tag = child.tag.lower() if isinstance(child.tag, str) else ""
        text = _sanitize_text(child.text_content() or "")
        if tag in {"strong", "b"}:
            run = paragraph.add_run(text)
            run.bold = True
        elif tag in {"em", "i"}:
            run = paragraph.add_run(text)
            run.italic = True
        elif tag == "code":
            run = paragraph.add_run(text)
            run.font.name = "Consolas"
            run.font.size = Pt(10)
            run.font.color.rgb = RGBColor(30, 41, 59)
        elif tag == "a":
            run = paragraph.add_run(text)
            run.font.color.rgb = RGBColor(37, 99, 235)
            run.underline = True
        elif tag == "img":
            _add_image_to_doc(paragraph.part.document, child.get("src", ""), child.get("alt", ""))
        else:
            _add_inline_runs(paragraph, child)

        if child.tail:
            paragraph.add_run(_sanitize_text(child.tail))


def _add_image_to_doc(doc: Document, src: str, alt: str = "") -> None:
    if not src:
        return
    try:
        raw, _ = _decode_data_url(src)
        stream, width_px, height_px = _prepare_image_bytes(raw)
        width_in, _ = _image_display_size_inches(width_px, height_px)

        spacer = doc.add_paragraph()
        spacer.paragraph_format.space_before = Pt(10)
        spacer.paragraph_format.space_after = Pt(0)

        doc.add_picture(stream, width=Inches(width_in))
        paragraph = doc.paragraphs[-1]
        paragraph.alignment = WD_PARAGRAPH_ALIGNMENT.CENTER
        paragraph.paragraph_format.space_before = Pt(0)
        paragraph.paragraph_format.space_after = Pt(4)

        clean_alt = _sanitize_text(alt)
        if clean_alt:
            caption = doc.add_paragraph()
            caption.alignment = WD_PARAGRAPH_ALIGNMENT.CENTER
            caption.paragraph_format.space_after = Pt(14)
            run = caption.add_run(clean_alt)
            run.italic = True
            run.font.size = Pt(9)
            run.font.color.rgb = RGBColor(100, 116, 139)
        else:
            paragraph.paragraph_format.space_after = Pt(14)
    except Exception:
        doc.add_paragraph(f"[Diagram: {_sanitize_text(alt) or 'image unavailable'}]")


def _add_code_block(doc: Document, element) -> None:
    code = _sanitize_text(element.text_content().rstrip("\n"))
    paragraph = doc.add_paragraph()
    paragraph.paragraph_format.left_indent = Inches(0.15)
    paragraph.paragraph_format.space_before = Pt(6)
    paragraph.paragraph_format.space_after = Pt(10)
    run = paragraph.add_run(code)
    run.font.name = "Consolas"
    run.font.size = Pt(9)
    run.font.color.rgb = RGBColor(30, 41, 59)


def _add_table(doc: Document, element) -> None:
    rows = element.findall(".//tr")
    if not rows:
        return

    col_count = max(len(row.findall("./th|./td")) for row in rows)
    table = doc.add_table(rows=len(rows), cols=col_count)
    table.style = "Table Grid"
    table.autofit = True

    for row_index, row in enumerate(rows):
        cells = row.findall("./th|./td")
        for col_index, cell in enumerate(cells):
            target = table.rows[row_index].cells[col_index]
            target.text = _sanitize_text(cell.text_content().strip())
            if cell.tag.lower() == "th":
                for cell_paragraph in target.paragraphs:
                    for run in cell_paragraph.runs:
                        run.bold = True


def _add_list(doc: Document, element, ordered: bool) -> None:
    style = "List Number" if ordered else "List Bullet"
    for item in element.findall("./li"):
        paragraph = doc.add_paragraph(style=style)
        _add_inline_runs(paragraph, item)


def _add_blockquote(doc: Document, element) -> None:
    paragraph = doc.add_paragraph()
    paragraph.paragraph_format.left_indent = Inches(0.2)
    paragraph.paragraph_format.space_before = Pt(6)
    paragraph.paragraph_format.space_after = Pt(10)
    _add_inline_runs(paragraph, element)
    for run in paragraph.runs:
        run.italic = True
        run.font.color.rgb = RGBColor(71, 85, 105)


def _add_html_element(doc: Document, element) -> None:
    tag = element.tag.lower() if isinstance(element.tag, str) else ""

    if tag in {"h1", "h2", "h3", "h4", "h5", "h6"}:
        level = min(int(tag[1]), 4)
        _add_heading(doc, element.text_content().strip(), level)
    elif tag == "p":
        if element.find(".//img") is not None and element.text_content().strip() == "":
            for img in element.findall(".//img"):
                _add_image_to_doc(doc, img.get("src", ""), img.get("alt", ""))
        else:
            paragraph = doc.add_paragraph()
            paragraph.paragraph_format.space_after = Pt(8)
            _add_inline_runs(paragraph, element)
    elif tag == "img":
        _add_image_to_doc(doc, element.get("src", ""), element.get("alt", ""))
    elif tag == "pre":
        code_el = element.find("./code")
        _add_code_block(doc, code_el if code_el is not None else element)
    elif tag == "ul":
        _add_list(doc, element, ordered=False)
    elif tag == "ol":
        _add_list(doc, element, ordered=True)
    elif tag == "table":
        _add_table(doc, element)
    elif tag == "blockquote":
        _add_blockquote(doc, element)
    elif tag == "hr":
        rule = doc.add_paragraph("—" * 24)
        rule.alignment = WD_PARAGRAPH_ALIGNMENT.CENTER
        rule.paragraph_format.space_before = Pt(12)
        rule.paragraph_format.space_after = Pt(12)
    else:
        text = _sanitize_text(element.text_content().strip())
        if text:
            paragraph = doc.add_paragraph(text)
            paragraph.paragraph_format.space_after = Pt(8)


def markdown_to_docx_bytes(markdown_text: str, title: str) -> bytes:
    html = _markdown_to_html(markdown_text)
    root = lxml_html.fragment_fromstring(html, create_parent="div")

    doc = Document()
    _configure_doc_page(doc)
    _add_title(doc, title)

    for child in root:
        _add_html_element(doc, child)

    buffer = BytesIO()
    doc.save(buffer)
    return _validate_docx_bytes(buffer.getvalue())
