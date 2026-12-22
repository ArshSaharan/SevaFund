"""Nobody keeps access to an account by registering somebody else's email address or mobile number first.

Registration doesn't prove that either belongs to the person typing it.  Google and the SMS code do, so the proof must
not land its owner in an account that a stranger can also open.  Synthetic data only.
"""
import datetime
import secrets

import pytest

from app.clock import utcnow
from app.models.otp import OTPRecord
from app.models.user import User
from app.services.security import create_access_token, hash_otp

PASSWORD = "strangers-password-1"


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def register(client, email, **extra):
    res = client.post("/api/auth/register", json={"email": email, "password": PASSWORD, "full_name": "Stranger", **extra})
    assert res.status_code == 201
    return res.json()


def google(client, google_signer, email, sub=None):
    return client.post("/api/auth/google", json={"id_token": google_signer.token(email=email, sub=sub or f"sub-{email}")})


def sms_sign_in(client, db, phone, **extra):
    db.add(OTPRecord(phone_number=f"+91{phone}", otp_code_hash=hash_otp("482913"),
                     expires_at=utcnow() + datetime.timedelta(minutes=5)))
    db.commit()
    return client.post("/api/auth/otp/verify", json={"phone_number": phone, "otp": "482913", **extra})


@pytest.fixture
def email():
    return f"owner-{secrets.token_hex(4)}@gmail.com"


@pytest.fixture
def phone():
    return "9" + "".join(secrets.choice("0123456789") for _ in range(9))


def test_the_email_owner_takes_the_account_and_the_stranger_is_locked_out(client, db_session, google_signer, email, phone):
    stranger = register(client, email, phone_number=phone)
    assert client.get("/api/auth/me", headers=bearer(stranger["access_token"])).status_code == 200

    owner = google(client, google_signer, email)
    assert owner.status_code == 200 and owner.json()["user"]["phone_number"] is None
    db_session.query(User).filter(User.id == owner.json()["user"]["id"]).update({"role": "ADMIN"})
    db_session.commit()

    assert client.post("/api/auth/login", json={"email": email, "password": PASSWORD}).status_code == 401
    for path in ("/api/auth/me", "/api/admin/donations"):
        assert client.get(path, headers=bearer(stranger["access_token"])).status_code == 401
    by_phone = sms_sign_in(client, db_session, phone)
    assert by_phone.json()["user"]["id"] != owner.json()["user"]["id"] and by_phone.json()["user"]["role"] == "USER"
    assert client.get("/api/admin/donations", headers=bearer(owner.json()["access_token"])).status_code == 200


def test_a_confirmed_account_keeps_its_password_and_sessions(client, db_session, google_signer, email):
    """Only the first proof counts as taking over; an address already confirmed belongs to the person using it."""
    account = register(client, email)
    db_session.query(User).filter(User.id == account["user"]["id"]).update({"is_email_verified": True})
    db_session.commit()
    assert google(client, google_signer, email).json()["user"]["id"] == account["user"]["id"]
    assert client.get("/api/auth/me", headers=bearer(account["access_token"])).status_code == 200
    assert client.post("/api/auth/login", json={"email": email, "password": PASSWORD}).status_code == 200


def test_signing_in_with_google_again_changes_nothing(client, google_signer, email):
    first = google(client, google_signer, email).json()
    assert google(client, google_signer, email).json()["user"]["id"] == first["user"]["id"]
    assert client.get("/api/auth/me", headers=bearer(first["access_token"])).status_code == 200


def test_the_phone_owner_is_not_put_into_a_strangers_account(client, db_session, email, phone):
    stranger = register(client, email, phone_number=phone)
    res = sms_sign_in(client, db_session, phone)
    assert res.status_code == 409 and "access_token" not in res.json() and email not in res.text
    db_session.expire_all()
    user = db_session.query(User).filter(User.id == stranger["user"]["id"]).one()
    assert not user.is_phone_verified and not user.is_identity_verified
    assert client.post("/api/auth/login", json={"email": email, "password": PASSWORD}).status_code == 200


def test_a_phone_account_can_be_opened_again_by_sms(client, db_session, phone):
    first = sms_sign_in(client, db_session, phone).json()
    assert sms_sign_in(client, db_session, phone).json()["user"]["id"] == first["user"]["id"]


def test_a_changed_password_ends_the_sessions_that_used_the_old_one(client, db_session, email):
    from app.services.security import hash_password
    account = register(client, email)
    db_session.query(User).filter(User.id == account["user"]["id"]).update({"hashed_password": hash_password("another-one-2")})
    db_session.commit()
    assert client.get("/api/auth/me", headers=bearer(account["access_token"])).status_code == 401


def test_a_token_says_nothing_about_the_password(client, db_session, email):
    import jwt
    account = register(client, email)
    stored = db_session.query(User).filter(User.id == account["user"]["id"]).one().hashed_password
    claims = jwt.decode(account["access_token"], options={"verify_signature": False})
    assert stored not in str(claims) and PASSWORD not in str(claims) and len(claims["pwd"]) == 32
    assert claims["exp"] - claims["iat"] <= 7 * 24 * 3600


@pytest.mark.parametrize("value", ["", "0" * 32, None, 7, ["x"]])
def test_a_token_with_the_wrong_password_mark_is_refused(client, email, value):
    account = register(client, email)
    token = create_access_token({"sub": str(account["user"]["id"]), "pwd": value})
    assert client.get("/api/auth/me", headers=bearer(token)).status_code == 401
