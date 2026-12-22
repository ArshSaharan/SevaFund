"""Limits stop abuse, end by themselves, and stay out of the way of people who share a network or mistype."""
import datetime
import time
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.clock import utcnow
from app.main import app
from app.models.campaign import Campaign
from app.models.otp import OTPRecord
from app.services import rate_limit
from app.services.rate_limit import RateLimit
from app.services.security import hash_otp

PASSWORD = "Test-Only-Password-1"          # what make_user gives every account


@pytest.fixture(autouse=True)
def quick_passwords(monkeypatch):
    """The real hash is slow on purpose, and these tests sign in hundreds of times."""
    import app.routers.auth as auth
    monkeypatch.setattr(auth, "verify_password", lambda plain, stored: plain == PASSWORD)


@pytest.fixture
def clock(monkeypatch):
    now = SimpleNamespace(at=1000.0)
    monkeypatch.setattr(rate_limit, "time", SimpleNamespace(monotonic=lambda: now.at))
    return now


@pytest.fixture
def from_address(client):
    """The same server, visited from another address.  `client` has already replaced its database."""
    return lambda host: TestClient(app, client=(host, 50000))


def login(client, email, password="wrong-password"):
    return client.post("/api/auth/login", json={"email": email, "password": password})


# ------------------------------------------------------------------ passwords
def test_guessing_one_account_is_stopped_and_opens_again_by_itself(client, make_user, clock):
    user, _ = make_user()
    assert [login(client, user.email).status_code for _ in range(10)] == [401] * 10
    blocked = login(client, user.email, PASSWORD)
    assert blocked.status_code == 429 and blocked.headers["Retry-After"] == "900"
    assert blocked.json()["detail"] == "Too many failed sign-in attempts. Please wait 15 minutes and try again."
    clock.at += 899
    for _ in range(50):                                           # trying while blocked doesn't make it longer
        assert login(client, user.email, PASSWORD).status_code == 429
    clock.at += 1
    assert login(client, user.email, PASSWORD).status_code == 200


def test_a_blocked_attempt_never_checks_the_password(client, make_user, monkeypatch):
    user, _ = make_user()
    for _ in range(10):
        login(client, user.email)
    import app.routers.auth as auth
    monkeypatch.setattr(auth, "verify_password", lambda *_: pytest.fail("checked"))
    assert login(client, user.email, PASSWORD).status_code == 429


def test_someone_who_mistypes_and_then_gets_it_right_starts_afresh(client, make_user):
    user, _ = make_user()
    for _ in range(4):
        assert [login(client, user.email).status_code for _ in range(9)] == [401] * 9
        assert login(client, user.email, PASSWORD).status_code == 200


def test_an_attacker_elsewhere_cannot_lock_the_owner_out(make_user, from_address):
    user, _ = make_user()
    for n in range(5):
        attacker = from_address(f"198.51.100.{n}")
        assert [login(attacker, user.email).status_code for _ in range(11)][-2:] == [401, 429]
    assert login(from_address("203.0.113.9"), user.email, PASSWORD).status_code == 200


def test_trying_many_accounts_from_one_network_is_stopped(client, make_user, from_address):
    user, _ = make_user()
    assert [login(client, f"guess{n}@test.local").status_code for n in range(100)] == [401] * 100
    assert login(client, user.email, PASSWORD).status_code == 429
    assert login(from_address("203.0.113.9"), user.email, PASSWORD).status_code == 200


def test_people_behind_one_address_can_all_sign_in(client, make_user):
    user, _ = make_user()
    assert {login(client, user.email, PASSWORD).status_code for _ in range(150)} == {200}


def test_an_unknown_account_is_limited_just_like_a_real_one(client, make_user):
    user, _ = make_user()
    answers = [[(r.status_code, r.json()) for r in (login(client, email) for _ in range(11))] for email in (user.email, "none@test.local")]
    assert answers[0] == answers[1]


def test_the_way_an_address_is_written_does_not_matter(client, make_user):
    user, _ = make_user()
    for n in range(10):
        login(client, [user.email, user.email.upper(), f" {user.email} "][n % 3])
    assert login(client, user.email, PASSWORD).status_code == 429


# ------------------------------------------------------------------ registration and SMS
def test_registrations_from_one_network(client, from_address, monkeypatch):
    import app.routers.auth as auth
    monkeypatch.setattr(auth, "hash_password", lambda _: "x")

    def register(who, n, **extra):
        return who.post("/api/auth/register", json={"email": f"new{n}-limits@test.local", "password": "long-enough", "full_name": "Test", **extra})
    assert {register(client, n, password="no").status_code for n in range(40)} == {422}      # typing mistakes don't count
    assert [register(client, n).status_code for n in range(31)] == [201] * 30 + [429]
    assert register(from_address("203.0.113.9"), 99).status_code == 201


@pytest.fixture
def sms(monkeypatch):
    import app.services.sms_service as service
    sent = []

    async def send(phone, code):
        sent.append(phone)
        return {"success": True, "provider": "TEST_SMS"}
    monkeypatch.setattr(service, "send_real_sms_otp", send)
    monkeypatch.setattr(service, "sms_configured", lambda: True)
    return sent


def test_sms_messages_from_one_network(client, sms, from_address):
    phones = [f"98330{n:05d}" for n in range(22)]
    answers = [client.post("/api/auth/otp/send", json={"phone_number": p}).status_code for p in phones[:21]]
    assert answers == [200] * 20 + [429] and len(sms) == 20
    assert from_address("203.0.113.9").post("/api/auth/otp/send", json={"phone_number": phones[21]}).status_code == 200


def add_code(db, phone):
    record = OTPRecord(phone_number=f"+91{phone}", otp_code_hash=hash_otp("482913"),
                       expires_at=utcnow() + datetime.timedelta(minutes=5))
    db.add(record)
    db.commit()
    return record.id


def test_guesses_sent_at_the_same_moment_still_get_five_tries(db_session, monkeypatch):
    """Each request has its own database connection here, as on a real server."""
    import app.routers.auth as auth
    from app.database import get_db
    from conftest import TestingSessionLocal
    add_code(db_session, "9833100001")
    looked = []

    def check(code, stored):
        looked.append(code)
        time.sleep(0.02)
        return False

    def own_session():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    def guess(n):
        return TestClient(app).post("/api/auth/otp/verify", json={"phone_number": "9833100001", "otp": f"{n:06d}"}).status_code
    monkeypatch.setattr(auth, "verify_otp_hash", check)
    monkeypatch.setitem(app.dependency_overrides, get_db, own_session)
    with ThreadPoolExecutor(16) as pool:
        assert set(pool.map(guess, range(40))) == {400}
    assert len(looked) == 5


def test_a_code_still_works_on_the_fifth_try_and_only_once(client, db_session):
    add_code(db_session, "9833100002")

    def verify(code):
        return client.post("/api/auth/otp/verify", json={"phone_number": "9833100002", "otp": code})
    assert [verify("111111").json()["detail"] for _ in range(4)][-1] == "Invalid OTP code. 1 attempt(s) remaining."
    assert verify("482913").status_code == 200 and verify("482913").status_code == 400


# ------------------------------------------------------------------ the automatic check and the writing tool
CHECK = {"title": "Synthetic", "category": "MEDICAL", "story": "A synthetic story to check.", "goal_amount": 50000}
NOTES = {"category": "MEDICAL", "goal_amount": 50000, "rough_notes": "synthetic notes"}


@pytest.fixture
def ai_calls(monkeypatch):
    """Counts the work that would cost money."""
    from app.services.ai_assistant import ai_assistant
    from app.services.ai_verifier import ai_verifier
    calls = []
    for service, name in ((ai_verifier, "verify_campaign_request"), (ai_assistant, "enhance_campaign_story")):
        original = getattr(service, name)

        def counted(*args, _original=original, **kwargs):
            calls.append(name)
            return _original(*args, **kwargs)
        monkeypatch.setattr(service, name, counted)
    return calls


@pytest.mark.parametrize("path,body,allowed", [("verify-request", CHECK, 30), ("enhance-story", NOTES, 20)])
def test_ai_requests(client, make_user, ai_calls, path, body, allowed):
    url = f"/api/ai/{path}"
    assert [client.post(url, json=body).status_code for _ in range(allowed + 1)] == [200] * allowed + [429]
    assert len(ai_calls) == allowed
    _, someone = make_user()                       # signed in, the same network has its own allowance
    assert client.post(url, json=body, headers=someone).status_code == 200


def test_reaching_the_check_limit_does_not_stop_the_fundraiser_from_being_sent(client, make_user):
    _, owner = make_user()
    answers = [client.post("/api/ai/verify-request", json=CHECK, headers=owner).status_code for _ in range(31)]
    assert answers[-1] == 429
    assert client.post("/api/campaigns", json=CHECK, headers=owner).status_code == 201


def test_new_fundraisers_and_repeated_checks(client, make_user, ai_calls):
    _, owner = make_user()
    created = [client.post("/api/campaigns", json=CHECK, headers=owner) for _ in range(11)]
    assert [r.status_code for r in created] == [201] * 10 + [429]
    url = f"/api/campaigns/{created[0].json()['id']}/verify"
    assert [client.post(url, headers=owner).status_code for _ in range(31)] == [200] * 30 + [429]
    assert len(ai_calls) == 40
    _, other = make_user()
    assert client.post("/api/campaigns", json=CHECK, headers=other).status_code == 201


def test_very_long_texts_and_lists_are_refused_before_any_ai_work(client, make_user, ai_calls):
    _, owner = make_user()
    long, many = "a" * 50_001, [{"title": "t", "doc_type": "OTHER", "file_url": "x"}] * 31
    for path, body in (("/api/ai/verify-request", {**CHECK, "story": long}), ("/api/ai/verify-request", {**CHECK, "documents": many}),
                       ("/api/ai/enhance-story", {**NOTES, "rough_notes": "a" * 5_001}),
                       ("/api/ai/benchmark-cost", {"category": "MEDICAL", "description": "a" * 5_001, "requested_amount": 5}),
                       ("/api/campaigns", {**CHECK, "story": long}), ("/api/campaigns", {**CHECK, "proof_documents": many})):
        res = client.post(path, json=body, headers=owner)
        assert res.status_code == 422 and len(res.text) < 1000, path
    assert ai_calls == []
    assert client.post("/api/ai/verify-request", json={**CHECK, "story": "a" * 50_000}).status_code == 200


# ------------------------------------------------------------------ the counter itself
def test_attempts_at_the_same_moment_cannot_slip_through():
    limit = RateLimit(25, 60, "Too many.")

    def attempt(_):
        try:
            limit.use("same")
            return True
        except HTTPException:
            return False
    with ThreadPoolExecutor(32) as pool:
        assert sum(pool.map(attempt, range(500))) == 25
    RateLimit.every.remove(limit)


def test_memory_stays_bounded_and_holds_no_addresses(monkeypatch):
    monkeypatch.setattr(rate_limit, "MAX_KEYS", 100)
    limit = RateLimit(2, 60, "Too many.")
    for n in range(1000):
        limit.use(f"person{n}@test.local")
    assert len(limit._times) == 100 and not any("person" in key for key in limit._times)
    RateLimit.every.remove(limit)


@pytest.mark.parametrize("host,expected", [
    ("203.0.113.9", "203.0.113.9"), ("::ffff:203.0.113.9", "203.0.113.9"), ("2001:db8:1:2:aaaa::1", "2001:db8:1:2::/64"),
    ("2001:db8:1:2:bbbb::9", "2001:db8:1:2::/64"), ("fe80::1%en0", "fe80::/64"), ("testclient", "testclient")])
def test_networks(host, expected):
    assert rate_limit.network(SimpleNamespace(client=SimpleNamespace(host=host))) == expected


def test_a_visitor_cannot_choose_their_address_with_a_header(client, make_user):
    user, _ = make_user()
    for n in range(10):
        client.post("/api/auth/login", json={"email": user.email, "password": "wrong"}, headers={"X-Forwarded-For": f"203.0.113.{n}"})
    assert login(client, user.email, PASSWORD).status_code == 429


# ------------------------------------------------------------------ uploads, payments and Google
def test_uploads_are_limited_per_account(client, make_user, tmp_path, monkeypatch):
    import app.routers.documents as documents
    monkeypatch.setattr(documents, "UPLOAD_DIR", tmp_path)
    (_, one), (_, two) = make_user(), make_user()

    def upload(headers):
        return client.post("/api/documents/upload", headers=headers, files={"file": ("a.txt", b"note", "text/plain")}).status_code
    assert [upload(one) for _ in range(61)] == [201] * 60 + [429]
    assert upload(two) == 201 and len(list(tmp_path.iterdir())) == 61


def test_starting_payments_is_limited_before_razorpay_is_asked(client, db_session, make_user, fake_razorpay, from_address, clock):
    owner, _ = make_user()
    campaign = Campaign(title="Synthetic fund", category="MEDICAL", story="Made up.", goal_amount=50000, creator_id=owner.id,
                        status="ACTIVE")
    db_session.add(campaign)
    db_session.commit()

    def start(visitor=client):
        return visitor.post("/api/donations/create-order", json={"campaign_id": campaign.id, "amount": 500})
    assert {start().status_code for _ in range(60)} == {200}
    blocked = start()
    assert blocked.status_code == 429 and "Please wait 10 minutes" in blocked.json()["detail"]
    assert len(fake_razorpay.orders) == 60
    assert start(from_address("198.51.100.4")).status_code == 200
    clock.at += 600
    assert start().status_code == 200


def test_failed_google_sign_ins_count_with_the_others(client, monkeypatch):
    import app.routers.auth as auth

    def refuse(_):
        raise auth.InvalidGoogleToken("made up")
    monkeypatch.setattr(auth, "verify_google_id_token", refuse)
    codes = [client.post("/api/auth/google", json={"id_token": "x" * 30}).status_code for _ in range(101)]
    assert codes == [401] * 100 + [429]
