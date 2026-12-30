"""Phase 5-B: the real Indian home-buying flow (CONTRACT section 10)."""
import pytest

from tests.test_phase2 import assert_error
from tests.test_phase3 import NOT_ALLOWED, admin, arjun, engineer, riya  # noqa: F401 (fixtures)
from tests.test_phase4 import SLOT, book_visit, check_in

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
