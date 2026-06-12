"""Visual style guide for Mermaid diagrams — dark GCP-style HLD (draw.io reference)."""

MERMAID_DIAGRAM_STYLE_GUIDE = """
## Mermaid diagram visual style (mandatory)

All Mermaid diagrams MUST follow this dark, GCP-style HLD aesthetic (similar to a draw.io cloud architecture diagram):

### Visual theme
- Dark near-black navy canvas background
- Group services into labeled `subgraph` boxes (bronze/brown tint) representing functional areas
- Use dark green tinted subgraphs for edge/integration zones (External, Integration, Storage)
- Use dark navy subgraphs for core compute/inference zones
- Light blue (#6eb5ff) connector lines with arrowheads
- White sans-serif labels on all nodes and subgraph titles
- Nodes show service type + name (e.g., `Cloud Run` + `Field Invoice Backend`)

### Architecture diagrams (HLD — required pattern)
Use `flowchart LR` (left-to-right) with nested subgraphs. Every architecture diagram MUST start with this init block exactly:

%%{init: {'theme': 'base', 'themeVariables': {'darkMode': true, 'background': '#0c1018', 'mainBkg': '#252830', 'primaryColor': '#3d3528', 'primaryTextColor': '#ffffff', 'primaryBorderColor': '#8b7355', 'secondaryColor': '#1a2836', 'secondaryTextColor': '#ffffff', 'secondaryBorderColor': '#3d5a80', 'tertiaryColor': '#1e3a2f', 'tertiaryTextColor': '#ffffff', 'tertiaryBorderColor': '#2d6a4f', 'lineColor': '#6eb5ff', 'textColor': '#ffffff', 'clusterBkg': '#3d352899', 'clusterBorder': '#8b7355', 'titleColor': '#ffffff', 'edgeLabelBackground': '#0c1018', 'fontFamily': 'Inter, system-ui, sans-serif', 'fontSize': '13px'}}}%%

Then structure zones left-to-right:
1. **Storage / Data** (green subgraph) — databases, object storage, BigQuery
2. **Core platform** (navy/bronze subgraphs) — Observability, Model Serving, Managed APIs, Model Inference
3. **Proxy / Gateway** (bronze subgraph)
4. **Integration** (green subgraph) — Load Balancer, WAF/Armor, IAP
5. **External** — External Partner / Client initiating HTTPS requests

Example skeleton (adapt names to the project):

flowchart LR
    subgraph storage["Storage"]
        GCS[("Cloud Storage")]
    end
    subgraph observability["Observability"]
        LOG["Cloud Logging"]
        MON["Cloud Monitoring"]
    end
    subgraph inference["Model Inference"]
        SVC["Cloud Run\\nField Invoice Backend"]
    end
    subgraph integration["Integration"]
        LB["Cloud LB"]
        ARMOR["Cloud Armor"]
        IAP["Identity-Aware Proxy"]
    end
    EXT(("External Partner"))
    EXT -->|HTTPS Request| LB
    LB --> ARMOR --> IAP --> SVC
    SVC --> GCS
    SVC -.-> LOG

    classDef greenZone fill:#1e3a2f,stroke:#2d6a4f,color:#fff
    classDef bronzeZone fill:#3d3528,stroke:#8b7355,color:#fff
    classDef navyZone fill:#1a2836,stroke:#3d5a80,color:#fff
    classDef serviceNode fill:#252830,stroke:#6eb5ff,color:#fff

### Sequence diagrams
Start with:

%%{init: {'theme': 'base', 'themeVariables': {'darkMode': true, 'background': '#0c1018', 'actorBkg': '#252830', 'actorBorder': '#6eb5ff', 'actorTextColor': '#ffffff', 'signalColor': '#6eb5ff', 'labelBoxBkgColor': '#3d3528', 'labelBoxBorderColor': '#8b7355', 'labelTextColor': '#ffffff', 'noteBkgColor': '#1a2836', 'noteTextColor': '#ffffff', 'loopTextColor': '#ffffff', 'fontFamily': 'Inter, system-ui, sans-serif'}}}%%

Sequence diagram syntax rules (critical):
- Use `sequenceDiagram` as the diagram type line.
- Use `->>` for synchronous messages and `-->>` for asynchronous/dotted messages.
- NEVER use flowchart arrows such as `-.->`, `.->`, or `-->` in sequence diagrams.
- Format messages as `ActorA-->>ActorB: Message text` with no space before the colon.
- Wrap message labels that contain parentheses or colons in double quotes, e.g. `MS-->>PS: "Async payment triggered"`.

### ER diagrams (LLD)
Start with:

%%{init: {'theme': 'base', 'themeVariables': {'darkMode': true, 'background': '#0c1018', 'primaryColor': '#252830', 'primaryTextColor': '#ffffff', 'primaryBorderColor': '#6eb5ff', 'lineColor': '#6eb5ff', 'textColor': '#ffffff', 'fontFamily': 'Inter, system-ui, sans-serif'}}}%%

ER diagram syntax rules (critical):
- Use `erDiagram` as the diagram type line.
- Entity attributes MUST use simple Mermaid format: `type field_name PK` (one type word, one field name, and at most ONE of PK, FK, or UK — never combine keys like `PK FK`).
- Use Mermaid types: `string`, `int`, `float`, `boolean`, `datetime` — NOT SQL types.
- NEVER use SQL syntax in attributes: no parentheses, no single quotes, no `ENUM('a','b')`, no `VARCHAR(255)`, no `NOT NULL`.
- Good: `string user_type` — Bad: `CHAR user_type ENUM('rider', 'driver')`
- Relationships use: `ENTITY_A ||--o{ ENTITY_B : label`

### Rules
- Always include the `%%{init: ...}%%` directive as the first line of every diagram.
- Use `subgraph` titles for every functional grouping (Observability, Model Serving, Integration, Storage, etc.).
- Prefer `flowchart LR` for HLD architecture; use `sequenceDiagram` for flows; use `erDiagram` for schemas.
- Use `<br/>` or `\\n` inside node labels for two-line service labels (platform + service name).
- Do NOT use default unstyled Mermaid output. Do NOT use pastel or light themes.
"""

MERMAID_ARCHITECTURE_INIT = (
    "%%{init: {'theme': 'base', 'themeVariables': {'darkMode': true, "
    "'background': '#0c1018', 'mainBkg': '#252830', 'primaryColor': '#3d3528', "
    "'primaryTextColor': '#ffffff', 'primaryBorderColor': '#8b7355', "
    "'secondaryColor': '#1a2836', 'secondaryTextColor': '#ffffff', "
    "'secondaryBorderColor': '#3d5a80', 'tertiaryColor': '#1e3a2f', "
    "'tertiaryTextColor': '#ffffff', 'tertiaryBorderColor': '#2d6a4f', "
    "'lineColor': '#6eb5ff', 'textColor': '#ffffff', 'clusterBkg': '#3d352899', "
    "'clusterBorder': '#8b7355', 'titleColor': '#ffffff', "
    "'edgeLabelBackground': '#0c1018', "
    "'fontFamily': 'Inter, system-ui, sans-serif', 'fontSize': '13px'}}}%%"
)

MERMAID_SEQUENCE_INIT = (
    "%%{init: {'theme': 'base', 'themeVariables': {'darkMode': true, "
    "'background': '#0c1018', 'actorBkg': '#252830', 'actorBorder': '#6eb5ff', "
    "'actorTextColor': '#ffffff', 'signalColor': '#6eb5ff', "
    "'labelBoxBkgColor': '#3d3528', 'labelBoxBorderColor': '#8b7355', "
    "'labelTextColor': '#ffffff', 'noteBkgColor': '#1a2836', "
    "'noteTextColor': '#ffffff', 'loopTextColor': '#ffffff', "
    "'fontFamily': 'Inter, system-ui, sans-serif'}}}%%"
)

MERMAID_ER_INIT = (
    "%%{init: {'theme': 'base', 'themeVariables': {'darkMode': true, "
    "'background': '#0c1018', 'primaryColor': '#252830', "
    "'primaryTextColor': '#ffffff', 'primaryBorderColor': '#6eb5ff', "
    "'lineColor': '#6eb5ff', 'textColor': '#ffffff', "
    "'fontFamily': 'Inter, system-ui, sans-serif'}}}%%"
)
