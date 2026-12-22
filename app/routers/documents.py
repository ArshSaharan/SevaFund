from pathlib import Path
from typing import Optional

from anyio import to_thread
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.concurrency import run_in_threadpool

from app.models.user import User
from app.services import document_storage, rate_limit
from app.services.auth_dependencies import get_current_user
from app.services.rag import UPLOAD_DIR

router = APIRouter(prefix="/documents", tags=["Supporting documents"])
ALLOWED_TYPES = {"application/pdf": ".pdf", "text/plain": ".txt", "text/markdown": ".md"}
MAX_FILE_SIZE = 20 * 1024 * 1024


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    doc_type: str = Form("OTHER"),
    title: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user),
):
    """Store a beneficiary proof file for campaign-scoped retrieval."""
    suffix = Path(file.filename or "").suffix.lower()
    content_type = (file.content_type or "").lower()
    if suffix not in {".pdf", ".txt", ".md"} or content_type not in ALLOWED_TYPES:
        raise HTTPException(415, "Upload a PDF, TXT, or Markdown document")
    rate_limit.UPLOADS.use(current_user.id)
    content = await file.read(MAX_FILE_SIZE + 1)
    if not content or len(content) > MAX_FILE_SIZE:
        raise HTTPException(413, "Document must be between 1 byte and 20 MB")
    # Beside the main loop, so that other visitors don't wait for it.
    await to_thread.run_sync(document_storage.check_content, suffix, content, limiter=document_storage.FILE_CHECKS)
    stored_name = await run_in_threadpool(document_storage.store, UPLOAD_DIR, current_user.id, suffix, content)
    return {
        "doc_type": doc_type.upper(),
        "title": title or Path(file.filename or "Supporting document").stem,
        "file_url": f"/private-documents/{stored_name}",
        "verified": False,
    }
