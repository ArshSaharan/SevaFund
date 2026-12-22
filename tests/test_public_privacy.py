"""What anyone can read without signing in.  Every sensitive value below is synthetic and unique, so finding one in any
public response means it leaked, whatever the field is called."""
import json

import pytest

from app.models.campaign import Campaign
from app.models.donation import Donation
from app.models.payout import PayoutRequest
from routes import all_routes

UHID, POSTCODE = "UHID-SYNTH-7731", "400099"
DOC_TITLE, DOC_TEXT = "synthetic-aadhaar-scan", "Aadhaar 2999 8888 7777 of Testpatient, chemotherapy estimate total 400000"
UPI, EMAIL, PHONE, PAN = "synthdonor@upi", "synthdonor@example.test", "9811122233", "SYNTH1234P"
HIDDEN_NAME, REF, RECEIPT, ORDER = "Hidden Synthdonor", "TXN-SYNTH-1", "80G-SYNTH-1", "order_synth1"
PAYOUT_PAN, PAYOUT_UPI = "PAYEE1234Q", "payee-synth@upi"
MODERATOR_NOTE = "synthetic moderator note"

SECRETS = [UHID, POSTCODE, DOC_TITLE, "2999 8888 7777", "/private-documents/", UPI, EMAIL, PHONE, PAN, HIDDEN_NAME, REF,
           RECEIPT, ORDER, PAYOUT_PAN, PAYOUT_UPI, MODERATOR_NOTE]
# Fields that must not exist in public responses even when they are empty.
PRIVATE_FIELDS = ["hospital_patient_uhid", "postal_code", "creator_id", "risk_level", "ai_recommendation", "upi_id",
                  "donor_id", "donor_email", "donor_phone", "donor_pan", "transaction_ref", "gateway_payment_id",
                  "gateway_order_id", "tax_exemption_80g_number", "detailed_analysis", "supporting_evidence", "red_flags",
                  "file_url", "admin_notes"]


@pytest.fixture
def uploads(monkeypatch, tmp_path):
    import app.routers.documents as documents
    import app.services.rag as rag
    monkeypatch.setattr(rag, "UPLOAD_DIR", tmp_path)
    monkeypatch.setattr(documents, "UPLOAD_DIR", tmp_path)
    return tmp_path


def upload(client, headers, text=DOC_TEXT):
    res = client.post("/api/documents/upload", headers=headers, data={"doc_type": "GOVERNMENT_ID", "title": DOC_TITLE},
                      files={"file": ("scan.txt", text.encode(), "text/plain")})
    assert res.status_code == 201
    return res.json()


@pytest.fixture
def fundraiser(client, db_session, make_user, uploads):
    """A fundraiser with a document, donations, a payout and a moderator's note, all holding synthetic private data."""
    _, owner = make_user()
    document = upload(client, owner)
    created = client.post("/api/campaigns", headers=owner, json={
        "title": "Chemotherapy for Testpatient", "category": "MEDICAL", "goal_amount": 400000.0, "city": "Mumbai",
        "story": "Testpatient needs chemotherapy; the estimate total is 400000.", "beneficiary_name": "Testpatient",
        "hospital_patient_uhid": UHID, "postal_code": POSTCODE, "proof_documents": [document]})
    assert created.status_code == 201
    campaign_id = created.json()["id"]
    _, admin = make_user("ADMIN")
    client.post(f"/api/admin/campaigns/{campaign_id}/decision", headers=admin,
                json={"decision": "APPROVE", "notes": MODERATOR_NOTE})
    common = dict(campaign_id=campaign_id, amount=500, tip_amount=0, fee_amount=0, net_amount=500, payment_status="COMPLETED",
                  payment_method="UPI", donor_email=EMAIL, donor_phone=PHONE, donor_pan=PAN, upi_id=UPI)
    db_session.add_all([
        Donation(**common, donor_name=HIDDEN_NAME, is_anonymous=True, transaction_ref=REF, tax_exemption_80g_number=RECEIPT,
                 gateway_order_id=ORDER, support_message="Get well"),
        Donation(**common, donor_name="Named Donor", is_anonymous=False),
        PayoutRequest(campaign_id=campaign_id, amount=1, payout_method="UPI_PAYOUT", beneficiary_pan=PAYOUT_PAN,
                      upi_id=PAYOUT_UPI, status="PENDING_REVIEW")])
    db_session.commit()
    yield {"id": campaign_id, "document": document, "owner": owner, "admin": admin}
    for model in (Donation, PayoutRequest):                 # the references are unique, and the database outlives a test
        db_session.query(model).filter(model.campaign_id == campaign_id).delete()
    db_session.commit()


def public_urls(campaign_id):
    base = f"/api/campaigns/{campaign_id}"
    listing = ["", "?search=Testpatient", "?status=ACTIVE", "?category=MEDICAL", "?min_score=0", "?sort_by=newest&limit=100"]
    return [f"/api/campaigns{q}" for q in listing] + [base, f"{base}/audit", f"{base}/donations", f"{base}/updates"]


def fields(value):
    if isinstance(value, dict):
        return set(value) | {f for v in value.values() for f in fields(v)}
    return {f for v in value for f in fields(v)} if isinstance(value, list) else set()


def test_no_private_value_or_field_appears_in_any_public_response(client, make_user, fundraiser):
    file_name = fundraiser["document"]["file_url"].rsplit("/", 1)[1]
    _, someone_else = make_user()
    for headers in ({}, someone_else, fundraiser["owner"]):
        for url in public_urls(fundraiser["id"]):
            res = client.get(url, headers=headers)
            assert res.status_code == 200, url
            assert [s for s in SECRETS + [file_name] if s in res.text] == [], url
            assert fields(res.json()) & set(PRIVATE_FIELDS) == set(), url


def test_every_public_route_that_returns_data_is_covered():
    """A new GET route without a sign-in check must be added to public_urls() above, or be listed here on purpose."""
    def signed_in(dependant):
        names = {getattr(d.call, "__name__", "") for d in dependant.dependencies}
        return "get_current_user" in names or any(signed_in(d) for d in dependant.dependencies)
    public = {r.path for r in all_routes() if hasattr(r, "dependant") and "GET" in r.methods and not signed_in(r.dependant)}
    assert public == {
        "/api/campaigns", "/api/campaigns/{campaign_id}", "/api/campaigns/{campaign_id}/audit",
        "/api/campaigns/{campaign_id}/donations", "/api/campaigns/{campaign_id}/updates",
        "/api/donations/{transaction_ref}",                  # only for someone holding the reference; tested below
        "/api/auth/methods", "/api/health", "/"}             # no personal data


def test_the_site_still_gets_what_it_shows(client, fundraiser):
    c = client.get(f"/api/campaigns/{fundraiser['id']}").json()
    assert c["title"] == "Chemotherapy for Testpatient" and c["beneficiary_name"] == "Testpatient" and c["city"] == "Mumbai"
    assert c["status"] == "ACTIVE" and c["authenticity_score"] > 0 and c["ai_verified_at"]
    assert c["proof_documents"] == [{"doc_type": "GOVERNMENT_ID"}]
    audit = client.get(f"/api/campaigns/{fundraiser['id']}/audit").json()
    assert set(audit["dimensions"]) == {"plausibility", "specificity", "red_flag_score", "documentation"}
    assert audit["overall_score"] == c["authenticity_score"] and audit["created_at"]
    donations = {d["donor_name"]: d for d in client.get(f"/api/campaigns/{fundraiser['id']}/donations").json()}
    assert set(donations) == {"Anonymous Supporter", "Named Donor"}
    assert donations["Anonymous Supporter"]["amount"] == 500 and donations["Anonymous Supporter"]["support_message"] == "Get well"


def test_moderators_still_see_what_they_need(client, db_session, fundraiser):
    ledger = client.get("/api/admin/donations", headers=fundraiser["admin"], params={"campaign_id": fundraiser["id"]}).text
    assert all(value in ledger for value in (UPI, EMAIL, PHONE, PAN, HIDDEN_NAME, REF))
    db_session.query(Campaign).filter(Campaign.id == fundraiser["id"]).update({"status": "FLAGGED"})
    db_session.commit()
    assert UHID in client.get("/api/admin/flagged", headers=fundraiser["admin"]).text


@pytest.mark.parametrize("status", ["PENDING_VERIFICATION", "FLAGGED", "REJECTED", "flagged", "anything"])
def test_the_moderation_queue_cannot_be_listed_by_the_public(client, make_user, status):
    for headers in ({}, make_user()[1]):
        assert client.get("/api/campaigns", params={"status": status}, headers=headers).status_code == 403


def test_unapproved_fundraisers_are_not_listed_or_searchable(client, make_user):
    _, owner = make_user()
    res = client.post("/api/campaigns", headers=owner, json={
        "title": "Unapproved Zyxwpatient", "category": "MEDICAL", "goal_amount": 1000.0,
        "story": "A synthetic story that nobody has reviewed yet."})
    assert res.status_code == 201
    for query in ("?search=Zyxwpatient", "?sort_by=newest&limit=100"):
        assert "Zyxwpatient" not in client.get(f"/api/campaigns{query}").text


def test_a_receipt_needs_its_reference_and_hides_an_anonymous_donor(client, fundraiser):
    res = client.get(f"/api/donations/{REF}")
    assert res.status_code == 200 and res.json()["donor_name"] == "Anonymous"
    assert [s for s in (HIDDEN_NAME, UPI, EMAIL, PHONE, PAN) if s in res.text] == []
    assert client.get("/api/donations/TXN-SYNTH-").status_code == 404


def test_payout_details_are_for_the_organiser_and_moderators_only(client, make_user, fundraiser):
    url = f"/api/campaigns/{fundraiser['id']}/payouts"
    assert client.get(url).status_code == 401
    assert client.get(url, headers=make_user()[1]).status_code == 403
    assert PAYOUT_PAN in client.get(url, headers=fundraiser["owner"]).text


# ------------------------------------------------------------------ uploaded documents
def precheck(client, headers, *documents):
    return client.post("/api/ai/verify-request", headers=headers, json={
        "title": "Synthetic", "category": "MEDICAL", "story": "Aadhaar chemotherapy estimate total Testpatient",
        "goal_amount": 400000, "documents": list(documents)})


def test_only_the_uploader_can_have_a_document_read(client, make_user, fundraiser):
    """The check quotes the documents it is given, so naming someone else's file used to return its text."""
    document = fundraiser["document"]
    name = document["file_url"].rsplit("/", 1)[1]
    assert "2999 8888 7777" in precheck(client, fundraiser["owner"], document).text
    _, attacker = make_user()
    for headers in ({}, attacker):
        for file_url in (document["file_url"], name, f"https://example.com/{name}", f"/private-documents/x/../{name}?a=1"):
            res = precheck(client, headers, {"title": "t", "doc_type": "OTHER", "file_url": file_url})
            assert res.status_code == 403 and "2999" not in res.text, file_url


def test_another_persons_document_cannot_be_attached_to_a_fundraiser(client, db_session, make_user, fundraiser):
    _, attacker = make_user()
    before = db_session.query(Campaign).count()
    res = client.post("/api/campaigns", headers=attacker, json={
        "title": "Borrowed documents", "category": "MEDICAL", "goal_amount": 400000.0,
        "story": "Aadhaar chemotherapy estimate total Testpatient", "proof_documents": [fundraiser["document"]]})
    assert res.status_code == 403 and db_session.query(Campaign).count() == before


def test_the_check_still_works_signed_out_and_with_references_that_are_not_uploads(client):
    assert precheck(client, {}).status_code == 200
    for file_url in ("https://example.com/estimate.pdf", "/private-documents/../../etc/passwd", "", None, "a\x00b", 7, "x" * 5000):
        assert precheck(client, {}, {"title": "t", "file_url": file_url}).status_code == 200, file_url


def test_the_owner_can_recheck_a_fundraiser_with_its_documents(client, fundraiser):
    res = client.post(f"/api/campaigns/{fundraiser['id']}/verify", headers=fundraiser["owner"])
    assert res.status_code == 200 and "2999 8888 7777" in json.dumps(res.json()["supporting_evidence"])
