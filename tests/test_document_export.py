import zipfile
from io import BytesIO

from app.services.document_export import markdown_to_docx_bytes


def test_docx_tables_contain_cells():
    markdown = """# Export test

| Method | Path |
| --- | --- |
| GET | /rides |
| POST | /rides |
"""
    content = markdown_to_docx_bytes(markdown, "export-test")

    assert content.startswith(b"PK")

    with zipfile.ZipFile(BytesIO(content)) as archive:
        document_xml = archive.read("word/document.xml").decode("utf-8")
        assert "<w:tbl>" in document_xml
        assert document_xml.count("<w:tc>") >= 4
        assert "GET" in document_xml
        assert "POST" in document_xml
