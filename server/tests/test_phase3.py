import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pytest

from app.db import parse_iso
from tests.conftest import add_visit
from tests.test_phase2 import NEW_ID, PROJECT, assert_error, login

NEW_BOOKING = 41  # the seed has 40 bookings

A201 = 9  # total price 5359610
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 50
JPG = b"\xff\xd8\xff\xe0" + b"\x00" * 50
DUE = "2099-01-20T00:00:00Z"
NOT_ALLOWED = "You are not allowed to do this"
ALREADY_BOOKED = "This flat is already booked"
NO_PROOF = "Cannot raise a demand: this milestone has no photo proof yet"
BAD_DATE = "due_date must be a date like 2027-01-20T00:00:00Z"
ONLY_IMAGES = "Only JPG or PNG photos are allowed"

UTR = "HDFC26123000012345"
BAD_UTR = "Enter a valid UTR / reference number (12–22 letters or digits)"

BOOKING = {
    "unit_id": A201, "buyer_name": "Riya Patel", "phone": "9876543210",
    "co_owner_name": "Meena Patel", "visit_needs": ["wheelchair"], "token_reference": UTR,
}


@pytest.fixture
def riya(client, db):
    add_visit(db)  # Phase 5-B: visit first
    return login(client, "riya@aashray.in")


@pytest.fixture
def arjun(client):
    return login(client, "arjun@aashray.in")


@pytest.fixture
def engineer(client):
    return login(client, "engineer@aashray.in")


@pytest.fixture
def admin(client):
    return login(client, "admin@aashray.in")


def hold(client, who, unit_id=A201):
    return client.post(f"/api/units/{unit_id}/hold", headers=who)


def book(client, who, **change):
    return client.post("/api/bookings", json={**BOOKING, **change}, headers=who)


def upload(client, who, milestone_id=3, name="slab.png", data=PNG, kind="image/png"):
    return client.post(
        f"/api/milestones/{milestone_id}/proof", files={"photo": (name, data, kind)}, headers=who)


def demand(client, who, booking_id, milestone_id=3, **change):
    body = {"booking_id": booking_id, "milestone_id": milestone_id, "due_date": DUE, **change}
    return client.post("/api/payment-demands", json=body, headers=who)


def unit(client, unit_id=A201):
    return client.get(f"/api/units/{unit_id}").json()["unit"]


@pytest.fixture
def riya_booking(client, riya):
    assert hold(client, riya).status_code == 200
    r = book(client, riya)
    assert r.status_code == 201
    return r.json()


@pytest.fixture
def ready_booking(riya_booking, db):
    """The paperwork is done and the buyer pays with their own money: ready for stage payments."""
    db.execute("UPDATE bookings SET stage = 'plan_selected', payment_plan = 'self' WHERE id = ?",
               (riya_booking["id"],))
    return riya_booking


# ---------- Roles ----------
def test_roles_on_every_route(client, riya, engineer, admin):
    routes = [
        ("POST", "/api/units/9/hold", "buyer"),
        ("DELETE", "/api/units/9/hold", "buyer"),
        ("POST", "/api/bookings", "buyer"),
        ("GET", "/api/bookings/mine", "buyer"),
        ("GET", "/api/bookings", "admin"),
        ("POST", "/api/milestones/3/proof", "site_engineer"),
        ("POST", "/api/payment-demands", "admin"),
        ("GET", "/api/payment-demands", "admin"),
        ("POST", "/api/payment-demands/1/buyer-payment", "buyer"),
        ("POST", "/api/payment-demands/1/bank-disbursement", "admin"),
    ]
    people = {"buyer": riya, "site_engineer": engineer, "admin": admin}
    for method, url, allowed in routes:
        assert_error(client.request(method, url), 401, "Please log in")
        for role, headers in people.items():
            if role != allowed:
                assert_error(client.request(method, url, headers=headers), 403, NOT_ALLOWED)


# ---------- Hold ----------
def test_hold(client, riya, arjun, db):
    r = hold(client, riya)
    assert r.status_code == 200
    first = r.json()
    assert first == {"unit_id": A201, "status": "on_hold", "hold_until": first["hold_until"]}
    assert first["hold_until"].endswith("Z")
    left = parse_iso(first["hold_until"]) - datetime.now(timezone.utc)
    assert timedelta(minutes=14, seconds=50) < left <= timedelta(minutes=15)
    assert unit(client)["status"] == "on_hold"

    # Holding again does not extend the time.
    db.execute("UPDATE units SET hold_until = '2099-01-01T00:00:00Z' WHERE id = 9")
    assert hold(client, riya).json()["hold_until"] == "2099-01-01T00:00:00Z"

    assert_error(hold(client, arjun), 409,
                 "This flat is on hold by another buyer. Try again in a few minutes")
    assert_error(hold(client, riya, 4), 409, ALREADY_BOOKED)  # A-G04, seeded as booked
    assert_error(hold(client, riya, 999), 404, "Flat not found")


def test_expired_hold_can_be_taken_by_another_buyer(client, riya, arjun, db):
    hold(client, riya)
    db.execute("UPDATE units SET hold_until = '2020-01-01T00:00:00Z' WHERE id = 9")
    assert hold(client, arjun).status_code == 200
    assert_error(book(client, riya), 403, "Hold this flat first")


def test_release(client, riya, arjun, db):
    def release(who, unit_id=A201):
        return client.delete(f"/api/units/{unit_id}/hold", headers=who)

    assert_error(release(riya), 403, "You do not hold this flat")
    hold(client, riya)
    assert_error(release(arjun), 403, "You do not hold this flat")
    r = release(riya)
    assert (r.status_code, r.json()) == (
        200, {"unit_id": A201, "status": "available", "hold_until": None})
    assert db.execute("SELECT held_by FROM units WHERE id = 9").fetchone()["held_by"] is None
    assert_error(release(riya, 999), 404, "Flat not found")


# ---------- Booking ----------
def test_booking(client, riya, arjun):
    hold(client, riya)
    assert_error(book(client, arjun), 403, "Hold this flat first")
    r = book(client, riya)
    assert r.status_code == 201
    b = r.json()
    sent = {k: v for k, v in BOOKING.items() if k != "token_reference"}
    assert {**b, "id": NEW_BOOKING, "buyer_id": 1, "unit_no": "A-201", "status": "confirmed", **sent} == b
    assert re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", b["booked_at"])
    assert (unit(client)["status"], unit(client)["hold_until"]) == ("booked", None)
    assert_error(book(client, riya), 409, ALREADY_BOOKED)
    assert_error(hold(client, arjun), 409, ALREADY_BOOKED)


def test_booking_needs_a_hold_and_a_real_flat(client, riya):
    assert_error(book(client, riya), 403, "Hold this flat first")
    assert_error(book(client, riya, unit_id=999), 404, "Flat not found")
    assert_error(book(client, riya, unit_id=None), 404, "Flat not found")


@pytest.mark.parametrize("change, message", [
    ({"buyer_name": " ", "phone": "1"}, "buyer_name is required"),
    ({"buyer_name": None}, "buyer_name is required"),
    ({"phone": "12345", "token_reference": ""}, "phone must be 10 digits"),
    ({"phone": "9876543210\n"}, "phone must be 10 digits"),
    ({"phone": None}, "phone must be 10 digits"),
    ({"token_reference": None}, BAD_UTR),
    ({"token_reference": ""}, BAD_UTR),
    ({"token_reference": "HDFC2612300"}, BAD_UTR),
    ({"token_reference": "A" * 23}, BAD_UTR),
    ({"token_reference": "HDFC-2612-300012"}, BAD_UTR),
    ({"token_reference": "૧૨૩૪૫૬૭૮૯૦૧૨"}, BAD_UTR),
    ({"visit_needs": ["wheelchair", "spa"]}, "visit_needs has an unknown value"),
])
def test_booking_validation(client, riya, change, message):
    hold(client, riya)
    assert_error(book(client, riya, **change), 400, message)
    assert unit(client)["status"] == "on_hold"  # the hold survives a typing mistake


def test_optional_booking_fields(client, riya):
    hold(client, riya)
    r = book(client, riya, co_owner_name=None, visit_needs=None)
    assert r.status_code == 201
    assert (r.json()["co_owner_name"], r.json()["visit_needs"]) == (None, [])


def test_expired_hold_cannot_book(client, riya, db):
    hold(client, riya)
    db.execute("UPDATE units SET hold_until = '2020-01-01T00:00:00Z' WHERE id = 9")
    assert_error(book(client, riya), 400, "Your hold has expired. Please hold the flat again")
    row = db.execute("SELECT status, hold_until, held_by FROM units WHERE id = 9").fetchone()
    assert tuple(row) == ("available", None, None)


def test_database_itself_refuses_a_second_booking(client, riya, riya_booking, db):
    # Pretend our own checks had a bug and the flat looked free again.
    db.execute("UPDATE units SET status = 'on_hold', held_by = 1, "
               "hold_until = '2099-01-01T00:00:00Z' WHERE id = 9")
    assert_error(book(client, riya), 409, ALREADY_BOOKED)


def test_simultaneous_confirms_make_one_booking(client, riya, db):
    hold(client, riya)
    with ThreadPoolExecutor(8) as pool:
        codes = sorted(r.status_code for r in pool.map(lambda _: book(client, riya), range(8)))
    assert codes == [201] + [409] * 7
    assert db.execute("SELECT COUNT(*) FROM bookings WHERE unit_id = 9").fetchone()[0] == 1


def test_my_booking(client, riya, arjun):
    r = client.get("/api/bookings/mine", headers=riya)
    assert (r.status_code, r.json()) == (
        200, {"booking": None, "unit": None, "project": None, "demands": [], "payments": [],
              "agreement_dues": None, "loan_summary": None, "summary": None,
              "current_step": 5, "next_step": "Book your flat with the refundable token"})

    mine = client.get("/api/bookings/mine", headers=arjun).json()
    assert mine["booking"]["unit_no"] == mine["unit"]["unit_no"] == "A-302"
    assert mine["unit"] == unit(client, 14)
    assert [d["milestone_name"] for d in mine["demands"]] == ["Foundation complete"]
    assert mine["summary"] == {
        "total_price": mine["unit"]["total_price"],
        # A-302 costs 5038000: 10% to Aashray, and 5.9% of 4810000 to the government
        "paid_amount": 503800 + 283790 + mine["demands"][0]["amount"],
        "pending_amount": 0,
    }


def test_admin_booking_list(client, admin, riya_booking):
    r = client.get("/api/bookings", headers=admin)
    assert r.status_code == 200
    items = r.json()["bookings"]
    assert items[0] == {**{k: v for k, v in riya_booking.items() if k != "payment"}, "project_id": 1}
    assert [b["id"] for b in items] == list(range(NEW_BOOKING, 0, -1))


# ---------- Milestones ----------
def test_milestone_list(client):
    items = client.get("/api/milestones").json()["milestones"]
    assert [m["seq"] for m in items] == [1, 2, 3, 4, 5, 6]
    assert items[2] == {
        "id": 3, "project_id": 1, "seq": 3, "name": "5th slab complete",
        "percent_due": 15, "status": "pending", "proof_url": None, "completed_at": None,
        "verified_by": None,
    }
    assert client.get("/api/milestones?project_id=99").json() == {"milestones": []}


def test_upload_proof(client, engineer, db):
    r = upload(client, engineer)
    assert r.status_code == 200
    m = r.json()
    assert (m["id"], m["status"]) == (3, "done")
    assert re.fullmatch(r"/uploads/m3_\d+\.png", m["proof_url"])
    assert m["completed_at"].endswith("Z")
    assert client.get(m["proof_url"]).content == PNG
    assert client.get("/api/milestones").json()["milestones"][2] == m
    assert db.execute("SELECT completed_by FROM milestones WHERE id = 3").fetchone()[0] == 3
    assert_error(upload(client, engineer), 409, "This milestone is already done")
    assert upload(client, engineer, 4, "TOP.JPEG", JPG, "image/jpeg").json()["proof_url"].endswith(".jpg")


def test_upload_errors(client, engineer):
    assert_error(client.post("/api/milestones/3/proof", headers=engineer), 400, "Photo proof is required")
    assert_error(upload(client, engineer, 3, "notes.txt", b"hello", "text/plain"), 400, ONLY_IMAGES)
    # A web page renamed to .png is still not a photo.
    assert_error(upload(client, engineer, 3, "x.png", b"<script></script>"), 400, ONLY_IMAGES)
    big = PNG + b"\x00" * (5 * 1024 * 1024)
    assert_error(upload(client, engineer, data=big), 400, "Photo must be smaller than 5 MB")
    assert_error(upload(client, engineer, 999), 404, "Milestone not found")
    assert client.get("/api/milestones").json()["milestones"][2]["status"] == "pending"


def test_new_project_gets_the_standard_milestones(client, admin):
    client.post("/api/projects", json=PROJECT, headers=admin)
    new = client.get(f"/api/milestones?project_id={NEW_ID}").json()["milestones"]
    old = client.get("/api/milestones").json()["milestones"]
    assert len(new) == 6
    assert [(m["seq"], m["name"], m["percent_due"]) for m in new] == [
        (m["seq"], m["name"], m["percent_due"]) for m in old]
    assert all((m["status"], m["proof_url"]) == ("pending", None) for m in new)


# ---------- Payment demands ----------
def test_no_demand_without_photo_proof(client, admin, ready_booking, db):
    assert_error(demand(client, admin, NEW_BOOKING, 4), 400, NO_PROOF)
    # "done" without a photo is not enough either.
    db.execute("UPDATE milestones SET status = 'done' WHERE id = 4")
    assert_error(demand(client, admin, NEW_BOOKING, 4), 400, NO_PROOF)


def test_demand_and_payment(client, riya, engineer, admin, ready_booking):
    proof = upload(client, engineer).json()
    r = demand(client, admin, NEW_BOOKING)
    assert r.status_code == 201
    d = r.json()
    assert d == {
        "id": 2, "booking_id": NEW_BOOKING, "milestone_id": 3, "milestone_name": "5th slab complete",
        "letter_no": d["letter_no"], "amount": 752550, "buyer_share": 752550, "bank_share": 0,
        "due_date": DUE, "status": "due", "proof_url": proof["proof_url"],
        "verified_by": "Ramesh Mehta", "verified_at": proof["completed_at"],
        "created_at": d["created_at"], "buyer_paid_at": None, "bank_paid_at": None, "paid_at": None,
    }
    assert_error(demand(client, admin, NEW_BOOKING), 409,
                 "A demand for this milestone already exists for this booking")
    mine = client.get("/api/bookings/mine", headers=riya).json()
    assert mine["demands"] == [d]
    assert mine["summary"] == {
        "total_price": 5359610, "paid_amount": 51000, "pending_amount": 752550}

    r = client.post("/api/payment-demands/2/buyer-payment", json={"reference_no": UTR}, headers=riya)
    assert r.status_code == 201
    paid_at = r.json()["paid_at"]
    mine = client.get("/api/bookings/mine", headers=riya).json()
    assert mine["demands"] == [{**d, "status": "paid", "buyer_paid_at": paid_at, "paid_at": paid_at}]
    assert mine["summary"] == {"total_price": 5359610, "paid_amount": 803550, "pending_amount": 0}


def test_demand_errors(client, admin, riya_booking):
    for value in (None, "", " "):
        assert_error(demand(client, admin, 999, due_date=value), 400, "due_date is required")
    for value in ("soon", "2027-13-01T00:00:00Z", "2027-01-20", "2027-01-20T00:00:00"):
        assert_error(demand(client, admin, 999, due_date=value), 400, BAD_DATE)
    assert_error(demand(client, admin, 999), 404, "Booking not found")
    assert_error(demand(client, admin, NEW_BOOKING, 999), 404, "Milestone not found")
    client.post("/api/projects", json=PROJECT, headers=admin)
    assert_error(demand(client, admin, NEW_BOOKING, 7), 400, "This milestone belongs to another project")


def test_browser_date_is_stored_in_contract_format(client, admin, ready_booking):
    r = demand(client, admin, NEW_BOOKING, 2, due_date="2099-01-20T00:00:00.000Z")
    assert r.json()["due_date"] == DUE


def test_overdue_and_demand_list(client, riya, engineer, admin, ready_booking):
    upload(client, engineer, 3)
    demand(client, admin, NEW_BOOKING, 3)
    demand(client, admin, NEW_BOOKING, 2, due_date="2020-01-01T00:00:00Z")
    r = client.get(f"/api/payment-demands?booking_id={NEW_BOOKING}", headers=admin)
    assert r.status_code == 200
    items = r.json()["payment_demands"]
    assert [(d["milestone_id"], d["status"]) for d in items] == [(2, "overdue"), (3, "due")]
    summary = client.get("/api/bookings/mine", headers=riya).json()["summary"]
    assert summary["pending_amount"] == sum(d["amount"] for d in items)
    client.post(f"/api/payment-demands/{items[0]['id']}/buyer-payment",
                json={"reference_no": UTR}, headers=riya)
    items = client.get(f"/api/payment-demands?booking_id={NEW_BOOKING}", headers=admin).json()
    assert items["payment_demands"][0]["status"] == "paid"

    assert_error(client.get("/api/payment-demands", headers=admin), 400, "booking_id is required")
    assert_error(client.get("/api/payment-demands?booking_id=999", headers=admin), 404,
                 "Booking not found")


def test_malformed_bodies_use_the_contract_error_shape(client, riya, admin):
    for url, who in (("/api/bookings", riya), ("/api/payment-demands", admin)):
        for body in ({"unit_id": "x", "booking_id": "x"}, []):
            r = client.post(url, json=body, headers=who)
            assert r.status_code == 400
            assert set(r.json()) == {"error"}
