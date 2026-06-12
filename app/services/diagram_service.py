import re
from dataclasses import dataclass

from app.services.mermaid_validator import normalize_mermaid_blocks, trim_mermaid_source

_MERMAID_BLOCK_PATTERN = re.compile(
    r"```mermaid\s*\n(.*?)```",
    re.DOTALL,
)
_HEADING_PATTERN = re.compile(r"^#{1,3}\s+(.+)$", re.MULTILINE)
_DIAGRAM_ID_PATTERN = re.compile(r"^diagram-\d+$")


@dataclass
class ExtractedDiagram:
    id: str
    source: str
    title: str | None
    diagram_type: str | None


def infer_diagram_type(source: str) -> str | None:
    first_line = source.strip().splitlines()[0].strip() if source.strip() else ""
    if not first_line:
        return None

    lowered = first_line.lower()
    if lowered.startswith("sequencediagram"):
        return "sequence"
    if lowered.startswith("erdiagram"):
        return "er"
    if lowered.startswith("classdiagram"):
        return "class"
    if lowered.startswith("flowchart") or lowered.startswith("graph"):
        return "flowchart"
    if lowered.startswith("statediagram"):
        return "state"
    if lowered.startswith("gantt"):
        return "gantt"
    return first_line.split()[0] if first_line else None


def infer_diagram_title(markdown: str, block_start: int) -> str | None:
    preceding = markdown[:block_start]
    headings = list(_HEADING_PATTERN.finditer(preceding))
    if not headings:
        return None
    return headings[-1].group(1).strip()


def extract_diagrams(markdown: str) -> list[ExtractedDiagram]:
    normalized = normalize_mermaid_blocks(markdown)
    diagrams: list[ExtractedDiagram] = []

    for index, match in enumerate(_MERMAID_BLOCK_PATTERN.finditer(normalized)):
        source = trim_mermaid_source(match.group(1).strip("\n"))
        diagrams.append(
            ExtractedDiagram(
                id=f"diagram-{index}",
                source=source,
                title=infer_diagram_title(normalized, match.start()),
                diagram_type=infer_diagram_type(source),
            )
        )

    return diagrams


def replace_diagram(markdown: str, diagram_id: str, new_source: str) -> str:
    if not _DIAGRAM_ID_PATTERN.match(diagram_id):
        raise ValueError(f"Invalid diagram_id: {diagram_id}")

    index = int(diagram_id.removeprefix("diagram-"))
    normalized = normalize_mermaid_blocks(markdown)
    matches = list(_MERMAID_BLOCK_PATTERN.finditer(normalized))

    if index >= len(matches):
        raise ValueError(f"Diagram {diagram_id} not found in documentation.")

    match = matches[index]
    cleaned_source = new_source.strip("\n")
    replacement = f"```mermaid\n{cleaned_source}\n```"

    return normalized[: match.start()] + replacement + normalized[match.end() :]
