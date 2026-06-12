import re

_MERMAID_FENCE_PATTERN = re.compile(
    r"```(?:\s*mermaid[^\n]*|{mermaid}|mermaid\s+\w+)\s*\n(.*?)```",
    re.DOTALL | re.IGNORECASE,
)

_SEQUENCE_ARROW_RE = re.compile(
    r"^(?P<indent>\s*)"
    r"(?P<left>[\w][\w\-./']*)"
    r"\s*"
    r"(?P<arrow>-\.->|--\.->|\.->|-->|->>|-->>|->|==>>|-x|--x)"
    r"(?P<suffix>[+-])?"
    r"\s*"
    r"(?P<right>[\w][\w\-./']*)"
    r"\s*:\s*"
    r"(?P<message>.+)$"
)

_NOTE_LINE_RE = re.compile(
    r"^(?P<indent>\s*)(?P<prefix>(?:note|Note)\s+.+\s*:\s*)(?P<text>.+)$",
    re.IGNORECASE,
)

_FLOWCHART_ARROWS = frozenset({"-.->", ".->", "--.->"})

_SEQUENCE_SKIP_PREFIXES = (
    "sequencediagram",
    "participant",
    "actor",
    "note",
    "loop",
    "alt",
    "else",
    "opt",
    "par",
    "and",
    "end",
    "rect",
    "activate",
    "deactivate",
    "title",
    "autonumber",
    "link",
    "class",
)


def normalize_mermaid_blocks(markdown: str) -> str:
    """Ensure every Mermaid block uses ```mermaid ... ``` fences exactly."""

    def _replace(match: re.Match[str]) -> str:
        diagram_body = match.group(1).strip("\n")
        return f"```mermaid\n{diagram_body}\n```"

    normalized = _MERMAID_FENCE_PATTERN.sub(_replace, markdown)

    indented_pattern = re.compile(
        r"^[ \t]{4,}```(?:\s*mermaid[^\n]*|{mermaid})\s*\n(.*?)^[ \t]{4,}```",
        re.DOTALL | re.MULTILINE | re.IGNORECASE,
    )
    normalized = indented_pattern.sub(_replace, normalized)

    return normalized


def is_sequence_diagram(source: str) -> bool:
    for line in source.splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("%%"):
            continue
        return stripped.lower().startswith("sequencediagram")
    return False


def _quote_label(text: str) -> str:
    text = text.strip()
    if not text:
        return text
    if text.startswith('"') and text.endswith('"'):
        return text
    if any(character in text for character in ("(", ")", ":", ",", ";")):
        return '"' + text.replace('"', "'") + '"'
    return text


def _fix_note_line(line: str) -> str:
    match = _NOTE_LINE_RE.match(line)
    if not match:
        return line
    parts = match.groupdict()
    return f"{parts['indent']}{parts['prefix']}{_quote_label(parts['text'])}"


def _fix_sequence_message_line(line: str) -> str:
    match = _SEQUENCE_ARROW_RE.match(line)
    if not match:
        return _fix_note_line(line)

    parts = match.groupdict()
    arrow = parts["arrow"]
    if arrow in _FLOWCHART_ARROWS or arrow == "-->":
        arrow = "-->>"
    elif arrow == "->":
        arrow = "->>"

    suffix = parts["suffix"] or ""
    message = _quote_label(parts["message"])
    return (
        f"{parts['indent']}{parts['left']}{arrow}{suffix}{parts['right']}: {message}"
    )


def sanitize_mermaid_source(source: str) -> str:
    """Fix common invalid Mermaid syntax produced by LLMs."""
    if not is_sequence_diagram(source):
        return source

    fixed_lines: list[str] = []
    for line in source.splitlines():
        stripped = line.strip().lower()
        if (
            not stripped
            or stripped.startswith("%%")
            or any(
                stripped.startswith(prefix)
                for prefix in _SEQUENCE_SKIP_PREFIXES
                if prefix != "note"
            )
        ):
            fixed_lines.append(line)
            continue
        fixed_lines.append(_fix_sequence_message_line(line))

    return "\n".join(fixed_lines)
