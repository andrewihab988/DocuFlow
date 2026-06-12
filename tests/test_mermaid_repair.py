from app.services.mermaid_validator import normalize_mermaid_blocks, repair_mermaid_fences, trim_mermaid_source


def test_repair_closes_mermaid_before_next_heading():
    markdown = """## 3. System Architecture

```mermaid
flowchart LR
    A --> B
    class LOG,MON navyZone;
## 4. Core Components

User Service: Manages user accounts.
"""
    repaired = repair_mermaid_fences(markdown)
    assert repaired.count("```mermaid") == 1
    assert repaired.count("```") == 2
    assert "## 4. Core Components" in repaired
    assert "User Service: Manages user accounts." in repaired
    assert repaired.index("```\n## 4.") < repaired.index("User Service")


def test_normalize_includes_repair():
    markdown = """```mermaid
graph TD
    X --> Y
## Next section
"""
    normalized = normalize_mermaid_blocks(markdown)
    assert normalized.startswith("```mermaid\n")
    assert "\n```\n## Next section" in normalized


def test_repair_splits_class_line_with_markdown_heading():
    markdown = """## 3. Architecture

```mermaid
flowchart LR
    RIDER_APP --> LB
    class LB,ARMOR gateway ## 4. Core Components
* **User Service:** Manages users.

## 5. Sequence Diagrams
"""
    repaired = repair_mermaid_fences(markdown)
    assert repaired.count("```mermaid") == 1
    assert "## 4. Core Components" in repaired
    assert "* **User Service:**" in repaired
    assert "## 5. Sequence Diagrams" in repaired
    assert repaired.index("```\n## 4.") < repaired.index("## 5.")


def test_trim_mermaid_source_stops_at_markdown_heading():
    source = """flowchart LR
    A --> B
    class LB,ARMOR gateway ## 4. Core Components
* **User Service:** text"""
    trimmed = trim_mermaid_source(source)
    assert "## 4." not in trimmed
    assert "User Service" not in trimmed
    assert "class LB,ARMOR gateway" in trimmed
