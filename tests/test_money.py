"""Amounts: nothing that isn't a sensible number of rupees is stored or reaches Razorpay."""
import json

import pytest

from app.models.campaign import Campaign
from app.models.payment_order import PaymentOrder
from app.models.payout import PayoutRequest
from app.schemas.money import MAX_RUPEES

# As they can appear in a JSON body.  Python's reader, unlike the JSON standard, also takes the bare words.
NEVER = ["NaN", "Infinity", "-Infinity", "1e999", "-1e999", '"inf"', '"nan"', '"Infinity"', "1" + "0" * 400, "-1", "-0.01",
         "1e300", str(MAX_RUPEES + 1), '"five hundred"', '""', "null", "true", "[500]", "{}"]
NOT_AN_AMOUNT = NEVER + ["0", "0.001", "0.99"]
CAMPAIGN = {"title": "Money test fundraiser", "category": "MEDICAL", "story": "A synthetic fundraiser to test amounts."}


def send(client, method, path, headers, field, raw, **body):
    """The amount goes into the body as raw text, so that values json.dumps can't write are sent as they are."""
    text = json.dumps({**body, field: "@@"}).replace('"@@"', raw)
    return client.request(method, path, content=text.encode(), headers={**headers, "Content-Type": "application/json"})


def assert_refused(res, field):
    assert res.status_code == 422, (res.request.content[-60:], res.text[:300])
    issue = res.json()["detail"][0]
    assert field in issue["loc"] and set(issue) <= {"type", "loc", "msg", "ctx"}


@pytest.fixture
def fundraiser(client, make_user, approve):
    _, owner = make_user()
    campaign_id = client.post("/api/campaigns", headers=owner, json={**CAMPAIGN, "goal_amount": 90000}).json()["id"]
    approve(campaign_id)
    return campaign_id, owner


def test_goals(client, db_session, make_user, fundraiser):
    campaign_id, owner = fundraiser
    _, admin = make_user("ADMIN")
    before = db_session.query(Campaign).count()
    for raw in NOT_AN_AMOUNT:
        assert_refused(send(client, "POST", "/api/campaigns", owner, "goal_amount", raw, **CAMPAIGN), "goal_amount")
        assert_refused(send(client, "PUT", f"/api/campaigns/{campaign_id}", owner, "goal_amount", raw), "goal_amount")
        db_session.expire_all()
        assert db_session.query(Campaign).count() == before
        assert db_session.get(Campaign, campaign_id).goal_amount == 90000 and db_session.get(Campaign, campaign_id).status == "ACTIVE"
        assert client.get("/api/campaigns").status_code == 200
        assert client.get("/api/admin/flagged", headers=admin).status_code == 200


def test_donations(client, db_session, fake_razorpay, fundraiser):
    campaign_id, _ = fundraiser
    before = db_session.query(PaymentOrder).count()
    for raw in NOT_AN_AMOUNT:
        assert_refused(send(client, "POST", "/api/donations/create-order", {}, "amount", raw, campaign_id=campaign_id), "amount")
        assert_refused(send(client, "POST", f"/api/campaigns/{campaign_id}/donate", {}, "amount", raw), "amount")
        assert fake_razorpay.orders == {} and db_session.query(PaymentOrder).count() == before


def test_tips(client, fake_razorpay, fundraiser):
    campaign_id, _ = fundraiser
    body = {"campaign_id": campaign_id, "amount": 500}
    for raw in NEVER:
        assert_refused(send(client, "POST", "/api/donations/create-order", {}, "tip_amount", raw, **body), "tip_amount")
        assert_refused(send(client, "POST", f"/api/campaigns/{campaign_id}/donate", {}, "tip_amount", raw, amount=500), "tip_amount")
        assert fake_razorpay.orders == {}


def test_payouts(client, db_session, fundraiser):
    campaign_id, owner = fundraiser
    bank = {"bank_name": "Synthetic Bank", "ifsc_code": "SBIN0001234", "account_number": "123456789012"}
    for raw in NOT_AN_AMOUNT:
        assert_refused(send(client, "POST", f"/api/campaigns/{campaign_id}/payouts", owner, "amount", raw, **bank), "amount")
        assert db_session.query(PayoutRequest).filter(PayoutRequest.campaign_id == campaign_id).count() == 0


def test_the_checks_and_the_writing_tool(client):
    for raw in NOT_AN_AMOUNT:
        for path, field, body in (
                ("/api/ai/verify-request", "goal_amount", CAMPAIGN),
                ("/api/ai/enhance-story", "goal_amount", {"category": "MEDICAL", "rough_notes": "synthetic"}),
                ("/api/ai/benchmark-cost", "requested_amount", {"category": "MEDICAL", "description": "synthetic"})):
            assert_refused(send(client, "POST", path, {}, field, raw, **body), field)


def test_an_amount_and_tip_that_are_too_large_together(client, fake_razorpay, fundraiser):
    """Each is allowed alone.  The webhook records the total as one amount, so the total has to fit as well."""
    body = {"campaign_id": fundraiser[0], "amount": MAX_RUPEES, "tip_amount": 1}
    res = client.post("/api/donations/create-order", json=body)
    assert res.status_code == 422 and fake_razorpay.orders == {}


def test_sensible_amounts_still_work_to_the_paisa(client, fake_razorpay, fundraiser):
    campaign_id, _ = fundraiser
    for amount, tip, paise in ((1, 0, 100), (10, 0, 1000), (1234.56, 0.1, 123466), (0.1 + 0.2 + 1, 0, 130), ("500", 0, 50000),
                               (MAX_RUPEES, 0, int(MAX_RUPEES * 100))):
        res = client.post("/api/donations/create-order", json={"campaign_id": campaign_id, "amount": amount, "tip_amount": tip})
        assert res.status_code == 200 and res.json()["amount"] == paise
    done = fake_razorpay.checkout(client, campaign_id, 1234.56, 0.1)
    assert done.status_code == 201 and (done.json()["amount"], done.json()["tip_amount"]) == (1234.56, 0.1)


def test_the_goal_can_still_be_left_out_of_an_edit(client, fundraiser):
    campaign_id, owner = fundraiser
    res = client.put(f"/api/campaigns/{campaign_id}", json={"title": "Another title"}, headers=owner)
    assert res.status_code == 200 and res.json()["goal_amount"] == 90000
