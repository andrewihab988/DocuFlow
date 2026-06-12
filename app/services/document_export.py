import base64
import re
import zipfile
from io import BytesIO

import markdown
from docx import Document
from docx.enum.text import WD_PARAGRAPH_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from docx.shared import Inches, Pt, RGBColor
from lxml import html as lxml_html
from PIL import Image

MARKDOWN_EXTENSIONS = ["tables", "fenced_code", "sane_lists"]
MAX_IMAGE_WIDTH_PX = 3200
DOCX_IMAGE_MAX_WIDTH = Inches(6.25)
DOCX_IMAGE_MAX_HEIGHT = Inches(5.0)
DATA_URL_PATTERN = re.compile(
    r"data:image/(?P<format>[a-zA-Z0-9.+-]+);base64,(?P<data>[A-Za-z0-9+/=\s]+)"
)
MARKDOWN_IMAGE_PATTERN = re.compile(
    r"!\[(?P<alt>[^\]]*)\]\((?P<src>data:image/[^)]+)\)"
)
MERMAID_FENCE_PATTERN = re.compile(
    r"```mermaid\s*\n.*?```", re.DOTALL | re.IGNORECASE
)
INVALID_XML_CHARS = re.compile(r"[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]")
HTML_PARSER = lxml_html.HTMLParser(encoding="utf-8")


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
        image.save(buffer, format="PNG", optimize=True)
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


def _extract_embedded_images(
    markdown_text: str,
) -> tuple[str, dict[str, tuple[str, bytes]]]:
    """Replace huge data-URL markdown images with short placeholder links."""
    store: dict[str, tuple[str, bytes]] = {}
    counter = 0

    def _replace(match: re.Match[str]) -> str:
        nonlocal counter
        alt = match.group("alt")
        raw, _ = _decode_data_url(match.group("src"))
        key = f"docuflow-image://{counter}"
        store[key] = (alt, raw)
        counter += 1
        return f"![{alt}]({key})"

    return MARKDOWN_IMAGE_PATTERN.sub(_replace, markdown_text), store


def _remove_remaining_mermaid_fences(markdown_text: str) -> str:
    def _replace(_: re.Match[str]) -> str:
        return "\n> Diagram could not be rendered for export.\n"

    return MERMAID_FENCE_PATTERN.sub(_replace, markdown_text)


def _markdown_to_html(markdown_text: str) -> str:
    cleaned = _remove_remaining_mermaid_fences(markdown_text)
    return markdown.markdown(cleaned, extensions=MARKDOWN_EXTENSIONS)


def _resolve_image_bytes(
    src: str, image_store: dict[str, tuple[str, bytes]]
) -> bytes | None:
    if src in image_store:
        return image_store[src][1]
    if src.startswith("data:"):
        raw, _ = _decode_data_url(src)
        return raw
    return None


def _row_cells(row) -> list:
    """Return direct th/td children (findall does not work on lxml HTML fragments)."""
    return row.xpath("./th|./td")


def _set_cell_border(cell, **kwargs) -> None:
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_borders = OxmlElement("w:tcBorders")
    for edge, value in kwargs.items():
        element = OxmlElement(f"w:{edge}")
        element.set(qn("w:val"), value.get("val", "single"))
        element.set(qn("w:sz"), str(value.get("sz", 4)))
        element.set(qn("w:color"), value.get("color", "D1D5DB"))
        tc_borders.append(element)
    tc_pr.append(tc_borders)


def _validate_docx_bytes(content: bytes) -> bytes:
    if not content.startswith(b"PK"):
        raise ValueError("Generated Word file is invalid.")
    with zipfile.ZipFile(BytesIO(content)) as archive:
        corrupt_entry = archive.testzip()
        if corrupt_entry:
            raise ValueError(f"Generated Word file is corrupt: {corrupt_entry}")
        required = {
            "[Content_Types].xml",
            "word/document.xml",
            "word/_rels/document.xml.rels",
        }
        names = set(archive.namelist())
        missing = required - names
        if missing:
            raise ValueError(f"Generated Word file is missing parts: {missing}")

        document_xml = archive.read("word/document.xml").decode("utf-8")
        if "<w:tbl>" in document_xml and "<w:tc>" not in document_xml:
            raise ValueError("Generated Word file contains an invalid empty table.")

    Document(BytesIO(content))
    return content


def _configure_doc_page(doc: Document) -> None:
    section = doc.sections[0]
    section.top_margin = Inches(0.9)
    section.bottom_margin = Inches(0.9)
    section.left_margin = Inches(1.0)
    section.right_margin = Inches(1.0)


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


def _add_inline_runs(paragraph, element, image_store: dict[str, tuple[str, bytes]]) -> None:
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
            run.font.name = "Courier New"
            run.font.size = Pt(10)
            run.font.color.rgb = RGBColor(30, 41, 59)
        elif tag == "a":
            run = paragraph.add_run(text)
            run.font.color.rgb = RGBColor(37, 99, 235)
            run.underline = True
        elif tag == "img":
            _add_image_to_doc(
                paragraph.part.document,
                child.get("src", ""),
                child.get("alt", ""),
                image_store,
            )
        else:
            _add_inline_runs(paragraph, child, image_store)

        if child.tail:
            paragraph.add_run(_sanitize_text(child.tail))


def _add_image_to_doc(
    doc: Document,
    src: str,
    alt: str,
    image_store: dict[str, tuple[str, bytes]],
) -> None:
    if not src:
        return
    try:
        raw = _resolve_image_bytes(src, image_store)
        if raw is None:
            raise ValueError("Image not found.")

        stream, width_px, height_px = _prepare_image_bytes(raw)
        width_in, _ = _image_display_size_inches(width_px, height_px)

        doc.add_picture(stream, width=Inches(width_in))
        paragraph = doc.paragraphs[-1]
        paragraph.alignment = WD_PARAGRAPH_ALIGNMENT.CENTER
        paragraph.paragraph_format.space_before = Pt(10)
        paragraph.paragraph_format.space_after = Pt(4)

        store_alt = image_store.get(src, (alt, raw))[0]
        clean_alt = _sanitize_text(alt or store_alt)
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
    run.font.name = "Courier New"
    run.font.size = Pt(9)
    run.font.color.rgb = RGBColor(30, 41, 59)


def _add_table(doc: Document, element) -> None:
    rows = element.xpath(".//tr")
    if not rows:
        return

    row_cells = [_row_cells(row) for row in rows]
    col_count = max((len(cells) for cells in row_cells), default=0)
    if col_count == 0:
        text = _sanitize_text(element.text_content().strip())
        if text:
            paragraph = doc.add_paragraph(text)
            paragraph.paragraph_format.space_after = Pt(8)
        return

    table = doc.add_table(rows=len(rows), cols=col_count)
    border = {"val": "single", "sz": 4, "color": "D1D5DB"}

    for row_index, cells in enumerate(row_cells):
        for col_index, cell in enumerate(cells):
            target = table.rows[row_index].cells[col_index]
            target.text = _sanitize_text(cell.text_content().strip())
            _set_cell_border(
                target,
                top=border,
                bottom=border,
                left=border,
                right=border,
            )
            if cell.tag.lower() == "th":
                for cell_paragraph in target.paragraphs:
                    for run in cell_paragraph.runs:
                        run.bold = True


def _add_list(
    doc: Document,
    element,
    ordered: bool,
    image_store: dict[str, tuple[str, bytes]],
) -> None:
    for index, item in enumerate(element.findall("./li"), start=1):
        paragraph = doc.add_paragraph()
        paragraph.paragraph_format.left_indent = Inches(0.25)
        paragraph.paragraph_format.space_after = Pt(4)
        prefix = f"{index}. " if ordered else "\u2022 "
        paragraph.add_run(prefix)

        nested_paragraphs = item.findall("./p")
        if nested_paragraphs:
            _add_inline_runs(paragraph, nested_paragraphs[0], image_store)
        else:
            _add_inline_runs(paragraph, item, image_store)


def _add_blockquote(
    doc: Document,
    element,
    image_store: dict[str, tuple[str, bytes]],
) -> None:
    paragraph = doc.add_paragraph()
    paragraph.paragraph_format.left_indent = Inches(0.2)
    paragraph.paragraph_format.space_before = Pt(6)
    paragraph.paragraph_format.space_after = Pt(10)
    _add_inline_runs(paragraph, element, image_store)
    for run in paragraph.runs:
        run.italic = True
        run.font.color.rgb = RGBColor(71, 85, 105)


def _add_html_element(
    doc: Document,
    element,
    image_store: dict[str, tuple[str, bytes]],
) -> None:
    tag = element.tag.lower() if isinstance(element.tag, str) else ""

    if tag in {"h1", "h2", "h3", "h4", "h5", "h6"}:
        level = min(int(tag[1]), 4)
        _add_heading(doc, element.text_content().strip(), level)
    elif tag == "p":
        imgs = element.findall(".//img")
        if imgs and element.text_content().strip() == "":
            for img in imgs:
                _add_image_to_doc(
                    doc,
                    img.get("src", ""),
                    img.get("alt", ""),
                    image_store,
                )
        else:
            paragraph = doc.add_paragraph()
            paragraph.paragraph_format.space_after = Pt(8)
            _add_inline_runs(paragraph, element, image_store)
    elif tag == "img":
        _add_image_to_doc(doc, element.get("src", ""), element.get("alt", ""), image_store)
    elif tag == "pre":
        code_el = element.find("./code")
        _add_code_block(doc, code_el if code_el is not None else element)
    elif tag == "ul":
        _add_list(doc, element, ordered=False, image_store=image_store)
    elif tag == "ol":
        _add_list(doc, element, ordered=True, image_store=image_store)
    elif tag == "table":
        _add_table(doc, element)
    elif tag == "blockquote":
        _add_blockquote(doc, element, image_store)
    elif tag == "hr":
        rule = doc.add_paragraph("-" * 24)
        rule.alignment = WD_PARAGRAPH_ALIGNMENT.CENTER
        rule.paragraph_format.space_before = Pt(12)
        rule.paragraph_format.space_after = Pt(12)
    else:
        text = _sanitize_text(element.text_content().strip())
        if text:
            paragraph = doc.add_paragraph(text)
            paragraph.paragraph_format.space_after = Pt(8)


def markdown_to_docx_bytes(markdown_text: str, title: str) -> bytes:
    del title  # Filename comes from the API layer; document uses markdown headings.

    markdown_text, image_store = _extract_embedded_images(markdown_text)
    html = _markdown_to_html(markdown_text)
    root = lxml_html.fragment_fromstring(html, create_parent="div", parser=HTML_PARSER)

    doc = Document()
    _configure_doc_page(doc)

    for child in root:
        _add_html_element(doc, child, image_store)

    buffer = BytesIO()
    doc.save(buffer)
    return _validate_docx_bytes(buffer.getvalue())
