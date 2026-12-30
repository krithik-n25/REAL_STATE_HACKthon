"""Visit first: a buyer can book in a building only after a verified visit there and a "yes"."""
import sqlite3

from app.errors import api_error


def booking_eligibility(conn: sqlite3.Connection, buyer_id: int, project_id: int) -> dict:
    visits = conn.execute(
        "SELECT v.* FROM site_visits v JOIN units u ON u.id = v.unit_id "
        "WHERE v.buyer_id = ? AND u.project_id = ? ORDER BY v.id DESC",
        (buyer_id, project_id),
    ).fetchall()
    done = [v for v in visits if v["status"] == "checked_in"]
    for visit in done:
        if visit["decision"] == "interested":
            return {"can_book": True, "reason": None, "visit_id": visit["id"]}
    if done:
        reason = "Tell us if you liked the visit to continue"
    elif visits:
        reason = "Your visit is scheduled – booking opens after the visit"
    else:
        reason = "Book a free site visit first"
    return {"can_book": False, "reason": reason, "visit_id": None}


def ensure_can_book(conn: sqlite3.Connection, buyer_id: int, project_id: int) -> None:
    answer = booking_eligibility(conn, buyer_id, project_id)
    if not answer["can_book"]:
        api_error(403, answer["reason"])
