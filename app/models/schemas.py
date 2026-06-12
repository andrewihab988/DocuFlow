from pydantic import BaseModel, Field, model_validator


class DiagramModel(BaseModel):
    id: str = Field(..., description="Stable identifier, e.g. diagram-0.")
    title: str | None = Field(
        default=None,
        description="Nearest preceding Markdown heading, if any.",
    )
    diagram_type: str | None = Field(
        default=None,
        description="Inferred Mermaid diagram type (sequence, er, flowchart, etc.).",
    )
    source: str = Field(
        ...,
        min_length=1,
        description="Editable Mermaid source (without ```mermaid fences).",
    )


class GenerateDocsRequest(BaseModel):
    project_name: str = Field(
        ...,
        min_length=1,
        max_length=256,
        description="Human-readable name of the project being documented.",
    )
    business_requirements: str | None = Field(
        default=None,
        min_length=1,
        description=(
            "Business requirements, user stories, acceptance criteria, "
            "or functional specifications to drive the design."
        ),
    )
    input_context: str | None = Field(
        default=None,
        min_length=1,
        description="Source code or raw technical text to analyze and document.",
    )

    @model_validator(mode="after")
    def require_at_least_one_input(self) -> "GenerateDocsRequest":
        if not self.business_requirements and not self.input_context:
            raise ValueError(
                "At least one of business_requirements or input_context must be provided."
            )
        return self


class GenerateDocsResponse(BaseModel):
    project_name: str
    documentation: str = Field(
        ...,
        description="Generated Markdown containing HLD and LLD sections with Mermaid diagrams.",
    )
    diagrams: list[DiagramModel] = Field(
        default_factory=list,
        description="Extracted, individually editable Mermaid diagrams from the documentation.",
    )
    model: str


class UpdateDiagramRequest(BaseModel):
    documentation: str = Field(
        ...,
        min_length=1,
        description="Full Markdown document containing the diagram to update.",
    )
    source: str = Field(
        ...,
        min_length=1,
        description="Updated Mermaid source (without ```mermaid fences).",
    )


class UpdateDiagramResponse(BaseModel):
    documentation: str
    diagrams: list[DiagramModel]
    updated_diagram_id: str


class ModifyDiagramRequest(BaseModel):
    source: str = Field(
        ...,
        min_length=1,
        description="Current Mermaid source to modify (without fences).",
    )
    modification_instruction: str = Field(
        ...,
        min_length=1,
        description="Natural-language instruction describing how to change the diagram.",
    )
    project_name: str | None = Field(
        default=None,
        description="Optional project name for additional context.",
    )
    documentation: str | None = Field(
        default=None,
        description="When provided with diagram_id, apply the modified diagram to this document.",
    )
    diagram_id: str | None = Field(
        default=None,
        description="Diagram to replace when documentation is supplied.",
    )

    @model_validator(mode="after")
    def validate_apply_target(self) -> "ModifyDiagramRequest":
        if bool(self.documentation) ^ bool(self.diagram_id):
            raise ValueError(
                "documentation and diagram_id must both be provided to apply changes."
            )
        return self


class ModifyDiagramResponse(BaseModel):
    source: str = Field(..., description="Revised Mermaid source (without fences).")
    model: str
    documentation: str | None = Field(
        default=None,
        description="Updated Markdown when documentation and diagram_id were supplied.",
    )
    diagrams: list[DiagramModel] | None = Field(
        default=None,
        description="Re-extracted diagrams when changes were applied to documentation.",
    )
    updated_diagram_id: str | None = None


class ExportDocumentRequest(BaseModel):
    markdown: str = Field(
        ...,
        min_length=1,
        description="Markdown document to export, with diagram images already embedded.",
    )
    title: str = Field(
        default="documentation",
        min_length=1,
        max_length=256,
        description="Document title used for the exported filename.",
    )
