"""Errors and logs never repeat what somebody sent.  Every secret below is synthetic."""
import logging
import secrets

import pytest
from sqlalchemy.exc import IntegrityError

from app.main import app

SECRET = "Synthetic-Passw0rd-7731"
SHORT = "q7Zx"                                  # too short to be accepted, unique enough to search for


def leaked(res, caplog, *values):
    seen = res.text + caplog.text + str(dict(res.headers))
    return [v for v in values if v in seen]


@pytest.fixture(autouse=True)
def all_logs(caplog):
    caplog.set_level(logging.DEBUG)


@pytest.mark.parametrize("path,body", [
    ("/api/auth/register", {"email": "a@test.local", "password": SHORT, "full_name": "Test"}),
    ("/api/auth/register", {"email": "a@test.local", "password": [SECRET], "full_name": "Test"}),
    ("/api/auth/register", {"password": SECRET, "full_name": "Test"}),
    ("/api/auth/register", {"email": "a@test.local", "password": SECRET, "full_name": "T"}),
    ("/api/auth/register", {"email": "a@test.local", "password": SECRET * 5, "full_name": "Test"}),
    ("/api/auth/register", [SECRET]),
    ("/api/auth/login", {"password": SECRET}),
    ("/api/auth/login", {"email": "nobody@test.local", "password": SECRET}),
    ("/api/auth/login", {"email": "nobody@test.local", "password": {"value": SECRET}}),
    ("/api/auth/login", {"email": SECRET, "password": SECRET}),
    ("/api/auth/google", {"id_token": {"token": SECRET}}),
    ("/api/auth/google", {"token": SECRET}),
    ("/api/auth/otp/verify", {"phone_number": "9822001100", "otp": "731905731905"}),
    ("/api/auth/otp/verify", {"phone_number": "9822001100", "otp": "731"}),
])
def test_no_sign_in_route_repeats_a_password_token_or_code(client, caplog, path, body):
    res = client.post(path, json=body)
    assert 400 <= res.status_code < 500, res.text
    assert leaked(res, caplog, SECRET, SHORT, "731905731905", '"731"') == []


@pytest.mark.parametrize("raw", [b'{"email": "a@test.local", "password": "' + SECRET.encode() + b'"', SECRET.encode(),
                                 b'{"password": "' + SECRET.encode() + b'"}\xff'])
def test_a_broken_request_body_is_not_repeated(client, caplog, raw):
    res = client.post("/api/auth/login", content=raw, headers={"Content-Type": "application/json"})
    assert res.status_code in (400, 422) and leaked(res, caplog, SECRET) == []


def test_an_error_still_says_which_field_is_wrong_and_why(client):
    res = client.post("/api/auth/register", json={"email": "a@test.local", "password": SHORT, "full_name": "Test"})
    assert res.status_code == 422
    assert res.json() == {"detail": [{"type": "string_too_short", "loc": ["body", "password"],
                                      "msg": "String should have at least 6 characters", "ctx": {"min_length": 6}}]}


def test_every_route_leaves_the_sent_value_out_of_its_validation_errors(client, make_user):
    _, admin = make_user("ADMIN")
    checked = 0
    for route in app.routes:
        for method in getattr(route, "methods", None) or ():
            if not route.path.startswith("/api") or method not in ("GET", "POST", "PUT"):
                continue
            path = route.path
            for name in getattr(route, "param_convertors", {}):
                path = path.replace("{%s}" % name, SECRET if name != "transaction_ref" else "none")
            res = client.request(method, path, json=None if method == "GET" else SECRET, headers=admin,
                                 params={"limit": SECRET, "page": SECRET})
            if res.status_code == 422:
                checked += 1
                assert SECRET not in res.text and '"input"' not in res.text, path
    assert checked >= 15


def test_a_password_too_long_for_the_hash_is_refused_politely(client):
    """bcrypt reads 72 bytes and refuses more, which used to be a server error."""
    def register(password):
        return client.post("/api/auth/register", json={"email": f"{secrets.token_hex(4)}@test.local", "password": password,
                                                       "full_name": "Test"})
    assert register("a" * 72).status_code == 201
    for password in ("a" * 73, "\u0905" * 25):
        res = register(password)
        assert res.status_code == 422 and res.json()["detail"][0]["ctx"] == {"max_length": 72}


def test_a_database_error_does_not_carry_the_stored_values(db_session):
    """An unhandled one is written to the server's log with its text, which used to include the row."""
    from app.database import engine
    from app.models.user import User
    from sqlalchemy.orm import Session
    from app.database import Base
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([User(email="twice@test.local", full_name="T", hashed_password=SECRET),
                    User(email="twice@test.local", full_name="T", hashed_password=SECRET)])
        with pytest.raises(IntegrityError) as error:
            db.flush()
        db.rollback()
    assert SECRET not in str(error.value) and "twice@test.local" not in str(error.value)


def test_a_failed_writing_tool_does_not_log_the_notes(client, caplog, monkeypatch):
    from app.services.ai_assistant import ai_assistant

    async def fail(**kwargs):
        raise ValueError(f"could not read {kwargs['rough_notes']}")
    monkeypatch.setattr(ai_assistant, "api_key", "isolated-test-value-never-used")
    monkeypatch.setattr(ai_assistant, "_enhance_with_gemini", fail)
    res = client.post("/api/ai/enhance-story", json={"category": "MEDICAL", "goal_amount": 5000, "rough_notes": SECRET})
    assert res.status_code == 200
    assert SECRET not in caplog.text and "ValueError" in caplog.text
