"""Only an administrator's decision publishes or rejects a fundraiser, and only a published one can take money.

Regression tests for three ways around the moderator: re-running the automatic check on one's own fundraiser, rewriting
it after approval, and paying for one that nobody approved by calling the API directly.  Synthetic data only.
"""
import pytest

from app.models.campaign import Campaign
from app.schemas.ai import DimensionScores, VerificationResult
from app.services.ai_verifier import ai_verifier

NOT_APPROVED = ["PENDING_VERIFICATION", "FLAGGED", "REJECTED", "PAUSED", "COMPLETED"]
EDITS = [{"title": "A different title"}, {"subtitle": "Different"}, {"story": "Different story, never reviewed by anyone."},
         {"goal_amount": 9900000.0}, {"cover_image_url": "https://example.com/other.jpg"},
         {"hospital_name": "Another hospital"}, {"hospital_patient_uhid": "OTHER-1"}]


@pytest.fixture
def fundraiser(client, make_user):
    _, owner = make_user()
    res = client.post("/api/campaigns", headers=owner, json={
        "title": "Moderation boundary test", "category": "MEDICAL", "goal_amount": 100000.0,
        "story": "A synthetic fundraiser used only to test moderation."})
    assert res.status_code == 201 and res.json()["status"] != "ACTIVE"
    return res.json()["id"], owner


@pytest.fixture
def automatic_check(monkeypatch):
    """Decides what the automatic check recommends."""
    def recommend(recommendation, score):
        async def check(**_):
            return VerificationResult(authenticity_score=score, risk_level="LOW", recommendation=recommendation,
                                      summary="synthetic", dimension_scores=DimensionScores(
                                          plausibility=score, specificity=score, red_flag_score=score, documentation=score))
        monkeypatch.setattr(ai_verifier, "verify_campaign_request", check)
    return recommend


def set_status(db, campaign_id, status):
    db.query(Campaign).filter(Campaign.id == campaign_id).update({"status": status})
    db.commit()


def status_of(client, campaign_id, headers):
    return client.get(f"/api/campaigns/{campaign_id}", headers=headers).json()["status"]


@pytest.mark.parametrize("status", ["PENDING_VERIFICATION", "FLAGGED", "REJECTED"])
@pytest.mark.parametrize("role", ["owner", "admin"])
def test_a_perfect_automatic_check_never_publishes(client, db_session, make_user, fundraiser, automatic_check, status, role):
    campaign_id, headers = fundraiser
    if role == "admin":
        _, headers = make_user("ADMIN")
    set_status(db_session, campaign_id, status)
    automatic_check("AUTO_APPROVE", 100.0)
    res = client.post(f"/api/campaigns/{campaign_id}/verify", headers=headers)
    assert res.status_code == 200 and res.json()["recommendation"] == "AUTO_APPROVE"
    assert status_of(client, campaign_id, headers) == status


@pytest.mark.parametrize("before,after", [("PENDING_VERIFICATION", "FLAGGED"), ("ACTIVE", "FLAGGED"), ("FLAGGED", "FLAGGED"),
                                          ("REJECTED", "REJECTED"), ("COMPLETED", "COMPLETED")])
def test_a_failed_automatic_check_asks_a_moderator_instead_of_deciding(client, db_session, fundraiser, automatic_check,
                                                                      before, after):
    campaign_id, owner = fundraiser
    set_status(db_session, campaign_id, before)
    automatic_check("REJECT", 5.0)
    assert client.post(f"/api/campaigns/{campaign_id}/verify", headers=owner).status_code == 200
    assert status_of(client, campaign_id, owner) == after


@pytest.mark.parametrize("edit", EDITS, ids=lambda e: next(iter(e)))
def test_editing_a_published_fundraiser_sends_it_back_to_the_moderators(client, make_user, fundraiser, approve, edit):
    campaign_id, owner = fundraiser
    approve(campaign_id)
    res = client.put(f"/api/campaigns/{campaign_id}", json=edit, headers=owner)
    assert res.status_code == 200 and res.json()["status"] == "PENDING_VERIFICATION"
    _, admin = make_user("ADMIN")
    assert campaign_id in [c["id"] for c in client.get("/api/admin/flagged", headers=admin).json()]


def test_edits_that_change_nothing_public_or_come_from_a_moderator_keep_it_published(client, make_user, fundraiser, approve):
    campaign_id, owner = fundraiser
    approve(campaign_id)
    same = client.get(f"/api/campaigns/{campaign_id}").json()
    for body in ({"title": same["title"], "story": same["story"]}, {"deadline": "2030-01-01T00:00:00"}):
        assert client.put(f"/api/campaigns/{campaign_id}", json=body, headers=owner).json()["status"] == "ACTIVE"
    _, admin = make_user("ADMIN")
    assert client.put(f"/api/campaigns/{campaign_id}", json={"title": "Corrected by staff"}, headers=admin).json()["status"] == "ACTIVE"


@pytest.mark.parametrize("status", ["REJECTED", "FLAGGED", "PENDING_VERIFICATION"])
def test_an_owner_cannot_set_status_score_or_owner(client, db_session, fundraiser, status):
    campaign_id, owner = fundraiser
    set_status(db_session, campaign_id, status)
    before = db_session.query(Campaign).filter(Campaign.id == campaign_id).one()
    score, creator = before.authenticity_score, before.creator_id
    body = {"status": "ACTIVE", "authenticity_score": 100, "creator_id": 1, "current_amount": 5000, "donor_count": 9}
    assert client.put(f"/api/campaigns/{campaign_id}", json=body, headers=owner).status_code == 200
    db_session.expire_all()
    c = db_session.query(Campaign).filter(Campaign.id == campaign_id).one()
    assert (c.status, c.authenticity_score, c.creator_id, c.current_amount, c.donor_count) == (status, score, creator, 0.0, 0)


def test_a_new_fundraiser_cannot_be_created_already_published(client, make_user):
    _, owner = make_user()
    res = client.post("/api/campaigns", headers=owner, json={
        "title": "Already approved?", "category": "MEDICAL", "goal_amount": 1000.0, "status": "ACTIVE",
        "authenticity_score": 100, "story": "A synthetic fundraiser that asks to skip the queue."})
    assert res.status_code == 201 and res.json()["status"] in ("PENDING_VERIFICATION", "FLAGGED")


def test_other_people_cannot_recheck_edit_or_decide(client, make_user, fundraiser):
    campaign_id, _ = fundraiser
    for headers, refused in ((make_user()[1], 403), (make_user("TRUST_REVIEWER")[1], 403), ({}, 401)):
        assert client.post(f"/api/campaigns/{campaign_id}/verify", headers=headers).status_code == refused
        assert client.put(f"/api/campaigns/{campaign_id}", json={"title": "Taken over"}, headers=headers).status_code == refused
        assert client.post(f"/api/admin/campaigns/{campaign_id}/decision", json={"decision": "APPROVE"},
                           headers=headers).status_code == refused


def test_an_owner_cannot_decide_on_their_own_fundraiser(client, fundraiser):
    campaign_id, owner = fundraiser
    for decision in ("APPROVE", "REJECT", "REQUEST_MORE_INFO"):
        res = client.post(f"/api/admin/campaigns/{campaign_id}/decision", json={"decision": decision}, headers=owner)
        assert res.status_code == 403
    assert status_of(client, campaign_id, owner) != "ACTIVE"


@pytest.mark.parametrize("status", NOT_APPROVED)
def test_no_payment_can_be_started_for_a_fundraiser_that_is_not_published(client, db_session, fake_razorpay, fundraiser, status):
    campaign_id, _ = fundraiser
    set_status(db_session, campaign_id, status)
    res = client.post("/api/donations/create-order", json={"campaign_id": campaign_id, "amount": 500.0})
    assert res.status_code == 400 and fake_razorpay.orders == {}


def test_a_payment_already_started_is_still_recorded_when_an_edit_reopens_the_review(client, fake_razorpay, fundraiser, approve):
    """The donor has paid by then; refusing to record it would lose their money's trail."""
    campaign_id, owner = fundraiser
    approve(campaign_id)
    order = client.post("/api/donations/create-order", json={"campaign_id": campaign_id, "amount": 500.0}).json()
    paid = fake_razorpay.pay(order["order_id"])
    client.put(f"/api/campaigns/{campaign_id}", json={"title": "Edited meanwhile"}, headers=owner)
    assert client.post(f"/api/campaigns/{campaign_id}/donate", json={"amount": 500.0, **paid}).status_code == 201
