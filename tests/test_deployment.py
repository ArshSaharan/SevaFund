"""What a real server refuses, hides and limits.  The other tests run as a development server (tests/conftest.py)."""
import os
import re
import secrets
import subprocess
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware

from app import deployment
from app.body_limit import MAX_BODY, MAX_UPLOAD
from app.main import app

ROOT = Path(__file__).resolve().parents[1]
NO_ENV_FILE = "import dotenv; dotenv.load_dotenv = lambda *a, **k: False; "


def server_env(tmp_path, **changes):
    """A made-up real server's settings.  None leaves one out."""
    env = {**os.environ, "SECRET_KEY": secrets.token_urlsafe(48), "DATABASE_URL": f"sqlite:///{tmp_path / 'real.db'}",
           "CORS_ALLOWED_ORIGINS": "", "PYTHONPATH": str(ROOT), "APP_ENV": None, **changes}
    return {name: value for name, value in env.items() if value is not None}


def run(tmp_path, code, **changes):
    return subprocess.run([sys.executable, "-c", NO_ENV_FILE + code], cwd=tmp_path, env=server_env(tmp_path, **changes),
                          capture_output=True, text=True, timeout=120)


# ------------------------------------------------------------------ starting
@pytest.mark.parametrize("changes, reason", [
    ({"DATABASE_URL": None}, "DATABASE_URL is not set"),
    ({"SEVAFUND_DEV_HYBRID_V4": "1"}, "SEVAFUND_DEV_HYBRID_V4 is an experiment"),
    ({"FORWARDED_ALLOW_IPS": "*"}, "FORWARDED_ALLOW_IPS trusts every address"),
    ({"APP_ENV": "staging", "DATABASE_URL": None}, "DATABASE_URL is not set"),
    ({"SECRET_KEY": None}, "SECRET_KEY is not set"),
    ({"CORS_ALLOWED_ORIGINS": "*"}, "Wildcards are not accepted"),
])
def test_a_real_server_refuses_to_start(tmp_path, changes, reason):
    result = run(tmp_path, "import app.main", **changes)
    assert result.returncode != 0 and reason in result.stderr
    assert not list(tmp_path.iterdir()), "a refused start must not leave a database behind"


def test_a_real_server_says_what_is_switched_off_and_publishes_no_documentation(tmp_path):
    result = run(tmp_path, """
from fastapi.testclient import TestClient
from app.main import app
client = TestClient(app)
print([client.get(path).status_code for path in ("/docs", "/redoc", "/openapi.json", "/api/health")], client.get("/").json())
""")
    assert result.returncode == 0, result.stderr[-800:]
    assert "[404, 404, 404, 200] {'status': 'healthy'}" in result.stdout
    for name in ("RAZORPAY_KEY_ID", "RAZORPAY_WEBHOOK_SECRET", "GOOGLE_CLIENT_ID", "GEMINI_API_KEY"):
        assert name in result.stderr


def test_a_real_server_warns_about_test_payments_without_showing_the_keys(tmp_path):
    secret = secrets.token_hex(12)
    result = run(tmp_path, "import app.main", RAZORPAY_KEY_ID="rzp_test_madeupfortests", RAZORPAY_KEY_SECRET=secret)
    assert result.returncode == 0 and "test mode" in result.stderr
    assert secret not in result.stderr and "madeupfortests" not in result.stderr


def test_development_is_the_only_exception(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("APP_ENV", "Development ")
    deployment.check()
    for value in ("production", "prod", "dev", ""):
        monkeypatch.setenv("APP_ENV", value)
        with pytest.raises(deployment.UnsafeDeployment):
            deployment.check()


def test_run_py_and_the_sample_data_refuse_a_real_server(tmp_path):
    for script, reason in (("run.py", "development only"), ("seed_data.py", "Refusing to seed")):
        result = subprocess.run(
            [sys.executable, str(ROOT / script)], cwd=tmp_path, capture_output=True, text=True, timeout=60,
            env=server_env(tmp_path, APP_ENV="production", SEED_USER_PASSWORD="A-private-user-pass-42",
                           SEED_ADMIN_PASSWORD="A-private-admin-pass-42"))
        assert result.returncode != 0 and reason in result.stderr
    assert not (tmp_path / "real.db").exists()


def test_run_py_listens_on_this_computer_only():
    assert re.search(r'host="127\.0\.0\.1"', (ROOT / "run.py").read_text())


# ------------------------------------------------------------------ headers
def test_answers_are_never_stored_framed_or_run(client, make_user):
    _, headers = make_user()
    for res in (client.get("/api/auth/me", headers=headers), client.get("/api/campaigns"), client.get("/api/nothing"),
                client.post("/api/auth/login", json={}), client.post("/api/auth/login", content=b"x" * (MAX_BODY + 1))):
        assert res.headers["Cache-Control"] == "no-store"
        assert "default-src 'none'" in res.headers["Content-Security-Policy"]
        assert "frame-ancestors 'none'" in res.headers["Content-Security-Policy"]
        assert res.headers["X-Content-Type-Options"] == "nosniff"


# ------------------------------------------------------------------ size
def chunks(total):
    """A body sent bit by bit, without saying how long it will be."""
    piece = b"x" * 65536
    for _ in range(total // len(piece) + 1):
        yield piece


@pytest.mark.parametrize("path, limit", [("/api/auth/login", MAX_BODY), ("/api/donations/webhook", MAX_BODY),
                                         ("/api/documents/upload", MAX_UPLOAD)])
def test_a_body_that_is_too_big_is_refused(client, path, limit):
    said = client.post(path, content=b"x" * (limit + 1), headers={"Content-Type": "application/json"})
    form = "multipart/form-data; boundary=b" if "upload" in path else "application/json"
    unsaid = client.post(path, content=chunks(limit), headers={"Content-Type": form, "X-Razorpay-Signature": "x"})
    assert (said.status_code, said.json()["detail"]) == (413, "That is too large to send.")
    assert (unsaid.status_code, unsaid.json()["detail"]) == (413, "That is too large to send.")


def test_a_document_of_20_mb_still_fits(client, make_user, tmp_path, monkeypatch):
    import app.routers.documents as documents
    monkeypatch.setattr(documents, "UPLOAD_DIR", tmp_path)
    _, headers = make_user()

    def upload(size):
        return client.post("/api/documents/upload", headers=headers, data={"title": "Estimate"},
                           files={"file": ("a.txt", b"a" * size, "text/plain")}).status_code
    assert upload(documents.MAX_FILE_SIZE) == 201
    assert upload(documents.MAX_FILE_SIZE + 1) == 413


# ------------------------------------------------------------------ the visitor's address
def through(trusted, comes_from):
    return TestClient(ProxyHeadersMiddleware(app, trusted_hosts=trusted), client=(comes_from, 40000))


def fail_to_sign_in(visitor, forwarded, email="somebody@test.local"):
    return visitor.post("/api/auth/login", json={"email": email, "password": "wrong-password"},
                        headers={"X-Forwarded-For": forwarded}).status_code


def test_a_visitor_cannot_escape_a_limit_by_inventing_addresses(client):
    stranger = through("10.0.0.5", "203.0.113.9")
    codes = [fail_to_sign_in(stranger, f"198.51.100.{n}") for n in range(11)]
    assert codes == [401] * 10 + [429]


def test_visitors_behind_the_configured_proxy_are_told_apart(client):
    proxy = through("10.0.0.0/24", "10.0.0.5")
    assert [fail_to_sign_in(proxy, "198.51.100.1") for _ in range(11)][-1] == 429
    assert fail_to_sign_in(proxy, "198.51.100.2") == 401


def test_an_address_invented_before_the_proxy_does_not_count(client):
    """The proxy adds the real address at the end of whatever the visitor sent."""
    proxy = through("10.0.0.5", "10.0.0.5")
    codes = [fail_to_sign_in(proxy, f"192.0.2.{n}, 198.51.100.7") for n in range(11)]
    assert codes == [401] * 10 + [429]
