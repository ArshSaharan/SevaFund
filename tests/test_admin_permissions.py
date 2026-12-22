"""Every administrator route is refused by the server itself, whatever the frontend shows or hides."""
import datetime

import jwt
import pytest

from app.clock import utcnow
from app.main import app
from app.services.auth_dependencies import require_admin

ADMIN_ROUTES = sorted(
    (method, route.path)
    for route in app.routes
    if getattr(route, "path", "").startswith("/api/admin") or getattr(route, "path", "") == "/api/auth/promote-admin"
    for method in route.methods
)


def _call(client, method, path, headers=None):
    # Without a permission check the body would be rejected (422) or the id not found (404), never 401 or 403.
    return client.request(method, path.replace("{campaign_id}", "999999"), headers=headers or {})


def test_the_admin_routes_are_found():
    paths = {path for _, path in ADMIN_ROUTES}
    assert {"/api/admin/flagged", "/api/admin/donations", "/api/admin/audit-logs", "/api/admin/verifications",
            "/api/admin/campaigns/{campaign_id}/decision", "/api/auth/promote-admin"} <= paths


@pytest.mark.parametrize("method,path", ADMIN_ROUTES)
def test_admin_routes_require_an_administrator(client, make_user, method, path):
    _, user_headers = make_user("USER")
    _, reviewer_headers = make_user("TRUST_REVIEWER")
    _, admin_headers = make_user("ADMIN")
    assert _call(client, method, path).status_code == 401
    assert _call(client, method, path, user_headers).status_code == 403
    assert _call(client, method, path, reviewer_headers).status_code == 403
    assert _call(client, method, path, admin_headers).status_code not in (401, 403)


@pytest.mark.parametrize("method,path", ADMIN_ROUTES)
def test_admin_routes_declare_the_admin_dependency(method, path):
    route = next(r for r in app.routes if getattr(r, "path", "") == path and method in r.methods)
    assert require_admin in {d.call for d in route.dependant.dependencies}


@pytest.mark.parametrize("scheme", ["Bearer user_{id}", "user_{id}", "bearer user_{id}", "Bearer {id}"])
def test_a_user_id_is_not_a_credential(client, make_user, scheme):
    """Regression: 'Bearer user_<id>' used to sign anyone in as that user, administrators included."""
    admin, _ = make_user("ADMIN")
    headers = {"Authorization": scheme.format(id=admin.id)}
    assert client.get("/api/auth/me", headers=headers).status_code == 401
    assert client.get("/api/admin/donations", headers=headers).status_code == 401


def test_forged_and_expired_tokens_are_refused(client, make_user):
    from app.services.security import create_access_token
    admin, _ = make_user("ADMIN")
    claims = {"sub": str(admin.id), "role": "ADMIN", "iss": "sevafund-india-api",
              "exp": utcnow() + datetime.timedelta(hours=1)}
    tokens = [jwt.encode(claims, "x" * 48, algorithm="HS256"), jwt.encode(claims, None, algorithm="none"),
              create_access_token({"sub": str(admin.id), "role": "ADMIN"}, datetime.timedelta(minutes=-5))]
    for token in tokens:
        assert client.get("/api/admin/donations", headers={"Authorization": f"Bearer {token}"}).status_code == 401


def test_the_role_comes_from_the_database_not_the_token(client, make_user):
    from app.services.security import create_access_token
    user, _ = make_user("USER")
    token = create_access_token({"sub": str(user.id), "role": "ADMIN"})
    assert client.get("/api/admin/donations", headers={"Authorization": f"Bearer {token}"}).status_code == 403
