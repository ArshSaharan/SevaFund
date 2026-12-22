"""The access log of a running server says what was asked for, but not whom it was about."""
import logging
import os
import secrets
import socket
import subprocess
import sys
import time
from pathlib import Path

import httpx
import pytest

from app.access_log import without_personal_details

ROOT = Path(__file__).resolve().parents[1]


@pytest.mark.parametrize("address, logged", [
    ("/api/admin/donations?campaign_id=3&search=ABCDE1234F", "/api/admin/donations?campaign_id=3&search=[hidden]"),
    ("/api/campaigns?page=2&limit=10&category=MEDICAL&search=Asha%20Rao&sort_by=newest",
     "/api/campaigns?page=2&limit=10&category=MEDICAL&search=[hidden]&sort_by=newest"),
    ("/api/campaigns?email=a@b.in&9876543210", "/api/campaigns?[hidden]&[hidden]"),
    ("/api/donations/TXN-IN-123ABC", "/api/donations/[hidden]"),
    ("/api/donations/create-order", "/api/donations/create-order"),
    ("/api/donations/webhook", "/api/donations/webhook"),
    ("/api/campaigns/12/donations?limit=20", "/api/campaigns/12/donations?limit=20"),
    ("/api/admin/campaigns/4/decision", "/api/admin/campaigns/4/decision"),
])
def test_the_log_names_the_route_and_hides_the_rest(address, logged):
    assert without_personal_details(address) == logged


def test_a_running_server_logs_no_personal_details(tmp_path):
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    log = tmp_path / "server.log"
    env = {**os.environ, "SECRET_KEY": secrets.token_urlsafe(48), "DATABASE_URL": f"sqlite:///{tmp_path / 'real.db'}"}
    with log.open("w") as out:
        server = subprocess.Popen([sys.executable, "-m", "uvicorn", "app.main:app", "--port", str(port), "--app-dir", str(ROOT)],
                                  cwd=tmp_path, env=env, stdout=out, stderr=subprocess.STDOUT)
        try:
            with httpx.Client(base_url=f"http://127.0.0.1:{port}") as visitor:
                for _ in range(200):
                    try:
                        visitor.get("/api/health")
                        break
                    except httpx.ConnectError:
                        time.sleep(0.05)
                assert visitor.get("/api/campaigns", params={"search": "Synthetic Person", "page": 2}).status_code == 200
                assert visitor.get("/api/admin/donations", params={"search": "ABCDE1234F"}).status_code == 401
                assert visitor.get("/api/donations/TXN-SYNTHETIC-1").status_code == 404
        finally:
            server.terminate()
            server.wait(10)
    text = log.read_text()
    assert '"GET /api/campaigns?search=[hidden]&page=2 HTTP/1.1" 200' in text
    assert '"GET /api/admin/donations?search=[hidden] HTTP/1.1" 401' in text
    assert '"GET /api/donations/[hidden] HTTP/1.1" 404' in text
    for private in ("Synthetic", "ABCDE1234F", "SYNTHETIC"):
        assert private not in text


def test_the_filter_leaves_other_log_lines_alone(caplog):
    with caplog.at_level(logging.INFO, logger="uvicorn.access"):
        logging.getLogger("uvicorn.access").info("plain line")
        logging.getLogger("uvicorn.access").info("%s and %s", "one", "two")
    assert caplog.messages == ["plain line", "one and two"]
