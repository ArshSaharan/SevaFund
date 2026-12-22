"""A moderator's token can approve fundraisers and read donors' details, so it stops working sooner than other people's."""
import datetime

import pytest

from app.clock import utcnow
from app.services.security import create_access_token

HOURS = 12


def token(user, hours_old):
    """What signing in that long ago would have returned."""
    import jwt
    from app.services import security
    claims = jwt.decode(create_access_token({"sub": str(user.id)}), options={"verify_signature": False})
    then = utcnow() - datetime.timedelta(hours=hours_old)
    claims.update(iat=then, exp=then + datetime.timedelta(minutes=security.JWT_EXPIRATION_MINUTES))
    return {"Authorization": f"Bearer {jwt.encode(claims, security.JWT_SECRET, algorithm='HS256')}"}


@pytest.mark.parametrize("role", ["ADMIN", "TRUST_REVIEWER"])
def test_a_moderator_signs_in_again_after_half_a_day(client, make_user, role):
    user, _ = make_user(role)
    assert client.get("/api/auth/me", headers=token(user, HOURS - 0.1)).status_code == 200
    for path in ("/api/auth/me", "/api/admin/flagged", "/api/admin/donations"):
        assert client.get(path, headers=token(user, HOURS + 0.1)).status_code == 401


def test_other_people_stay_signed_in_for_a_week(client, make_user):
    user, _ = make_user()
    assert client.get("/api/auth/me", headers=token(user, 24 * 7 - 1)).status_code == 200
    assert client.get("/api/auth/me", headers=token(user, 24 * 7 + 1)).status_code == 401


def test_an_old_session_does_not_turn_into_a_moderators(client, db_session, make_user):
    user, _ = make_user()
    old = token(user, 48)
    assert client.get("/api/auth/me", headers=old).status_code == 200
    user.role = "ADMIN"
    db_session.commit()
    assert client.get("/api/admin/donations", headers=old).status_code == 401


def test_a_token_from_the_future_is_refused(client, make_user):
    user, _ = make_user("ADMIN")
    assert client.get("/api/auth/me", headers=token(user, -1)).status_code == 401
