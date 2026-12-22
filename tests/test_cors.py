"""Only the websites named in CORS_ALLOWED_ORIGINS may call the API from a browser (conftest allows https://site.test)."""
import os
import subprocess
import sys
from pathlib import Path

import pytest

from app.cors import InvalidCorsOrigin, allowed_origins

ROOT = Path(__file__).resolve().parents[1]
ALLOWED = "https://site.test"
OTHERS = ["https://evil.test", "http://site.test", "https://site.test.evil.test", "https://sub.site.test", "null",
          "http://localhost:4200"]


def preflight(client, origin, method="POST", headers="authorization,content-type"):
    return client.options("/api/campaigns", headers={"Origin": origin, "Access-Control-Request-Method": method,
                                                     "Access-Control-Request-Headers": headers})


@pytest.mark.parametrize("origin", OTHERS)
def test_other_websites_are_refused(client, make_user, origin):
    _, headers = make_user()
    assert "access-control-allow-origin" not in preflight(client, origin).headers
    for path in ("/api/campaigns", "/api/auth/me"):
        assert "access-control-allow-origin" not in client.get(path, headers={**headers, "Origin": origin}).headers


def test_the_configured_site_can_use_the_api(client):
    for method in ("GET", "POST", "PUT"):
        res = preflight(client, ALLOWED, method)
        assert res.status_code == 200 and res.headers["access-control-allow-origin"] == ALLOWED
    res = client.get("/api/campaigns", headers={"Origin": ALLOWED})
    assert res.headers["access-control-allow-origin"] == ALLOWED
    assert "access-control-allow-credentials" not in res.headers


def test_nothing_is_allowed_unless_it_is_configured():
    assert allowed_origins(None) == allowed_origins("") == allowed_origins(" , ") == []


def test_exact_origins_are_accepted():
    assert allowed_origins("https://www.example.org/, HTTPS://Example.org:8443 ,http://localhost:4200") == [
        "https://www.example.org", "https://example.org:8443", "http://localhost:4200"]


@pytest.mark.parametrize("value", ["*", "https://*", "https://*.example.org", "https://ok.example.org,*", "example.org", "null",
                                   "https://", "http://example.org", "ftp://example.org", "https://example.org/path",
                                   "https://example.org?x=1", "https://user@example.org", "https://example.org:port",
                                   "http://localhost.evil.test"])
def test_wildcards_and_malformed_origins_are_refused(value):
    with pytest.raises(InvalidCorsOrigin):
        allowed_origins(value)


def test_the_application_refuses_to_start_with_a_wildcard(tmp_path):
    env = {**os.environ, "CORS_ALLOWED_ORIGINS": "*", "DATABASE_URL": f"sqlite:///{tmp_path / 'startup.db'}"}
    proc = subprocess.run([sys.executable, "-c", "import app.main"], cwd=ROOT, env=env, capture_output=True, text=True, timeout=120)
    assert proc.returncode != 0 and "Wildcards are not accepted" in proc.stderr
