"""A fundraiser that no moderator has approved can be opened by its organiser and by moderators, and by nobody else."""
import pytest

from app.models.campaign import Campaign
from app.models.donation import Donation
from app.models.update import CampaignUpdate

PUBLIC = ["ACTIVE", "PAUSED", "COMPLETED"]
HIDDEN = ["PENDING_VERIFICATION", "PENDING", "FLAGGED", "REJECTED", "DRAFT", "", "active"]      # and anything unknown
PARTS = ["", "/audit", "/donations", "/updates"]
WORDS = ["Zyxpatient", "Zyxstory", "Zyxupdate", "Zyxdonor"]


@pytest.fixture
def fundraiser(client, db_session, make_user):
    _, owner = make_user()
    res = client.post("/api/campaigns", headers=owner, json={
        "title": "Treatment for Zyxpatient", "category": "MEDICAL", "goal_amount": 50000,
        "story": "Zyxstory, a synthetic account of an illness."})
    campaign_id = res.json()["id"]
    db_session.add_all([
        CampaignUpdate(campaign_id=campaign_id, title="Zyxupdate", content="Synthetic update"),
        Donation(campaign_id=campaign_id, donor_name="Zyxdonor", amount=5, tip_amount=0, fee_amount=0, net_amount=5,
                 payment_status="COMPLETED", payment_method="UPI")])
    db_session.commit()

    def with_status(status):
        db_session.query(Campaign).filter(Campaign.id == campaign_id).update({"status": status})
        db_session.commit()
        return campaign_id
    return with_status, owner


@pytest.mark.parametrize("status", HIDDEN)
def test_other_people_cannot_tell_it_exists(client, make_user, fundraiser, status):
    with_status, _ = fundraiser
    campaign_id = with_status(status)
    for headers in ({}, make_user()[1], {"Authorization": "Bearer forged.token.here"}):
        for part in PARTS:
            res = client.get(f"/api/campaigns/{campaign_id}{part}", headers=headers)
            unknown = client.get(f"/api/campaigns/99999999{part}", headers=headers)
            assert (res.status_code, res.json()) == (unknown.status_code, unknown.json()) == (404, {"detail": "Campaign not found"})


@pytest.mark.parametrize("status", HIDDEN + PUBLIC)
def test_its_organiser_and_moderators_can_open_all_of_it(client, make_user, fundraiser, status):
    with_status, owner = fundraiser
    campaign_id = with_status(status)
    for headers in (owner, make_user("ADMIN")[1], make_user("TRUST_REVIEWER")[1]):
        pages = [client.get(f"/api/campaigns/{campaign_id}{part}", headers=headers) for part in PARTS]
        assert [p.status_code for p in pages] == [200] * 4
        assert all(word in "".join(p.text for p in pages) for word in WORDS)
        assert pages[0].json()["status"] == status


@pytest.mark.parametrize("status", PUBLIC)
def test_everyone_can_open_one_that_was_approved(client, make_user, fundraiser, status):
    with_status, _ = fundraiser
    campaign_id = with_status(status)
    for headers in ({}, make_user()[1]):
        assert [client.get(f"/api/campaigns/{campaign_id}{part}", headers=headers).status_code for part in PARTS] == [200] * 4


def test_it_disappears_again_when_the_organiser_changes_it(client, fundraiser, approve):
    with_status, owner = fundraiser
    campaign_id = with_status("FLAGGED")
    approve(campaign_id)
    assert client.get(f"/api/campaigns/{campaign_id}").status_code == 200
    client.put(f"/api/campaigns/{campaign_id}", json={"story": "Something no moderator has read yet."}, headers=owner)
    assert client.get(f"/api/campaigns/{campaign_id}").status_code == 404
    assert client.get(f"/api/campaigns/{campaign_id}", headers=owner).json()["story"].startswith("Something")


def test_another_organiser_is_an_ordinary_visitor(client, make_user, fundraiser):
    with_status, _ = fundraiser
    campaign_id = with_status("PENDING_VERIFICATION")
    _, other = make_user()
    client.post("/api/campaigns", headers=other, json={"title": "Their own fundraiser", "category": "MEDICAL", "goal_amount": 5000,
                                                       "story": "A synthetic story of somebody else."})
    assert client.get(f"/api/campaigns/{campaign_id}", headers=other).status_code == 404


def test_what_the_organiser_opens_is_still_the_public_version(client, fundraiser):
    """This page shows what donors will see; the private details stay with the routes that need them."""
    with_status, owner = fundraiser
    page = client.get(f"/api/campaigns/{with_status('FLAGGED')}", headers=owner).json()
    assert not {"hospital_patient_uhid", "risk_level", "ai_recommendation", "creator_id"} & set(page)
