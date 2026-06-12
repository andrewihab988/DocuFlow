import asyncio
import logging

from fastapi import APIRouter, HTTPException, status
from fastapi.responses import Response

from app.models.schemas import ExportDocumentRequest
from app.services.document_export import markdown_to_docx_bytes

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/export", tags=["export"])


def _safe_filename(title: str, extension: str) -> str:
    slug = "".join(ch if ch.isalnum() or ch in "-_" else "-" for ch in title.strip().lower())
    slug = "-".join(part for part in slug.split("-") if part) or "docuflow-export"
    return f"{slug}.{extension}"


@router.post("/docx")
async def export_docx(payload: ExportDocumentRequest) -> Response:
    try:
        content = await asyncio.to_thread(
            markdown_to_docx_bytes,
            payload.markdown,
            payload.title,
        )
    except Exception as exc:
        logger.exception("DOCX export failed")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Word export failed: {exc}",
        ) from exc

    filename = _safe_filename(payload.title, "docx")
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
