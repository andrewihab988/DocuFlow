from app.services.document_sections import (
    get_lld_start_index,
    normalize_document_sections,
)


def test_detects_low_level_without_hyphen():
    markdown = """# Ride Sharing Platform — High-Level Design (HLD)

## 1. Overview

---

# Ride Sharing Platform — Low Level Design (LLD)

## 1. Database Schema
"""
    assert get_lld_start_index(markdown) is not None


def test_inserts_lld_heading_before_database_schema_section():
    markdown = """# Ride Sharing Platform — High-Level Design (HLD)

## 6. Non-Functional Considerations
Done.

---

## 1. Database Schema
Tables here.
"""
    normalized = normalize_document_sections(markdown, "Ride Sharing Platform")
    assert "Low-Level Design (LLD)" in normalized
    assert get_lld_start_index(normalized) is not None
    assert normalized.index("Low-Level Design (LLD)") < normalized.index("Database Schema")


def test_uses_second_top_level_heading_as_lld():
    markdown = """# Ride Sharing Platform — High-Level Design (HLD)

Content.

# Ride Sharing Platform — Detailed Design

## 1. Database Schema
"""
    assert get_lld_start_index(markdown) is not None
