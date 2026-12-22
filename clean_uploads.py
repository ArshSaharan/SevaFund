"""Lists uploaded documents that no fundraiser uses, and deletes them only with --delete.  See docs/document_storage.md.

    python clean_uploads.py             shows what would go
    python clean_uploads.py --delete    deletes it
"""
import argparse
import datetime
import os
import sys

from dotenv import load_dotenv
from sqlalchemy.exc import SQLAlchemyError


def main() -> int:
    parser = argparse.ArgumentParser(description="Lists or deletes uploaded documents that no fundraiser uses.")
    parser.add_argument("--delete", action="store_true", help="delete them; without this, nothing is changed")
    options = parser.parse_args()

    load_dotenv()
    if not os.getenv("DATABASE_URL", "").strip():
        print("DATABASE_URL is not set, so this can't know which documents are still needed. Nothing was deleted.")
        return 2
    from app.database import SessionLocal
    from app.services import rag
    from app.services.document_storage import ABANDONED_AFTER, MB, WrongPlace, review
    try:
        with SessionLocal() as db:
            found = review(rag.UPLOAD_DIR, db, datetime.datetime.now(datetime.timezone.utc))
    except (WrongPlace, SQLAlchemyError) as error:
        reason = error if isinstance(error, WrongPlace) else f"The database can't be read ({type(error).__name__})."
        print(f"{reason} Nothing was deleted.")
        return 2

    print(f"{len(found.needed)} documents belong to fundraisers and stay. {len(found.recent)} are newer than "
          f"{ABANDONED_AFTER.days} days and stay for now.")
    for file in found.abandoned:
        if options.delete:
            file.path.unlink(missing_ok=True)
        print(f"{'deleted' if options.delete else 'unused '}  {file.path.name}  stored {file.stored_at:%Y-%m-%d}  {file.size} bytes")
    total = sum(file.size for file in found.abandoned) / MB
    print(f"{len(found.abandoned)} unused documents, {total:.1f} MB{', deleted' if options.delete else '. Nothing was deleted'}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
