# docuflow-backend/app/routers/docs.py
import asyncio
import logging

from fastapi import APIRouter, HTTPException, status
from google.genai.errors import APIError

from app.config import settings
from app.models.schemas import (
    DiagramModel,
    GenerateDocsRequest,
    GenerateDocsResponse,
    ModifyDiagramRequest,
    ModifyDiagramResponse,
    UpdateDiagramRequest,
    UpdateDiagramResponse,
)
from app.services.diagram_service import extract_diagrams, replace_diagram
from app.services.diagram_theme import apply_diagram_theme
from app.services.doc_generator import DocGeneratorService

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1", tags=["documentation"])
_doc_generator = DocGeneratorService()


def _diagram_models_from_markdown(markdown: str) -> list[DiagramModel]:
    return [
        DiagramModel(
            id=d.id,
            title=d.title,
            diagram_type=d.diagram_type,
            source=d.source,
        )
        for d in extract_diagrams(markdown)
    ]


def _handle_gemini_error(exc: APIError) -> HTTPException:
    logger.exception("Gemini API error")
    if exc.code == 503:
        return HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "The AI engine is currently experiencing high demand. "
                "Please try again in a few moments."
            ),
        )
    return HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail=f"Gemini API error: {exc.message}",
    )


@router.post("/generate-docs", response_model=GenerateDocsResponse)
async def generate_docs(payload: GenerateDocsRequest) -> GenerateDocsResponse:
    try:
        documentation = await asyncio.to_thread(
            _doc_generator.generate,
            project_name=payload.project_name,
            business_requirements=payload.business_requirements,
            input_context=payload.input_context,
        )
    except APIError as exc:
        raise _handle_gemini_error(exc) from exc
    except Exception as exc:
        logger.exception("Unexpected error during doc generation")
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    return GenerateDocsResponse(
        project_name=payload.project_name,
        documentation=documentation,
        diagrams=_diagram_models_from_markdown(documentation),
        model=settings.gemini_model,
    )


@router.put("/diagrams/{diagram_id}", response_model=UpdateDiagramResponse)
async def update_diagram(
    diagram_id: str,
    payload: UpdateDiagramRequest,
) -> UpdateDiagramResponse:
    if not diagram_id.startswith("diagram-") or not diagram_id.removeprefix("diagram-").isdigit():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="diagram_id must be in the form diagram-<index>.",
        )

    try:
        updated_documentation = replace_diagram(
            payload.documentation,
            diagram_id=diagram_id,
            new_source=apply_diagram_theme(payload.source),
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    return UpdateDiagramResponse(
        documentation=updated_documentation,
        diagrams=_diagram_models_from_markdown(updated_documentation),
        updated_diagram_id=diagram_id,
    )


@router.post("/diagrams/modify", response_model=ModifyDiagramResponse)
async def modify_diagram(payload: ModifyDiagramRequest) -> ModifyDiagramResponse:
    try:
        revised_source = await asyncio.to_thread(
            _doc_generator.modify_diagram,
            source=payload.source,
            modification_instruction=payload.modification_instruction,
            project_name=payload.project_name,
        )
    except APIError as exc:
        raise _handle_gemini_error(exc) from exc
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc
    except Exception as exc:
        logger.exception("Unexpected error during diagram modification")
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    response = ModifyDiagramResponse(
        source=revised_source,
        model=settings.gemini_model,
    )

    if payload.documentation and payload.diagram_id:
        try:
            updated_documentation = replace_diagram(
                payload.documentation,
                diagram_id=payload.diagram_id,
                new_source=revised_source,
            )
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(exc),
            ) from exc

        response.documentation = updated_documentation
        response.diagrams = _diagram_models_from_markdown(updated_documentation)
        response.updated_diagram_id = payload.diagram_id

    return response
