import re

from app.prompts.diagram_style import (
    MERMAID_ARCHITECTURE_INIT,
    MERMAID_ER_INIT,
    MERMAID_SEQUENCE_INIT,
)
from app.services.diagram_service import infer_diagram_type
from app.services.mermaid_validator import sanitize_mermaid_source, trim_mermaid_source

_INIT_PATTERN = re.compile(r"^\s*%%\{init:", re.IGNORECASE | re.MULTILINE)
_MERMAID_BLOCK_PATTERN = re.compile(
    r"```mermaid\s*\n(.*?)```",
    re.DOTALL,
)


def _init_for_type(diagram_type: str | None, source: str) -> str:
    lowered = source.strip().lower()
    first_line = lowered.splitlines()[0] if lowered else ""

    if diagram_type == "sequence" or first_line.startswith("sequencediagram"):
        return MERMAID_SEQUENCE_INIT
    if diagram_type == "er" or first_line.startswith("erdiagram"):
        return MERMAID_ER_INIT
    return MERMAID_ARCHITECTURE_INIT


def apply_diagram_theme(source: str) -> str:
    """Prepend dark GCP-style init directive when missing."""
    source = sanitize_mermaid_source(trim_mermaid_source(source.strip()))
    if _INIT_PATTERN.search(source):
        return source

    diagram_type = infer_diagram_type(source)
    init_block = _init_for_type(diagram_type, source)
    return f"{init_block}\n{source}"


def apply_themes_to_markdown(markdown: str) -> str:
    """Ensure every Mermaid block in a document uses the dark theme init."""

    def _themed_replace(match: re.Match[str]) -> str:
        body = sanitize_mermaid_source(match.group(1).strip("\n"))
        themed = apply_diagram_theme(body)
        return f"```mermaid\n{themed}\n```"

    return _MERMAID_BLOCK_PATTERN.sub(_themed_replace, markdown)
