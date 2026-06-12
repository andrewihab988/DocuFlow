from app.services.mermaid_validator import sanitize_mermaid_source


def test_er_diagram_collapses_pk_fk_to_single_key():
    source = """erDiagram
    USERS {
        string user_id PK FK
        string license_number
    }
"""
    sanitized = sanitize_mermaid_source(source)
    assert "PK FK" not in sanitized
    assert "string user_id PK" in sanitized


def test_er_diagram_strips_sql_types_and_enum():
    source = """erDiagram
    USERS {
        VARCHAR user_id PK FK
        ENUM user_type
    }
"""
    sanitized = sanitize_mermaid_source(source)
    assert "ENUM" not in sanitized
    assert "VARCHAR" not in sanitized
    assert "string user_id PK" in sanitized
    assert "string user_type" in sanitized
