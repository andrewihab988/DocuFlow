"""Detect and normalize HLD/LLD section boundaries in generated Markdown."""

from __future__ import annotations

import re
from dataclasses import dataclass

_HEADING_LINE_RE = re.compile(r"^(#{1,6})\s+(.+)$")


@dataclass(frozen=True)
class DocumentHeading:
    index: int
    level: int
    text: str


def find_markdown_headings(documentation: str) -> list[DocumentHeading]:
    headings: list[DocumentHeading] = []
    offset = 0
    for line in documentation.splitlines():
        match = _HEADING_LINE_RE.match(line)
        if match:
            headings.append(
                DocumentHeading(
                    index=offset,
                    level=len(match.group(1)),
                    text=match.group(2).strip(),
                )
            )
        offset += len(line) + 1
    return headings


def is_hld_heading_text(text: str) -> bool:
    return bool(re.search(r"\bHLD\b", text, re.IGNORECASE)) or bool(
        re.search(r"High[-\s]Level Design", text, re.IGNORECASE)
    )


def is_lld_heading_text(text: str) -> bool:
    return bool(re.search(r"\bLLD\b", text, re.IGNORECASE)) or bool(
        re.search(r"Low[-\s]Level Design", text, re.IGNORECASE)
    )


def _is_lld_subsection_heading(text: str) -> bool:
    return bool(re.match(r"1\.\s+Database Schema\b", text, re.IGNORECASE)) or bool(
        re.match(r"Database Schema\b", text, re.IGNORECASE)
    )


def get_hld_start_index(documentation: str) -> int | None:
    for heading in find_markdown_headings(documentation):
        if heading.level == 1 and is_hld_heading_text(heading.text):
            return heading.index

    for heading in find_markdown_headings(documentation):
        if heading.level <= 2 and is_hld_heading_text(heading.text):
            return heading.index

    return None


def get_lld_start_index(documentation: str) -> int | None:
    headings = find_markdown_headings(documentation)
    hld_start = get_hld_start_index(documentation)

    for heading in headings:
        if heading.level == 1 and is_lld_heading_text(heading.text):
            return heading.index

    for heading in headings:
        if hld_start is not None and heading.index <= hld_start:
            continue
        if heading.level <= 2 and is_lld_heading_text(heading.text):
            return heading.index

    for heading in headings:
        if hld_start is not None and heading.index <= hld_start:
            continue
        if heading.level <= 2 and _is_lld_subsection_heading(heading.text):
            return heading.index

    top_level = [heading for heading in headings if heading.level == 1]
    if len(top_level) >= 2:
        second = top_level[1]
        if hld_start is None or second.index > hld_start:
            return second.index

    return None


def _has_explicit_lld_heading(documentation: str) -> bool:
    for heading in find_markdown_headings(documentation):
        if heading.level <= 2 and is_lld_heading_text(heading.text):
            return True
    return False


def normalize_document_sections(markdown: str, project_name: str) -> str:
    if _has_explicit_lld_heading(markdown):
        return markdown

    headings = find_markdown_headings(markdown)
    hld_start = get_hld_start_index(markdown)
    canonical_heading = f"# {project_name.strip() or 'Project'} — Low-Level Design (LLD)"

    for heading in headings:
        if hld_start is not None and heading.index <= hld_start:
            continue
        if heading.level <= 2 and _is_lld_subsection_heading(heading.text):
            before = markdown[: heading.index].rstrip()
            after = markdown[heading.index :].lstrip()
            return f"{before}\n\n{canonical_heading}\n\n{after}"

    top_level = [heading for heading in headings if heading.level == 1]
    if len(top_level) >= 2:
        candidate = top_level[1]
        if hld_start is None or candidate.index > hld_start:
            line = markdown[candidate.index :].split("\n", 1)[0]
            if line:
                return markdown.replace(line, canonical_heading, 1)

    return markdown
