"""Phase 5-B: the real Indian home-buying flow (CONTRACT section 10)."""
from datetime import datetime, timedelta, timezone

import pytest

from tests.test_phase2 import assert_error
from tests.test_phase3 import BAD_UTR, UTR, book, demand, hold, unit, upload
from tests.test_phase4 import (  # noqa: F401 (fixtures)
    NOT_ALLOWED, admin, arjun, book_visit, check_in, engineer, riya)

A201, A202, MUMBAI_FLAT = 9, 10, 65  # flats 1-64 are Aashray Residency, 65+ Aashray Apartments

VISIT_FIRST = "Book a free site visit first"
VISIT_SCHEDULED = "Your visit is scheduled – booking opens after the visit"
TELL_US = "Tell us if you liked the visit to continue"


def decide(client, who, visit_id, decision="interested"):
    return client.post(
        f"/api/site-visits/{visit_id}/decision", json={"decision": decision}, headers=who)


def eligibility(client, who, unit_id=A201):
    r = client.get(f"/api/bookings/eligibility?unit_id={unit_id}", headers=who)
    assert r.status_code == 200
    return r.json()


def no(reason):
    return {"can_book": False, "reason": reason, "visit_id": None}


# ---------- Part 1: visit first, then decide ----------
def test_booking_opens_only_after_a_verified_visit_and_a_yes(client, riya, admin):
    assert eligibility(client, riya) == no(VISIT_FIRST)
    visit = book_visit(client, riya).json()
    assert (visit["decision"], visit["decided_at"]) == ("pending", None)
    assert eligibility(client, riya) == no(VISIT_SCHEDULED)
    check_in(client, admin, visit["id"], visit["otp"])
    assert eligibility(client, riya) == no(TELL_US)

    r = decide(client, riya, visit["id"], "not_interested")
    assert (r.status_code, r.json()["decision"]) == (200, "not_interested")
    assert eligibility(client, riya) == no(TELL_US)

    r = decide(client, riya, visit["id"])  # a buyer may change their mind
    assert r.json()["decision"] == "interested"
    assert r.json()["decided_at"].endswith("Z")
    yes = {"can_book": True, "reason": None, "visit_id": visit["id"]}
    assert eligibility(client, riya) == yes
    assert eligibility(client, riya, A202) == yes  # any flat of the visited building
    assert eligibility(client, riya, MUMBAI_FLAT) == no(VISIT_FIRST)  # but not another building


def test_a_second_visit_does_not_take_away_the_yes(client, arjun):
    book_visit(client, arjun)
    assert eligibility(client, arjun)["can_book"] is True  # seeded: visited and interested


def test_decision_errors(client, riya, arjun, admin):
    visit = book_visit(client, riya).json()
    assert_error(decide(client, riya, visit["id"]), 409, "Finish your site visit first")
    check_in(client, admin, visit["id"], visit["otp"])
    assert_error(decide(client, arjun, visit["id"]), 403, "This is not your visit")
    assert_error(decide(client, riya, 999), 404, "Visit not found")
    for bad in ("maybe", "pending", "", None):
        assert_error(decide(client, riya, visit["id"], bad), 400,
                     "decision must be interested or not_interested")


def test_decision_and_eligibility_roles(client, riya, engineer, admin):
    for who in (engineer, admin):
        assert_error(decide(client, who, 1), 403, NOT_ALLOWED)
        assert_error(client.get("/api/bookings/eligibility?unit_id=9", headers=who), 403, NOT_ALLOWED)
    assert_error(client.get("/api/bookings/eligibility?unit_id=9"), 401, "Please log in")
    for query in ("", "?unit_id=999"):
        r = client.get(f"/api/bookings/eligibility{query}", headers=riya)
        assert_error(r, 404, "Flat not found")


def test_visit_shows_its_building_and_never_any_money(client, riya):
    visit = book_visit(client, riya).json()
    assert (visit["project_id"], visit["project_name"]) == (1, "Aashray Residency")
    assert not [key for key in visit if "amount" in key or "price" in key or "token" in key]


def test_seeded_visit(client, riya, arjun):
    def visits(who):
        return client.get("/api/site-visits", headers=who).json()["site_visits"]

    assert visits(riya) == []
    [visit] = visits(arjun)
    assert (visit["unit_no"], visit["status"], visit["decision"]) == ("A-302", "checked_in", "interested")


# ---------- Part 2: token booking + cancel rule ----------
NO_REFUND = "Cancellation with full refund is only possible within 15 days and before the agreement"


@pytest.fixture
def visited(client, riya, admin):
    visit = book_visit(client, riya).json()
    check_in(client, admin, visit["id"], visit["otp"])
    decide(client, riya, visit["id"])


@pytest.fixture
def booked(client, riya, visited):
    assert hold(client, riya).status_code == 200
    r = book(client, riya)
    assert r.status_code == 201
    return r.json()


def cancel(client, who, booking_id):
    return client.post(f"/api/bookings/{booking_id}/cancel", headers=who)


def mine(client, who):
    return client.get("/api/bookings/mine", headers=who).json()


def test_hold_and_booking_need_the_visit(client, riya, admin, db):
    def refused(reason):
        assert_error(hold(client, riya), 403, reason)
        assert_error(book(client, riya), 403, reason)
        assert unit(client)["status"] == "available"

    refused(VISIT_FIRST)
    visit = book_visit(client, riya).json()
    refused(VISIT_SCHEDULED)
    check_in(client, admin, visit["id"], visit["otp"])
    refused(TELL_US)
    decide(client, riya, visit["id"])
    assert hold(client, riya).status_code == 200
    decide(client, riya, visit["id"], "not_interested")  # changed their mind while holding
    assert_error(book(client, riya), 403, TELL_US)


def test_token_is_fixed_and_gets_a_receipt(client, riya, visited, db):
    hold(client, riya)
    r = book(client, riya, token_amount=1, token_reference=f" {UTR.lower()} ")  # amount is ignored
    assert r.status_code == 201
    b = r.json()
    year = b["booked_at"][:4]
    assert (b["token_amount"], b["stage"]) == (51000, "token_paid")
    assert b["booking_no"] == f"AAS/BK/{year}/{b['id']:04d}"
    p = b["payment"]
    assert p == {
        "id": p["id"], "booking_id": b["id"], "demand_id": None, "kind": "token", "payer": "buyer",
        "amount": 51000, "reference_no": UTR, "receipt_no": f"AAS/RC/{year}/{p['id']:04d}",
        "paid_at": b["booked_at"],
    }
    assert mine(client, riya)["payments"] == [p]
    receipts = [r["receipt_no"] for r in db.execute("SELECT receipt_no FROM payments")]
    assert len(receipts) == len(set(receipts))


def test_failed_booking_saves_no_payment(client, riya, booked, db):
    before = db.execute("SELECT COUNT(*) FROM payments").fetchone()[0]
    assert_error(book(client, riya), 409, "This flat is already booked")
    assert db.execute("SELECT COUNT(*) FROM payments").fetchone()[0] == before


def test_cancel_refunds_and_frees_the_flat(client, riya, arjun, booked, admin):
    until = datetime.fromisoformat(booked["booked_at"]) + timedelta(days=15)
    assert booked["cancel_until"] == until.strftime("%Y-%m-%dT%H:%M:%SZ")
    r = cancel(client, riya, booked["id"])
    assert r.status_code == 200
    b = r.json()
    assert (b["status"], b["cancel_until"]) == ("cancelled", None)
    assert b["cancelled_at"].endswith("Z")
    refund = b["payment"]
    assert (refund["kind"], refund["payer"], refund["amount"]) == ("refund", "buyer", -51000)
    assert refund["receipt_no"] != booked["payment"]["receipt_no"]
    assert unit(client)["status"] == "available"
    after = mine(client, riya)
    assert after["booking"]["status"] == "cancelled"
    assert [p["kind"] for p in after["payments"]] == ["token", "refund"]
    assert after["summary"]["paid_amount"] == 0
    assert_error(cancel(client, riya, booked["id"]), 409, "This booking is already cancelled")

    # The flat can be booked again, also by somebody else, and the old booking stays on record.
    assert hold(client, arjun).status_code == 200
    assert book(client, arjun).status_code == 201
    items = client.get("/api/bookings", headers=admin).json()["bookings"]
    assert [b["status"] for b in items if b["unit_id"] == A201] == ["confirmed", "cancelled"]


def test_an_active_booking_is_shown_before_a_newer_cancelled_one(client, arjun):
    hold(client, arjun)
    new = book(client, arjun).json()
    assert mine(client, arjun)["booking"]["unit_no"] == "A-201"
    cancel(client, arjun, new["id"])
    assert mine(client, arjun)["booking"]["unit_no"] == "A-302"


def test_cancel_only_within_15_days(client, riya, booked, db):
    def booked_days_ago(**ago):
        at = (datetime.now(timezone.utc) - timedelta(**ago)).strftime("%Y-%m-%dT%H:%M:%SZ")
        db.execute("UPDATE bookings SET booked_at = ? WHERE id = ?", (at, booked["id"]))

    booked_days_ago(days=15, minutes=1)
    assert mine(client, riya)["booking"]["cancel_until"] is None
    assert_error(cancel(client, riya, booked["id"]), 409, NO_REFUND)
    assert unit(client)["status"] == "booked"
    booked_days_ago(days=14, hours=23)
    assert cancel(client, riya, booked["id"]).status_code == 200


def test_cancel_only_before_the_agreement(client, riya, booked, db):
    db.execute("UPDATE bookings SET stage = 'agreement_signed' WHERE id = ?", (booked["id"],))
    assert_error(cancel(client, riya, booked["id"]), 409, NO_REFUND)
    # Agreement money already paid, but not registered yet: a token refund would lose that money.
    db.execute("UPDATE bookings SET stage = 'allotted' WHERE id = ?", (booked["id"],))
    db.execute("INSERT INTO payments (booking_id, kind, payer, amount, reference_no, receipt_no, paid_at) "
               "VALUES (?, 'agreement', 'buyer', 450700, ?, 'TEST/1', '2026-12-30T10:00:00Z')",
               (booked["id"], UTR))
    assert_error(cancel(client, riya, booked["id"]), 409, NO_REFUND)


def test_cancel_errors(client, riya, arjun, engineer, admin, booked):
    for who in (engineer, admin):
        assert_error(cancel(client, who, booked["id"]), 403, NOT_ALLOWED)
    assert_error(cancel(client, arjun, booked["id"]), 403, "This is not your booking")
    assert_error(cancel(client, riya, 999), 404, "Booking not found")


def test_no_demand_for_a_cancelled_booking(client, riya, admin, booked):
    cancel(client, riya, booked["id"])
    r = client.post("/api/payment-demands", headers=admin, json={
        "booking_id": booked["id"], "milestone_id": 2, "due_date": "2099-01-20T00:00:00Z"})
    assert_error(r, 409, "This booking is cancelled")


def test_seeded_bookings_follow_the_real_flow(client, db, arjun):
    rows = db.execute("SELECT * FROM bookings").fetchall()
    assert {(b["stage"], b["token_amount"]) for b in rows} == {("plan_selected", 51000)}
    assert {b["payment_plan"] for b in rows if b["buyer_id"] == 5} == {"self"}
    for b in rows:
        paid = db.execute("SELECT kind, amount FROM payments WHERE booking_id = ? ORDER BY id", (b["id"],))
        assert [p["kind"] for p in paid][:3] == ["token", "agreement", "govt_charges"]
    b = mine(client, arjun)["booking"]
    assert (b["payment_plan"], b["bank_name"], b["loan_amount"], b["interest_rate"], b["tenure_years"]) == (
        "home_loan", "HDFC Bank", 4030400, 8.5, 20)
    assert all(b[k] for k in ("allotment_no", "agreement_registration_no", "sanction_reference"))


# ---------- Part 3: allotment letter + Agreement for Sale ----------
# A-201: property cost 5017000 -> 10% = 501700, minus the token = 450700.
def allot(client, who, booking_id):
    return client.post(f"/api/bookings/{booking_id}/allotment", headers=who)


def pay_agreement(client, who, booking_id, reference_no=UTR):
    return client.post(f"/api/bookings/{booking_id}/agreement-payment",
                       json={"reference_no": reference_no}, headers=who)


def register(client, who, booking_id, registration_no="AHM/2026/4471"):
    return client.post(f"/api/bookings/{booking_id}/agreement",
                       json={"registration_no": registration_no}, headers=who)


def test_from_token_to_registered_agreement(client, riya, admin, booked):
    booking_id = booked["id"]
    assert_error(pay_agreement(client, riya, booking_id), 409, "Wait for your allotment letter")
    assert_error(register(client, admin, booking_id), 409, "Buyer has not paid the agreement amount yet")

    r = allot(client, admin, booking_id)
    b = r.json()
    assert (r.status_code, b["stage"], b["agreement_paid"]) == (200, "allotted", False)
    assert b["allotment_no"] == f"AAS/AL/{b['allotted_at'][:4]}/{booking_id:04d}"
    assert b["cancel_until"] == booked["cancel_until"]  # still free to cancel
    assert_error(allot(client, admin, booking_id), 409, "The allotment letter is already issued")
    assert_error(register(client, admin, booking_id), 409, "Buyer has not paid the agreement amount yet")

    assert mine(client, riya)["agreement_dues"] == {
        "property_cost": 5017000, "rera_percent": 10, "ten_percent": 501700, "token_paid": 51000,
        "agreement_amount": 450700, "stamp_duty": 234710, "registration_fee": 47900,
        "govt_charges": 282610, "total_to_pay": 733310,
    }
    r = pay_agreement(client, riya, booking_id)
    assert r.status_code == 201
    ours, government = r.json()["payments"]
    assert (ours["kind"], ours["payer"], ours["amount"]) == ("agreement", "buyer", 450700)
    assert (government["kind"], government["payer"], government["amount"]) == ("govt_charges", "buyer", 282610)
    assert ours["receipt_no"] != government["receipt_no"]
    assert_error(pay_agreement(client, riya, booking_id), 409, "Agreement amount already paid")

    after = mine(client, riya)
    assert (after["booking"]["agreement_paid"], after["booking"]["cancel_until"]) == (True, None)
    to_aashray = sum(p["amount"] for p in after["payments"] if p["kind"] != "govt_charges")
    assert to_aashray == 501700  # exactly the RERA limit before the agreement
    assert_error(cancel(client, riya, booking_id), 409, NO_REFUND)

    for empty in (None, "", "  "):
        assert_error(register(client, admin, booking_id, empty), 400, "registration_no is required")
    r = register(client, admin, booking_id, " AHM/2026/4471 ")
    b = r.json()
    assert (r.status_code, b["stage"], b["agreement_registration_no"]) == (
        200, "agreement_signed", "AHM/2026/4471")
    assert b["agreement_signed_at"].endswith("Z")
    assert_error(register(client, admin, booking_id), 409, "The agreement is already registered")
    assert_error(allot(client, admin, booking_id), 409, "The allotment letter is already issued")
    assert_error(pay_agreement(client, riya, booking_id), 409, "Agreement amount already paid")


def test_agreement_bad_reference_saves_nothing(client, riya, admin, booked):
    allot(client, admin, booked["id"])
    for bad in (None, "", "SHORT1", "HDFC-2612-300012"):
        assert_error(pay_agreement(client, riya, booked["id"], bad), 400, BAD_UTR)
    assert [p["kind"] for p in mine(client, riya)["payments"]] == ["token"]


def test_agreement_roles(client, riya, arjun, engineer, admin, booked):
    booking_id = booked["id"]
    for who in (riya, engineer):
        assert_error(allot(client, who, booking_id), 403, NOT_ALLOWED)
        assert_error(register(client, who, booking_id), 403, NOT_ALLOWED)
    for who in (admin, engineer):
        assert_error(pay_agreement(client, who, booking_id), 403, NOT_ALLOWED)
    assert_error(pay_agreement(client, arjun, booking_id), 403, "This is not your booking")
    assert_error(pay_agreement(client, riya, 999), 404, "Booking not found")
    assert_error(allot(client, admin, 999), 404, "Booking not found")
    assert_error(register(client, admin, 999), 404, "Booking not found")


def test_cancelled_booking_stops_here(client, riya, admin, booked):
    booking_id = booked["id"]
    allot(client, admin, booking_id)
    assert cancel(client, riya, booking_id).status_code == 200  # an allotment letter alone is no agreement
    for r in (allot(client, admin, booking_id), pay_agreement(client, riya, booking_id),
              register(client, admin, booking_id)):
        assert_error(r, 409, "This booking is cancelled")


# ---------- Part 4: payment plan ----------
LOAN = {"plan": "home_loan", "bank_name": "HDFC Bank", "loan_amount": 4013600, "interest_rate": 8.5,
        "tenure_years": 20, "sanction_reference": "HDFC/HL/2026/77812"}


def choose(client, who, booking_id, **change):
    return client.post(f"/api/bookings/{booking_id}/payment-plan", json={**LOAN, **change}, headers=who)


@pytest.fixture
def signed(client, riya, admin, booked):
    allot(client, admin, booked["id"])
    pay_agreement(client, riya, booked["id"])
    assert register(client, admin, booked["id"]).status_code == 200
    return booked


def test_home_loan_at_the_rbi_limit(client, riya, signed):
    before = mine(client, riya)["loan_summary"]
    assert before == {
        "property_cost": 5017000, "max_ltv_percent": 80, "max_loan": 4013600, "loan_amount": None,
        "own_contribution": None, "buyer_paid": 501700, "bank_disbursed": 0, "pre_emi": 0,
    }
    assert_error(choose(client, riya, signed["id"], loan_amount=4013601), 400,
                 "Loan cannot be more than 80% of the property cost (RBI limit)")
    r = choose(client, riya, signed["id"], sanction_reference=" HDFC/HL/2026/77812 ")
    b = r.json()
    assert (r.status_code, b["stage"], b["payment_plan"]) == (200, "plan_selected", "home_loan")
    assert {k: b[k] for k in LOAN if k != "plan"} == {k: v for k, v in LOAN.items() if k != "plan"}
    assert mine(client, riya)["loan_summary"] == {
        **before, "loan_amount": 4013600, "own_contribution": 1003400}
    assert_error(choose(client, riya, signed["id"], plan="self"), 409, "Your payment plan is already set")


def test_self_plan_ignores_loan_fields(client, riya, signed):
    b = choose(client, riya, signed["id"], plan="self").json()
    assert (b["stage"], b["payment_plan"]) == ("plan_selected", "self")
    assert all(b[k] is None for k in LOAN if k != "plan")
    summary = mine(client, riya)["loan_summary"]
    assert (summary["loan_amount"], summary["own_contribution"]) == (0, 5017000)


@pytest.mark.parametrize("cost, max_loan, percent", [
    (3_090_000, 2_781_000, 90),    # 1 BHK
    (3_500_000, 3_000_000, 90),    # the 90% slab ends at a loan of 30 lakh
    (3_800_000, 3_040_000, 80),
    (5_017_000, 4_013_600, 80),
    (7_532_000, 6_025_600, 80),    # 3 BHK: the LOAN is under 75 lakh, the cost is not
    (9_500_000, 7_500_000, 80),    # the 80% slab ends at a loan of 75 lakh
    (12_000_000, 9_000_000, 75),
])
def test_rbi_slab_depends_on_the_loan_amount(cost, max_loan, percent):
    from app.pricing import ltv_percent, max_loan as limit
    assert limit(cost) == max_loan
    assert ltv_percent(max_loan) == percent


@pytest.mark.parametrize("change, message", [
    ({"plan": "cash"}, "plan must be home_loan or self"),
    ({"plan": None}, "plan must be home_loan or self"),
    ({"bank_name": " "}, "bank_name is required"),
    ({"loan_amount": None}, "loan_amount must be more than 0"),
    ({"loan_amount": 0}, "loan_amount must be more than 0"),
    ({"loan_amount": 7500001}, "Loan cannot be more than 75% of the property cost (RBI limit)"),
    ({"interest_rate": 4.9}, "interest_rate must be between 5 and 15"),
    ({"interest_rate": 15.1}, "interest_rate must be between 5 and 15"),
    ({"interest_rate": None}, "interest_rate must be between 5 and 15"),
    ({"tenure_years": 4}, "tenure_years must be between 5 and 30"),
    ({"tenure_years": 31}, "tenure_years must be between 5 and 30"),
    ({"tenure_years": None}, "tenure_years must be between 5 and 30"),
    ({"sanction_reference": " "}, "sanction_reference is required for a home loan"),
])
def test_payment_plan_errors(client, riya, signed, change, message):
    assert_error(choose(client, riya, signed["id"], **change), 400, message)
    assert mine(client, riya)["booking"]["stage"] == "agreement_signed"


def test_payment_plan_order_and_roles(client, riya, arjun, engineer, admin, booked):
    booking_id = booked["id"]
    assert_error(choose(client, riya, booking_id), 409, "Complete the agreement first")
    allot(client, admin, booking_id)
    pay_agreement(client, riya, booking_id)
    assert_error(choose(client, riya, booking_id), 409, "Complete the agreement first")
    for who in (engineer, admin):
        assert_error(choose(client, who, booking_id), 403, NOT_ALLOWED)
    assert_error(choose(client, arjun, booking_id), 403, "This is not your booking")
    assert_error(choose(client, riya, 999), 404, "Booking not found")


# ---------- Part 5: demand letters, buyer share + bank share ----------
# A-201 costs 5017000. "5th slab complete" (milestone 3) is 15% = 752550.
# With the 80% loan the buyer still owes 1003400 - 501700 = 501700 of their own money.
SLAB5, TOP_SLAB = 3, 4
NO_PROOF = "Cannot raise a demand: this milestone has no photo proof yet"


@pytest.fixture
def loan_booking(client, riya, signed):
    return choose(client, riya, signed["id"]).json()


def buyer_pays(client, who, demand_id, reference_no=UTR):
    return client.post(f"/api/payment-demands/{demand_id}/buyer-payment",
                       json={"reference_no": reference_no}, headers=who)


def bank_pays(client, who, demand_id, reference_no="HDFCDISB20261230"):
    return client.post(f"/api/payment-demands/{demand_id}/bank-disbursement",
                       json={"reference_no": reference_no}, headers=who)


def test_demand_letter_from_photo_to_paid(client, riya, admin, engineer, loan_booking):
    booking_id = loan_booking["id"]
    assert_error(demand(client, admin, booking_id, 1), 400,
                 "Booking stage is paid through the token and agreement")
    assert_error(demand(client, admin, booking_id, SLAB5), 400, NO_PROOF)
    photo = upload(client, engineer, SLAB5).json()
    assert photo["verified_by"] == "Ramesh Mehta"
    assert_error(demand(client, admin, booking_id, TOP_SLAB), 400, NO_PROOF)

    r = demand(client, admin, booking_id, SLAB5)
    assert r.status_code == 201
    d = r.json()
    assert (d["amount"], d["buyer_share"], d["bank_share"]) == (752550, 501700, 250850)
    assert d["letter_no"] == f"AAS/DL/{d['created_at'][:4]}/{d['id']:04d}"
    assert (d["proof_url"], d["verified_by"], d["verified_at"]) == (
        photo["proof_url"], "Ramesh Mehta", photo["completed_at"])
    assert (d["status"], d["buyer_paid_at"], d["bank_paid_at"]) == ("due", None, None)

    r = buyer_pays(client, riya, d["id"])
    assert r.status_code == 201
    p = r.json()
    assert (p["kind"], p["payer"], p["amount"], p["demand_id"], p["reference_no"]) == (
        "stage", "buyer", 501700, d["id"], UTR)
    now = mine(client, riya)
    assert now["demands"][0]["status"] == "partially_paid"
    assert now["demands"][0]["buyer_paid_at"] == p["paid_at"]
    assert now["summary"]["pending_amount"] == 250850
    assert_error(buyer_pays(client, riya, d["id"]), 409, "Your share is already paid")

    r = bank_pays(client, admin, d["id"])
    assert r.status_code == 201
    assert (r.json()["payer"], r.json()["amount"]) == ("bank", 250850)
    assert r.json()["receipt_no"] != p["receipt_no"]
    assert_error(bank_pays(client, admin, d["id"]), 409, "Bank share already recorded")
    now = mine(client, riya)
    assert (now["demands"][0]["status"], now["summary"]["pending_amount"]) == ("paid", 0)
    assert now["demands"][0]["paid_at"] == now["demands"][0]["bank_paid_at"] == r.json()["paid_at"]
    loan = now["loan_summary"]
    assert (loan["buyer_paid"], loan["bank_disbursed"]) == (1003400, 250850)
    assert loan["pre_emi"] == int(250850 * LOAN["interest_rate"] / 100 / 12 + 0.5)


def test_bank_can_pay_before_the_buyer(client, riya, admin, engineer, loan_booking):
    upload(client, engineer, SLAB5)
    d = demand(client, admin, loan_booking["id"], SLAB5).json()
    assert bank_pays(client, admin, d["id"]).status_code == 201
    assert mine(client, riya)["demands"][0]["status"] == "partially_paid"
    assert buyer_pays(client, riya, d["id"]).status_code == 201
    assert mine(client, riya)["demands"][0]["status"] == "paid"


def test_own_share_is_never_asked_twice(client, riya, admin, engineer, loan_booking):
    """An open letter already asks for the buyer's money, so the next letter goes to the bank."""
    for milestone_id in (SLAB5, TOP_SLAB):
        upload(client, engineer, milestone_id)
    first = demand(client, admin, loan_booking["id"], SLAB5).json()
    second = demand(client, admin, loan_booking["id"], TOP_SLAB).json()
    assert first["buyer_share"] == 501700
    assert (second["amount"], second["buyer_share"], second["bank_share"]) == (1003400, 0, 1003400)
    assert_error(buyer_pays(client, riya, second["id"]), 400, "Nothing to pay from your side for this stage")
    assert bank_pays(client, admin, second["id"]).status_code == 201
    assert mine(client, riya)["demands"][1]["status"] == "paid"  # one part only, and it is paid


def test_self_funded_buyer_pays_everything(client, riya, admin, engineer, signed):
    choose(client, riya, signed["id"], plan="self")
    upload(client, engineer, SLAB5)
    d = demand(client, admin, signed["id"], SLAB5).json()
    assert (d["buyer_share"], d["bank_share"]) == (752550, 0)
    assert_error(bank_pays(client, admin, d["id"]), 400, "This stage has no bank share")
    assert buyer_pays(client, riya, d["id"]).status_code == 201
    assert mine(client, riya)["demands"][0]["status"] == "paid"


def test_demand_needs_a_payment_plan(client, riya, admin, signed):
    assert_error(demand(client, admin, signed["id"], 2), 409, "Buyer must choose a payment plan first")


def test_stage_payment_errors_and_roles(client, riya, arjun, admin, engineer, loan_booking):
    upload(client, engineer, SLAB5)
    booking_id = loan_booking["id"]
    for who in (riya, engineer):
        assert_error(demand(client, who, booking_id, SLAB5), 403, NOT_ALLOWED)
        assert_error(bank_pays(client, who, 1), 403, NOT_ALLOWED)
        assert_error(client.get(f"/api/payment-demands?booking_id={booking_id}", headers=who), 403, NOT_ALLOWED)
    d = demand(client, admin, booking_id, SLAB5).json()
    for who in (admin, engineer):
        assert_error(buyer_pays(client, who, d["id"]), 403, NOT_ALLOWED)
    assert_error(client.get("/api/bookings/mine", headers=engineer), 403, NOT_ALLOWED)
    assert_error(buyer_pays(client, arjun, d["id"]), 403, "This is not your payment")
    assert_error(buyer_pays(client, riya, 999), 404, "Payment demand not found")
    assert_error(bank_pays(client, admin, 999), 404, "Payment demand not found")
    for bad in (None, "", "SHORT1"):
        assert_error(buyer_pays(client, riya, d["id"], bad), 400, BAD_UTR)
        assert_error(bank_pays(client, admin, d["id"], bad), 400, BAD_UTR)
    assert mine(client, riya)["demands"][0]["status"] == "due"
    r = client.patch(f"/api/payment-demands/{d['id']}/pay", headers=riya)  # removed
    assert r.status_code in (404, 405) and set(r.json()) == {"error"}


def test_arjun_is_a_finished_example(client, arjun, db):
    m = mine(client, arjun)
    assert m["project"]["name"] == "Aashray Residency"
    (d,) = m["demands"]
    assert (d["milestone_name"], d["amount"], d["buyer_share"], d["bank_share"], d["status"]) == (
        "Foundation complete", 755700, 503800, 251900, "paid")
    assert d["verified_by"] == "Ramesh Mehta" and d["proof_url"]
    assert d["verified_at"] < d["created_at"] < d["buyer_paid_at"] <= d["paid_at"]
    assert [(p["kind"], p["payer"]) for p in m["payments"]][-2:] == [("stage", "buyer"), ("stage", "bank")]
    assert (m["loan_summary"]["bank_disbursed"], m["loan_summary"]["pre_emi"]) == (251900, 1784)
    receipts = [r[0] for r in db.execute("SELECT receipt_no FROM payments")]
    assert len(receipts) == len(set(receipts))


def test_current_step_follows_the_buyer(client, riya, admin, engineer):
    def step(text):
        m = mine(client, riya)
        assert text in m["next_step"]
        return m["current_step"]

    assert step("free site visit") == 1
    visit = book_visit(client, riya).json()
    assert step("OTP") == 3
    check_in(client, admin, visit["id"], visit["otp"])
    assert step("want to book") == 4
    decide(client, riya, visit["id"], "not_interested")
    assert step("another flat") == 1
    decide(client, riya, visit["id"])
    assert step("Book your flat") == 5
    hold(client, riya)
    booking_id = book(client, riya).json()["id"]
    assert step("allotment letter") == 6
    allot(client, admin, booking_id)
    assert step("Pay the agreement amount") == 7
    pay_agreement(client, riya, booking_id)
    assert step("register") == 7
    register(client, admin, booking_id)
    assert step("Choose") == 8
    choose(client, riya, booking_id)
    assert step("Nothing to pay now") == 9
    upload(client, engineer, SLAB5)
    d = demand(client, admin, booking_id, SLAB5).json()
    assert step("Pay your share for 5th slab complete") == 9
    buyer_pays(client, riya, d["id"])
    assert step("bank") == 9
    bank_pays(client, admin, d["id"])
    assert step("Nothing to pay now") == 9


def test_cancelled_buyer_can_book_again(client, riya, booked):
    cancel(client, riya, booked["id"])
    assert mine(client, riya)["current_step"] == 5


# ---------- Part 6: possession ----------
NOT_READY = "All stages must be verified and paid before possession"


def possession(client, who, booking_id):
    return client.post(f"/api/bookings/{booking_id}/possession", headers=who)


def test_possession_after_every_stage(client, riya, admin, engineer, loan_booking):
    booking_id = loan_booking["id"]
    assert_error(possession(client, admin, booking_id), 409, NOT_READY)
    for milestone_id in (3, 4, 5, 6):
        upload(client, engineer, milestone_id)
    assert_error(possession(client, admin, booking_id), 409, NOT_READY)  # verified, but no letters yet
    letters = [demand(client, admin, booking_id, m).json() for m in (2, 3, 4, 5, 6)]
    for d in letters:
        assert_error(possession(client, admin, booking_id), 409, NOT_READY)
        if d["buyer_share"]:
            assert buyer_pays(client, riya, d["id"]).status_code == 201
        if d["bank_share"]:
            assert bank_pays(client, admin, d["id"]).status_code == 201

    r = possession(client, admin, booking_id)
    b = r.json()
    assert (r.status_code, b["stage"]) == (200, "possession")
    assert b["possession_letter_no"] == f"AAS/PL/{b['possession_at'][:4]}/{booking_id:04d}"
    assert_error(possession(client, admin, booking_id), 409, "The possession letter is already issued")
    m = mine(client, riya)
    assert (m["current_step"], m["booking"]["possession_at"]) == (10, b["possession_at"])
    loan = m["loan_summary"]
    assert (loan["buyer_paid"], loan["bank_disbursed"]) == (1003400, 4013600)  # exactly own money + loan


def test_possession_needs_every_milestone(client, admin, engineer, riya, signed, db):
    choose(client, riya, signed["id"], plan="self")
    for m in (3, 4, 5, 6):
        upload(client, engineer, m)
    for m in (2, 3, 4, 5, 6):
        buyer_pays(client, riya, demand(client, admin, signed["id"], m).json()["id"])
    db.execute("UPDATE milestones SET status = 'pending' WHERE id = 1")
    assert_error(possession(client, admin, signed["id"]), 409, NOT_READY)


def test_possession_errors_and_roles(client, riya, engineer, admin, booked):
    for who in (riya, engineer):
        assert_error(possession(client, who, booked["id"]), 403, NOT_ALLOWED)
    assert_error(client.post(f"/api/bookings/{booked['id']}/possession"), 401, "Please log in")
    assert_error(possession(client, admin, 999), 404, "Booking not found")
    assert_error(possession(client, admin, booked["id"]), 409, NOT_READY)
    cancel(client, riya, booked["id"])
    assert_error(possession(client, admin, booked["id"]), 409, "This booking is cancelled")


# ---------- Skip OTP (prototype: nobody at the site can check the OTP yet) ----------
def skip_otp(client, who, visit_id):
    return client.post(f"/api/site-visits/{visit_id}/skip-otp", headers=who)


def test_skip_otp_then_book_with_token(client, riya, admin):
    visit = book_visit(client, riya).json()
    assert (visit["otp_skipped"], len(visit["otp"])) == (False, 4)
    r = skip_otp(client, riya, visit["id"])
    v = r.json()
    # never shown as verified: there is no check-in time
    assert (r.status_code, v["status"], v["checked_in_at"], v["otp_skipped"]) == (200, "checked_in", None, True)
    assert mine(client, riya)["current_step"] == 4
    assert eligibility(client, riya)["can_book"] is False  # skipping the OTP is not a yes
    assert_error(skip_otp(client, riya, visit["id"]), 409, "This visit is already checked in")
    assert_error(check_in(client, admin, visit["id"], visit["otp"]), 409, "This visit is already checked in")

    decide(client, riya, visit["id"], "not_interested")  # "Skip it for now"
    assert hold(client, riya).status_code == 403
    decide(client, riya, visit["id"])  # "Book with token"
    assert hold(client, riya).status_code == 200
    assert book(client, riya).status_code == 201


def test_a_real_check_in_is_not_a_skip(client, riya, admin):
    visit = book_visit(client, riya).json()
    assert check_in(client, admin, visit["id"], visit["otp"]).json()["otp_skipped"] is False


def test_skip_otp_errors_and_roles(client, riya, arjun, engineer, admin):
    visit_id = book_visit(client, riya).json()["id"]
    for who in (engineer, admin):
        assert_error(skip_otp(client, who, visit_id), 403, NOT_ALLOWED)
    assert_error(skip_otp(client, arjun, visit_id), 403, "This is not your visit")
    assert_error(skip_otp(client, riya, 999), 404, "Visit not found")
