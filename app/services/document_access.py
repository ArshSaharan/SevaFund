"""Who may have an uploaded document read.

The automatic check quotes the documents it is given (app/services/rag.py finds them by file name alone), so whoever can
name a file can read it. Files are therefore named after their owner, and a request may only name its sender's files.
"""
import re
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, status

from app.models.user import User
from app.services import rag


# What upload_name makes: the owner's ID first.
STORED_NAME = re.compile(r"(\d+)-[0-9a-f]{32}\.(?:pdf|txt|md)", re.IGNORECASE)


def upload_name(user_id: int, suffix: str) -> str:
    """Carries the owner's ID, so that ownership can be checked without a database record."""
    return f"{user_id}-{uuid.uuid4().hex}{suffix}"


def _stored_name(file_url: str) -> Optional[str]:
    """The name of the uploaded file this address would read, found the same way as in rag.retrieve_evidence."""
    name = Path(file_url.split("?", 1)[0]).name
    path = (rag.UPLOAD_DIR / name).resolve()
    return path.name if name and path.parent == rag.UPLOAD_DIR.resolve() and path.is_file() else None


def own_documents(documents: Optional[List[Dict[str, Any]]], user: Optional[User]) -> List[Dict[str, Any]]:
    """The same documents, with addresses that can't be a file blanked.  Refuses the request if one is somebody else's.

    Files stored before names carried an owner can't be matched to anyone, so they are refused here too; fundraisers that
    already use them keep working, because their stored references don't pass through this function.
    """
    checked = []
    for document in documents or []:
        file_url = document.get("file_url")
        try:
            name = _stored_name(file_url)
        except (AttributeError, OSError, ValueError):       # not text, too long, or with a null byte
            file_url, name = "", None
        if not name and STORED_NAME.search(file_url or ""):
            # Otherwise the fundraiser would count a document that nobody can ever check.
            raise HTTPException(status_code=status.HTTP_409_CONFLICT,
                                detail="A document is no longer on the server. Please remove it and upload it again.")
        if name and not (user and name.startswith(f"{user.id}-")):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only use documents that you uploaded.")
        checked.append({**document, "file_url": file_url})
    return checked
