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

_MERMAID_OPEN_RE = re.compile(r"^```\s*mermaid\b", re.IGNORECASE)

_MERMAID_LINE_PREFIXES = (
    "subgraph",
    "end",
    "class",
    "classdef",
    "style",
    "click",
    "linkstyle",
    "direction",
    "flowchart",
    "graph",
    "sequencediagram",
    "erdiagram",
    "participant",
    "actor",
    "state",
    "gantt",
    "pie",
    "gitgraph",
)


def _is_mermaid_content_line(line: str) -> bool:
    stripped = line.strip()
    if not stripped or stripped == "```":
        return True
    if stripped.startswith("%%"):
        return True

    lower = stripped.lower()
    if any(lower.startswith(prefix) for prefix in _MERMAID_LINE_PREFIXES):
        return True
    if re.search(r"(-->|---|-\.->|==>|o\{|\\|\[|\(\()", stripped):
        return True
    return False


def _is_markdown_resume_line(line: str) -> bool:
    stripped = line.strip()
    if not stripped:
        return False
    if stripped.startswith("#"):
        return True
    if stripped == "---":
        return True
    if re.match(r"^\d+\.\s+[A-Z]", stripped):
        return True
    if re.match(r"^[-*]\s+\*\*", stripped):
        return True
    if re.match(r"^[A-Z][\w\s/&]+:\s", stripped) and not _is_mermaid_content_line(line):
        return True
    return False


def _expand_compound_line(line: str) -> list[str]:
    heading_match = re.match(r"^(.+?\S)\s+(#{1,6}\s+\S.*)$", line)
    if heading_match and (
        _is_mermaid_content_line(heading_match.group(1))
        or re.search(
            r"(?:-->|---|classDef\s|class\s+\w|subgraph\s|flowchart\s|graph\s|sequenceDiagram|erDiagram)",
            heading_match.group(1),
            re.IGNORECASE,
        )
    ):
        return [heading_match.group(1), heading_match.group(2)]

    bullet_match = re.match(r"^(.+?\S)\s+(\*\s+\*\*.+)$", line)
    if bullet_match and (
        _is_mermaid_content_line(bullet_match.group(1))
        or re.search(
            r"(?:-->|---|classDef\s|class\s+\w|subgraph\s|flowchart\s|graph\s|sequenceDiagram|erDiagram)",
            bullet_match.group(1),
            re.IGNORECASE,
        )
    ):
        return [bullet_match.group(1), bullet_match.group(2)]

    embedded = re.search(
        r"\s+(?=(?:%%\{init|sequenceDiagram|erDiagram|flowchart\s+[A-Z]{2}|graph\s+[A-Z]{2}))",
        line,
        re.IGNORECASE,
    )
    if embedded and embedded.start() > 0:
        before = line[: embedded.start()].rstrip()
        after = line[embedded.start() :].strip()
        if before:
            return [before, *_expand_compound_line(after)]

    return [line]


def _expand_markdown_lines(markdown: str) -> list[str]:
    expanded: list[str] = []
    for line in markdown.splitlines():
        expanded.extend(_expand_compound_line(line))
    return expanded


def trim_mermaid_source(source: str) -> str:
    """Remove markdown prose accidentally captured inside a diagram block."""
    kept: list[str] = []
    for line in source.splitlines():
        for expanded in _expand_compound_line(line):
            stripped = expanded.strip()
            if not stripped:
                kept.append(expanded)
                continue
            if _is_markdown_resume_line(expanded) and not _is_mermaid_content_line(expanded):
                return "\n".join(kept).strip()
            kept.append(expanded)
    return "\n".join(kept).strip()


def repair_mermaid_fences(markdown: str) -> str:
    """Close unclosed ```mermaid blocks so following markdown renders normally."""
    lines = _expand_markdown_lines(markdown)
    result: list[str] = []
    in_mermaid = False

    for line in lines:
        if _MERMAID_OPEN_RE.match(line.strip()):
            in_mermaid = True
            result.append(line)
            continue

        if in_mermaid:
            if line.strip() == "```":
                in_mermaid = False
                result.append(line)
                continue
            if _is_markdown_resume_line(line) and not _is_mermaid_content_line(line):
                result.append("```")
                in_mermaid = False
                result.append(line)
                continue
            result.append(line)
            continue

        result.append(line)

    if in_mermaid:
        result.append("```")

    return "\n".join(result)


def normalize_mermaid_blocks(markdown: str) -> str:
    """Ensure every Mermaid block uses ```mermaid ... ``` fences exactly."""
    markdown = repair_mermaid_fences(markdown)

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


def is_er_diagram(source: str) -> bool:
    for line in source.splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("%%"):
            continue
        return stripped.lower().startswith("erdiagram")
    return False


def _is_entity_block_open(line: str) -> bool:
    stripped = line.strip()
    if not stripped.endswith("{"):
        return False
    if re.search(r"[-|]{2}", stripped):
        return False
    return bool(re.match(r'^[\w"]+\s*\{$|^[\w"]+\s+\w[\w\s"]*\{$', stripped))


_SQL_TYPE_MAP = {
    "char": "string",
    "varchar": "string",
    "text": "string",
    "uuid": "string",
    "enum": "string",
    "bigint": "int",
    "int": "int",
    "integer": "int",
    "smallint": "int",
    "boolean": "boolean",
    "bool": "boolean",
    "timestamp": "datetime",
    "datetime": "datetime",
    "date": "datetime",
    "decimal": "float",
    "float": "float",
    "double": "float",
    "numeric": "float",
}


_MERMAID_ER_TYPES = frozenset({"string", "int", "float", "boolean", "datetime"})


def _normalize_er_keys(raw_keys: list[str]) -> str:
    keys = [key.upper() for key in raw_keys]
    if len(keys) <= 1:
        return " ".join(keys)
    # Mermaid ER diagrams allow only one key per attribute (PK, FK, or UK).
    if "PK" in keys:
        return "PK"
    if "FK" in keys:
        return "FK"
    return keys[0]


def _sanitize_er_attribute_line(line: str) -> str:
    result = line.strip()
    keys = _normalize_er_keys(re.findall(r"\b(PK|FK|UK)\b", result, flags=re.IGNORECASE))
    result = re.sub(r"\b(PK|FK|UK)\b", "", result, flags=re.IGNORECASE).strip()

    result = re.sub(r"\bENUM\s*\([^)]*\)", "", result, flags=re.IGNORECASE)
    result = re.sub(r"\b([A-Za-z_]+)\s*\([^)]*\)", r"\1", result)
    result = result.replace("'", "").replace('"', "")
    result = re.sub(
        r"\b(NOT\s+NULL|NULL|DEFAULT|AUTO_INCREMENT|UNIQUE|CHECK)\b",
        "",
        result,
        flags=re.IGNORECASE,
    )

    parts = [part for part in result.split() if part]
    if not parts:
        return ""

    raw_type = parts[0].lower()
    if raw_type in _SQL_TYPE_MAP:
        mermaid_type = _SQL_TYPE_MAP[raw_type]
    elif raw_type in _MERMAID_ER_TYPES:
        mermaid_type = raw_type
    elif raw_type.isalpha():
        mermaid_type = raw_type
    else:
        mermaid_type = "string"
    field_name = parts[1] if len(parts) > 1 else "field"

    return " ".join(part for part in (mermaid_type, field_name, keys) if part)


def _sanitize_er_diagram(source: str) -> str:
    in_entity_block = False
    fixed_lines: list[str] = []

    for line in source.splitlines():
        stripped = line.strip()

        if _is_entity_block_open(line):
            in_entity_block = True
            fixed_lines.append(line)
            continue

        if stripped == "}":
            in_entity_block = False
            fixed_lines.append(line)
            continue

        if in_entity_block and stripped and not stripped.startswith("%%"):
            indent = re.match(r"^\s*", line).group(0) if re.match(r"^\s*", line) else "    "
            sanitized = _sanitize_er_attribute_line(stripped)
            fixed_lines.append(f"{indent}{sanitized}" if sanitized else line)
            continue

        fixed_lines.append(line)

    return "\n".join(fixed_lines)


def _sanitize_sequence_diagram(source: str) -> str:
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


def sanitize_mermaid_source(source: str) -> str:
    """Fix common invalid Mermaid syntax produced by LLMs."""
    if is_sequence_diagram(source):
        return _sanitize_sequence_diagram(source)
    if is_er_diagram(source):
        return _sanitize_er_diagram(source)
    return source
