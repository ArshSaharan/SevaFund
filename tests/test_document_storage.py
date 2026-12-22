"""Uploaded documents: what is accepted, how much, who can reach them, and what the clean-up may delete.  All synthetic."""
import asyncio
import datetime
import io
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import threading
import time
import uuid
import zlib
from pathlib import Path

import pytest
from pypdf import PdfWriter
from pypdf.generic import DictionaryObject, NameObject, StreamObject
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.database import Base
from app.models.campaign import Campaign
from app.models.user import User
from app.services import document_storage as storage
from routes import all_routes

ROOT = Path(__file__).resolve().parents[1]
NOW = datetime.datetime.now(datetime.timezone.utc)
FUNDRAISER = {"title": "Storage test fundraiser", "category": "MEDICAL", "goal_amount": 50000.0,
              "story": "A made-up fundraiser that is used only to test stored documents.", "city": "Pune"}


def pdf(password=None, pages=1):
    writer, out = PdfWriter(), io.BytesIO()
    for _ in range(pages):
        writer.add_blank_page(200, 200)
    if password:
        writer.encrypt(password, algorithm="AES-256")
    writer.write(out)
    return out.getvalue()


@pytest.fixture
def folder(monkeypatch, tmp_path):
    import app.routers.documents as documents
    import app.services.rag as rag
    place = tmp_path / "uploads"
    monkeypatch.setattr(rag, "UPLOAD_DIR", place)
    monkeypatch.setattr(documents, "UPLOAD_DIR", place)
    return place


def send(client, headers, name="note.txt", content=b"A short note.", kind="text/plain"):
    return client.post("/api/documents/upload", headers=headers, files={"file": (name, content, kind)})


def put(folder, owner, days_old, suffix=".txt"):
    folder.mkdir(exist_ok=True)
    path = folder / f"{owner}-{uuid.uuid4().hex}{suffix}"
    path.write_bytes(b"x" * 10)
    moment = (NOW - datetime.timedelta(days=days_old)).timestamp()
    os.utime(path, (moment, moment))
    return path


# ---- What is accepted ----

def test_a_pdf_that_opens_is_accepted(client, make_user, folder):
    _, headers = make_user()
    for content in (pdf(), pdf(pages=3)):
        assert send(client, headers, "scan.PDF", content, "application/pdf").status_code == 201


@pytest.mark.parametrize("name,content,kind", [
    ("page.pdf", b"<html><script>alert(1)</script></html>", "application/pdf"),
    ("program.pdf", b"MZ\x90\x00" + b"\0" * 60, "application/pdf"),
    ("only-the-first-line.pdf", b"%PDF-1.7\n", "application/pdf"),
    ("cut-off.pdf", pdf()[:120], "application/pdf"),
    ("no-pages.pdf", pdf(pages=0), "application/pdf"),
    ("locked.pdf", pdf(password="synthetic"), "application/pdf"),
    ("picture.txt", b"\x89PNG\r\n\x1a\n\xff\xd8", "text/plain"),
    ("binary.txt", b"abc\0def", "text/plain"),
    ("binary.md", b"\0" * 20, "text/markdown"),
    ("script.html", b"<script></script>", "text/html"),
    ("program.exe", b"MZ", "application/pdf"),
    ("two.pdf.exe", pdf(), "application/pdf"),
    ("no-ending", b"text", "text/plain"),
    ("scan.pdf", pdf(), "image/svg+xml"),
])
def test_a_file_that_is_not_what_it_says_is_refused_and_not_kept(client, make_user, folder, name, content, kind):
    _, headers = make_user()
    assert send(client, headers, name, content, kind).status_code == 415
    assert list(storage.stored_files(folder)) == [] and not (folder.exists() and list(folder.iterdir()))


def test_a_locked_pdf_says_what_to_do(client, make_user, folder):
    _, headers = make_user()
    assert "password" in send(client, headers, "a.pdf", pdf(password="synthetic"), "application/pdf").json()["detail"]


def test_a_damaged_pdf_does_not_write_its_content_into_the_log(client, make_user, folder, caplog):
    """pypdf quotes what it can't read."""
    from app.services import rag
    _, headers = make_user()
    good = pdf()
    page = good.index(b"/MediaBox")
    damaged = [good.replace(b"/Pages 2 0 R", b"/Pages 2 Asha Synthetic R"), good[:page] + b"<<Asha Synthetic" + good[page:],
               good.replace(b"/Root", b"/Asha Synthetic"), good.replace(b"startxref", b"Asha Synthetic")]
    caplog.set_level(0)
    folder.mkdir()
    for content in damaged:
        send(client, headers, "a.pdf", content, "application/pdf")
        path = folder / "read-by-the-check.pdf"
        path.write_bytes(content)
        try:
            rag.extract_document_text(path)
        except Exception:
            pass                                            # the automatic check passes over a file that it can't read
    assert "Asha" not in caplog.text


def heavy_pdf():
    """A few kilobytes that keep pypdf busy for minutes: one long page, shown again and again."""
    writer, out, page_text = PdfWriter(), io.BytesIO(), StreamObject()
    page_text._data = zlib.compress(b"BT /F1 9 Tf " + b"(a) Tj " * 600_000 + b"ET", 9)
    page_text[NameObject("/Filter")] = NameObject("/FlateDecode")
    shared = writer._add_object(page_text)
    font = DictionaryObject({NameObject("/Type"): NameObject("/Font"), NameObject("/Subtype"): NameObject("/Type1"),
                             NameObject("/BaseFont"): NameObject("/Helvetica")})
    for _ in range(40):
        page = writer.add_blank_page(200, 200)
        page[NameObject("/Contents")] = shared
        page[NameObject("/Resources")] = DictionaryObject({NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})})
    writer.write(out)
    return out.getvalue()


def test_a_small_pdf_that_takes_for_ever_to_read_is_refused(client, make_user, folder):
    """Regression: the automatic check reads the file in full, and used to hold up the whole server while it did."""
    _, headers = make_user()
    content, start = heavy_pdf(), time.monotonic()
    assert len(content) < 100_000
    res = send(client, headers, "a.pdf", content, "application/pdf")
    assert res.status_code == 415 and "too long" in res.json()["detail"]
    assert time.monotonic() - start < 20 and list(storage.stored_files(folder)) == []


def test_the_process_that_opens_a_pdf_gets_no_secrets(monkeypatch):
    seen = {}
    monkeypatch.setattr(storage.subprocess, "run", lambda *_, **options: seen.update(options) or subprocess.CompletedProcess([], 0))
    storage.open_pdf(b"%PDF-")
    assert set(seen["env"]) <= {"PATH", "LD_LIBRARY_PATH", "SYSTEMROOT"} and seen["timeout"] <= 30


def test_a_server_that_cannot_open_pdfs_does_not_blame_the_file(monkeypatch):
    monkeypatch.setattr(storage.subprocess, "run", lambda *_, **__: subprocess.CompletedProcess([], 1))
    with pytest.raises(RuntimeError):
        storage.check_content(".pdf", pdf())


def test_the_automatic_check_does_not_hold_up_other_visitors(monkeypatch):
    from app.services import automatic_check

    async def slow(**fundraiser):
        time.sleep(0.6)                                     # reading a document, without a pause
        return fundraiser["title"]
    monkeypatch.setattr(automatic_check.ai_verifier, "verify_campaign_request", slow)

    async def others():
        gaps, last = [], time.monotonic()
        while time.monotonic() - start < 0.5:
            await asyncio.sleep(0.01)
            gaps.append(time.monotonic() - last)
            last = time.monotonic()
        return max(gaps)

    async def both():
        return await asyncio.gather(automatic_check.run_check(title="x"), others())
    start = time.monotonic()
    result, longest_wait = asyncio.run(both())
    assert result == "x" and longest_wait < 0.3


def test_an_empty_or_too_large_file_is_refused(client, make_user, folder, monkeypatch):
    import app.routers.documents as documents
    monkeypatch.setattr(documents, "MAX_FILE_SIZE", 100)
    _, headers = make_user()
    assert send(client, headers, content=b"").status_code == 413
    assert send(client, headers, content=b"x" * 101).status_code == 413
    assert send(client, headers, content=b"x" * 100).status_code == 201


@pytest.mark.parametrize("name", ["../../app/main.txt", "..\\..\\x.txt", "/etc/passwd.txt", "a\0b.txt", ".txt.txt", "CON.txt",
                                  "x" * 3000 + ".txt", "\u202etxt.exe.txt", "'; DROP TABLE users; --.txt", "%2e%2e%2fx.txt"])
def test_the_name_somebody_gives_a_file_never_reaches_the_disk(client, make_user, folder, tmp_path, name):
    user, headers = make_user()
    res = send(client, headers, name)
    if res.status_code == 201:
        [path] = folder.iterdir()
        assert re.fullmatch(rf"{user.id}-[0-9a-f]{{32}}\.txt", path.name)
        assert res.json()["file_url"] == f"/private-documents/{path.name}"
    else:
        assert res.status_code == 415
    assert [p for p in tmp_path.rglob("*") if p.is_file() and p.parent != folder] == []


# ---- Who can reach them ----

def test_only_the_server_s_own_account_may_read_the_files(client, make_user, folder):
    _, headers = make_user()
    assert send(client, headers).status_code == 201
    [path] = folder.iterdir()
    assert stat.S_IMODE(folder.stat().st_mode) == 0o700 and stat.S_IMODE(path.stat().st_mode) == 0o600


def test_no_address_hands_out_a_document(client, make_user, folder):
    """Not even to its owner or a moderator.  A route that does so one day needs its own permission tests."""
    _, owner = make_user()
    _, admin = make_user("ADMIN")
    url = send(client, owner, content=b"Synthetic secret 5150").json()["file_url"]
    name = url.rsplit("/", 1)[1]
    for headers in ({}, owner, admin):
        for address in (url, f"/uploads/{name}", f"/api{url}", f"/api/documents/{name}", f"/api/documents/upload/{name}",
                        f"/static/{name}", f"/api/documents/..%2Fuploads%2F{name}"):
            res = client.get(address, headers=headers)
            assert res.status_code in (404, 405) and "5150" not in res.text, address
    assert {r.path for r in all_routes() if "document" in r.path} == {"/api/documents/upload"}


def test_a_document_that_is_gone_cannot_be_attached(client, db_session, make_user, folder):
    user, headers = make_user()
    before = db_session.query(Campaign).count()
    for address in (f"/private-documents/{user.id}-{'0' * 32}.pdf", f"{user.id}-{'A' * 32}.PDF"):
        documents = [{"doc_type": "OTHER", "title": "Gone", "file_url": address}]
        res = client.post("/api/campaigns", headers=headers, json={**FUNDRAISER, "proof_documents": documents})
        assert res.status_code == 409 and "upload it again" in res.json()["detail"]
    assert db_session.query(Campaign).count() == before


# ---- How much ----

def test_an_account_has_limited_room_and_others_are_not_affected(client, make_user, folder, monkeypatch):
    monkeypatch.setattr(storage, "MAX_STORED", 1000)
    _, one = make_user()
    _, two = make_user()
    assert send(client, one, content=b"x" * 600).status_code == 201
    refused = send(client, one, content=b"x" * 401)
    assert refused.status_code == 409 and "no room" in refused.json()["detail"]
    assert send(client, one, content=b"x" * 400).status_code == 201             # exactly full
    assert send(client, one, content=b"x").status_code == 409
    assert send(client, two, content=b"x" * 600).status_code == 201


def test_an_account_whose_number_starts_like_another_has_its_own_room(folder, monkeypatch):
    monkeypatch.setattr(storage, "MAX_FILES", 1)
    storage.store(folder, 12, ".txt", b"x")
    storage.store(folder, 1, ".txt", b"x")
    with pytest.raises(storage.HTTPException):
        storage.store(folder, 1, ".txt", b"x")


def test_uploads_at_the_same_moment_cannot_pass_the_limit_together(folder, monkeypatch):
    monkeypatch.setattr(storage, "MAX_FILES", 5)
    start, results = threading.Barrier(20), []

    def one():
        start.wait()
        try:
            results.append(bool(storage.store(folder, 7, ".txt", b"x")))
        except storage.HTTPException:
            results.append(False)
    threads = [threading.Thread(target=one) for _ in range(20)]
    [t.start() for t in threads], [t.join() for t in threads]
    assert sum(results) == 5 == len(list(folder.iterdir()))


def test_a_full_disk_stops_uploads_before_it_stops_donations(client, make_user, folder, monkeypatch, caplog):
    _, headers = make_user()
    monkeypatch.setattr(storage.shutil, "disk_usage", lambda _: shutil._ntuple_diskusage(10, 9, storage.KEEP_FREE))
    assert send(client, headers).status_code == 503
    assert "almost full" in caplog.text and list(folder.iterdir()) == []


def test_a_failed_write_leaves_no_half_document(folder, monkeypatch):
    class Full(io.BytesIO):
        def write(self, _):
            raise OSError(28, "No space left on device")
    real = os.open
    monkeypatch.setattr("builtins.open", lambda handle, *_: (os.close(handle), Full())[1])
    monkeypatch.setattr(os, "open", real)
    with pytest.raises(OSError):
        storage.store(folder, 7, ".txt", b"x")
    assert list(folder.iterdir()) == []


# ---- What the clean-up may delete ----

@pytest.fixture
def own_db():
    """A database for one test: the shared one already holds other tests' fundraisers."""
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        yield db
    engine.dispose()


@pytest.fixture
def stored(folder, own_db):
    """Files of every kind, for one account."""
    own_db.add(User(id=1, full_name="Test", email="one@site.test"))
    files = {"new": put(folder, 1, 13), "abandoned": put(folder, 1, 15)}
    for state in ("DRAFT", "PENDING_VERIFICATION", "ACTIVE", "FLAGGED", "PAUSED", "COMPLETED", "REJECTED"):
        files[state] = put(folder, 1, 900)
        own_db.add(Campaign(creator_id=1, title=state, category="MEDICAL", story="s", goal_amount=1, status=state,
                                proof_documents_json=json.dumps([{"file_url": f"/private-documents/{files[state].name}"}])))
    files["old name"] = folder / f"{uuid.uuid4().hex}.pdf"
    files["other"] = folder / "README"
    for name in ("old name", "other"):
        files[name].write_bytes(b"x")
        os.utime(files[name], (0, 0))
    own_db.commit()
    return files


def test_only_old_files_that_nothing_names_count_as_abandoned(folder, own_db, stored):
    found = storage.review(folder, own_db, NOW)
    assert [f.path for f in found.abandoned] == [stored["abandoned"]]
    assert [f.path for f in found.recent] == [stored["new"]]
    assert len(found.needed) == 7                                              # whatever became of the fundraiser


def test_a_file_named_only_in_the_record_of_a_check_is_kept(folder, own_db, stored):
    from app.models.verification import VerificationAudit
    campaign = own_db.query(Campaign).filter(Campaign.title == "ACTIVE").order_by(Campaign.id.desc()).first()
    record = json.dumps({"supporting_evidence": [{"file_url": f"/private-documents/{stored['abandoned'].name}"}]})
    own_db.add(VerificationAudit(campaign_id=campaign.id, overall_score=1, risk_level="LOW", recommendation="X", summary="s",
                                     plausibility_score=1, specificity_score=1, red_flag_score=1, documentation_score=1,
                                     detailed_analysis_json=record))
    own_db.commit()
    assert storage.review(folder, own_db, NOW).abandoned == []


def test_the_wrong_folder_or_database_is_noticed(folder, own_db, stored):
    stranger = put(folder, 99_999_999, 900)
    with pytest.raises(storage.WrongPlace, match="1 owners"):
        storage.review(folder, own_db, NOW)
    stranger.unlink()
    stored["ACTIVE"].unlink()
    with pytest.raises(storage.WrongPlace, match="1 documents"):
        storage.review(folder, own_db, NOW)


def test_a_document_s_title_cannot_stop_the_clean_up(folder, own_db, stored):
    document = {"title": f"5-{'0' * 32}.pdf", "file_url": f"/private-documents/{stored['new'].name}"}
    own_db.add(Campaign(creator_id=1, title="t", category="MEDICAL", story="s", goal_amount=1, proof_documents_json=json.dumps([document])))
    own_db.commit()
    assert [f.path for f in storage.review(folder, own_db, NOW).abandoned] == [stored["abandoned"]]


# ---- The command itself, on a copy of the app with its own database and folder ----

@pytest.fixture
def site(tmp_path):
    for name in ("app", "clean_uploads.py"):
        copy = shutil.copytree if (ROOT / name).is_dir() else shutil.copy
        copy(ROOT / name, tmp_path / name)
    env = {**os.environ, "DATABASE_URL": f"sqlite:///{tmp_path}/site.db", "PYTHONDONTWRITEBYTECODE": "1"}
    files = {"abandoned": put(tmp_path / "uploads", 1, 30), "used": put(tmp_path / "uploads", 1, 30)}

    def run(*arguments, **changes):
        return subprocess.run([sys.executable, *arguments], cwd=tmp_path, env={**env, **changes}, capture_output=True, text=True, timeout=60)
    made = run("-c", f"""
import json, app.main
from app.database import SessionLocal
from app.models.campaign import Campaign
from app.models.user import User
db = SessionLocal()
db.add(User(id=1, full_name="Test", email="one@site.test"))
db.add(Campaign(creator_id=1, title="t", category="MEDICAL", story="s", goal_amount=1,
                proof_documents_json=json.dumps([{{"file_url": "/private-documents/{files['used'].name}"}}])))
db.commit()""")
    assert made.returncode == 0, made.stderr[-500:]
    return run, files


def test_the_command_only_lists_until_told_to_delete(site):
    run, files = site
    listed = run("clean_uploads.py")
    assert listed.returncode == 0 and files["abandoned"].name in listed.stdout and "Nothing was deleted" in listed.stdout
    assert files["used"].name not in listed.stdout and all(path.exists() for path in files.values())
    assert run("clean_uploads.py", "--delete").returncode == 0
    assert not files["abandoned"].exists() and files["used"].exists()


@pytest.mark.parametrize("address", ["", "sqlite:///./empty.db"])
def test_the_command_deletes_nothing_without_the_right_database(site, address):
    run, files = site
    res = run("clean_uploads.py", "--delete", DATABASE_URL=address)
    assert res.returncode == 2 and "Nothing was deleted" in res.stdout, res.stdout + res.stderr[-300:]
    assert all(path.exists() for path in files.values())
