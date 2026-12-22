"""Room for uploaded documents: how much one account may store, and which files nobody needs any more.

A file's name carries its owner (document_access.upload_name), so the folder itself says who uses how much, and no database
table is needed.  docs/document_storage.md says what is kept, for how long, and why.
"""
import datetime
import json
import logging
import os
import shutil
import subprocess
import sys
import threading
from pathlib import Path
from typing import Iterator, List, NamedTuple, Set

from anyio import CapacityLimiter
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.campaign import Campaign
from app.models.dev_hybrid_v4 import DevHybridV4Record
from app.models.user import User
from app.models.verification import VerificationAudit
from app.services import pdf_check
from app.services.document_access import STORED_NAME, upload_name

logger = logging.getLogger(__name__)
# pypdf describes a damaged file by quoting it, so the automatic check would write patients' documents into the server's log.
logging.getLogger("pypdf").setLevel(logging.CRITICAL)
MB = 1024 * 1024
MAX_STORED = 200 * MB               # per account, in all its fundraisers together
MAX_FILES = 100
KEEP_FREE = 1024 * MB               # the database is often on the same disk, and donations matter more than uploads
# Sign-in ends after 7 days, and the form with it, so an older file that no fundraiser names can't be sent any more.
ABANDONED_AFTER = datetime.timedelta(days=14)
FILE_CHECKS = CapacityLimiter(4)     # PDFs opened at the same moment; the others wait
_one_at_a_time = threading.Lock()   # so that uploads at the same moment can't pass the limit together


class StoredFile(NamedTuple):
    path: Path
    owner: int
    size: int
    stored_at: datetime.datetime


def stored_files(folder: Path) -> Iterator[StoredFile]:
    """Files that this app named.  Anything else in the folder is left alone: older uploads have no owner in their name."""
    if not folder.is_dir():
        return
    with os.scandir(folder) as entries:
        for entry in entries:
            name = STORED_NAME.fullmatch(entry.name)
            if name and entry.is_file(follow_symlinks=False):
                info = entry.stat(follow_symlinks=False)
                yield StoredFile(Path(entry.path), int(name.group(1)), info.st_size,
                                 datetime.datetime.fromtimestamp(info.st_mtime, datetime.timezone.utc))


def open_pdf(content: bytes) -> int:
    """Lets a separate process try, with a limit on its time and without the app's secrets.  See pdf_check.py."""
    env = {name: os.environ[name] for name in ("PATH", "LD_LIBRARY_PATH", "SYSTEMROOT") if name in os.environ}
    try:
        code = subprocess.run([sys.executable, "-I", pdf_check.__file__], input=content, env=env, timeout=30,
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode
    except subprocess.TimeoutExpired:
        return pdf_check.TOO_HEAVY
    if code < 0:                                        # stopped by the system for using too much
        return pdf_check.TOO_HEAVY
    if code not in (pdf_check.FINE, pdf_check.UNREADABLE, pdf_check.TOO_HEAVY):
        raise RuntimeError(f"pdf_check.py doesn't work on this server (exit code {code})")
    return code


def check_content(suffix: str, content: bytes) -> None:
    """Refuses a file that isn't what its name says, or that the automatic check couldn't open."""
    if suffix == ".pdf":
        if not content.startswith(b"%PDF-"):
            raise HTTPException(415, "The uploaded file is not a valid PDF")
        result = open_pdf(content)
        if result == pdf_check.TOO_HEAVY:
            raise HTTPException(415, "This PDF takes too long to read. Please send only the pages that matter, or save it again as a "
                                     "simpler PDF.")
        if result == pdf_check.UNREADABLE:
            raise HTTPException(415, "This PDF can't be opened. It may be damaged or need a password. Please save it again without one.")
        return
    try:
        text = content.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise HTTPException(415, "Text documents must use UTF-8 encoding") from exc
    if "\0" in text:
        raise HTTPException(415, "This file isn't a text document")


def store(folder: Path, owner: int, suffix: str, content: bytes) -> str:
    """Saves the file under a name of our own, readable only by the server's own account, and returns that name."""
    with _one_at_a_time:
        folder.mkdir(mode=0o700, parents=True, exist_ok=True)
        sizes = [file.size for file in stored_files(folder) if file.owner == owner]
        if len(sizes) >= MAX_FILES or sum(sizes) + len(content) > MAX_STORED:
            raise HTTPException(status.HTTP_409_CONFLICT,
                                f"Your account has no room for this document. It can hold {MAX_FILES} documents and "
                                f"{MAX_STORED // MB} MB in total.")
        if shutil.disk_usage(folder).free - len(content) < KEEP_FREE:
            logger.error("Uploads are refused: the disk that holds them is almost full.")
            raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Documents can't be stored right now. Please try again later.")
        path = folder / upload_name(owner, suffix)
        try:
            with open(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as file:
                file.write(content)
        except OSError:
            path.unlink(missing_ok=True)                # never leave half a document
            raise
        return path.name


# ---- What may be deleted ----

class WrongPlace(RuntimeError):
    """The folder and the database don't belong together, so nothing can be said about what is still needed."""


class Review(NamedTuple):
    needed: List[StoredFile]        # named by a fundraiser or by the record of a check, whatever became of it
    recent: List[StoredFile]        # may still be in a form that somebody is filling in
    abandoned: List[StoredFile]


def names_on_record(db: Session) -> Set[str]:
    """Every stored file that a fundraiser, the record of a check or an experiment's record mentions in any way."""
    columns = (Campaign.proof_documents_json, VerificationAudit.detailed_analysis_json, DevHybridV4Record.record_json,
               DevHybridV4Record.decision_json, DevHybridV4Record.previous_records_json)
    return {match.group().lower() for column in columns for (text,) in db.query(column).filter(column.isnot(None)).yield_per(200)
            for match in STORED_NAME.finditer(text)}


def attached_names(db: Session) -> Set[str]:
    """Only the files that fundraisers were really given: titles and quotes could say anything."""
    names = set()
    for (text,) in db.query(Campaign.proof_documents_json).filter(Campaign.proof_documents_json.isnot(None)).yield_per(200):
        for document in json.loads(text):
            names |= {match.group().lower() for match in STORED_NAME.finditer(document.get("file_url") or "")}
    return names


def review(folder: Path, db: Session, now: datetime.datetime) -> Review:
    files = list(stored_files(folder))                  # before the database, so that a new fundraiser's files are seen in it
    on_record, accounts = names_on_record(db), {id for (id,) in db.query(User.id)}
    missing = attached_names(db) - {file.path.name for file in files}
    strangers = {file.owner for file in files} - accounts
    if missing or strangers:
        raise WrongPlace(f"{len(missing)} documents of fundraisers are not in this folder, and {len(strangers)} owners of files are "
                         "not in this database. Is it the right folder and the right database?")
    found = Review([], [], [])
    for file in files:
        group = (found.needed if file.path.name in on_record
                 else found.recent if now - file.stored_at < ABANDONED_AFTER else found.abandoned)
        group.append(file)
    return found
