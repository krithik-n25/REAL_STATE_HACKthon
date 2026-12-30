import json
import secrets
import sqlite3
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.db import get_db, now_iso, parse_iso, transaction
from app.errors import api_error
from app.routers.bookings import VISIT_NEEDS
from app.security import require_role

router = APIRouter()

SLOTS = ("10:00:00", "12:00:00", "15:00:00", "17:00:00")

VISIT_SQL = (
    "SELECT v.*, b.name AS buyer_name, u.unit_no, u.project_id, p.name AS project_name "
    "FROM site_visits v JOIN users b ON b.id = v.buyer_id "
    "LEFT JOIN units u ON u.id = v.unit_id LEFT JOIN projects p ON p.id = u.project_id "
)


# Every field is optional so a missing one gives OUR error text.
class VisitCreate(BaseModel):
    unit_id: int | None = None
    visit_at: str | None = None
    visit_needs: list[str] | None = None


class CheckIn(BaseModel):
    otp: str | None = None


class Decision(BaseModel):
    decision: str | None = None


def visit_to_json(row) -> dict:
    """Contains the otp: only for the buyer who booked the visit and for admins."""
    return {
        "id": row["id"],
        "buyer_id": row["buyer_id"],
        "buyer_name": row["buyer_name"],
        "unit_id": row["unit_id"],
        "unit_no": row["unit_no"],
        "project_id": row["project_id"],
        "project_name": row["project_name"],
        "visit_at": row["visit_at"],
        "visit_needs": json.loads(row["visit_needs"]),
        "otp": row["otp"],
        "status": row["status"],
        "checked_in_at": row["checked_in_at"],
        # A skipped OTP has no check-in time, so it is never shown as a verified visit.
        "otp_skipped": row["status"] == "checked_in" and row["checked_in_at"] is None,
        "decision": row["decision"],
        "decided_at": row["decided_at"],
    }


def get_visit(conn: sqlite3.Connection, visit_id: int):
    return conn.execute(VISIT_SQL + "WHERE v.id = ?", (visit_id,)).fetchone()


def clean_visit_at(value: str | None) -> str:
    try:
        at = parse_iso((value or "").strip()).astimezone(timezone.utc)
    except (ValueError, OverflowError):  # missing or not a date
        api_error(400, "visit_at must be in the future")
    if at.strftime("%H:%M:%S") not in SLOTS:
        api_error(400, "slot must be 10:00, 12:00, 15:00 or 17:00")
    if at <= datetime.now(timezone.utc):
        api_error(400, "visit_at must be in the future")
    return at.strftime("%Y-%m-%dT%H:%M:%SZ")


@router.post("", status_code=201)
def create_visit(
    body: VisitCreate,
    user: dict = Depends(require_role("buyer")),
    conn: sqlite3.Connection = Depends(get_db),
):
    if conn.execute("SELECT 1 FROM units WHERE id = ?", (body.unit_id,)).fetchone() is None:
        api_error(404, "Flat not found")
    visit_at = clean_visit_at(body.visit_at)
    visit_needs = body.visit_needs or []
    if any(need not in VISIT_NEEDS for need in visit_needs):
        api_error(400, "visit_needs has an unknown value")

    otp = f"{secrets.randbelow(10000):04d}"
    visit_id = conn.execute(
        "INSERT INTO site_visits (buyer_id, unit_id, visit_at, visit_needs, otp, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (user["id"], body.unit_id, visit_at, json.dumps(visit_needs), otp, now_iso()),
    ).lastrowid
    return visit_to_json(get_visit(conn, visit_id))


@router.get("")
def list_visits(
    user: dict = Depends(require_role("buyer", "admin")),
    conn: sqlite3.Connection = Depends(get_db),
):
    if user["role"] == "admin":
        rows = conn.execute(VISIT_SQL + "ORDER BY v.id DESC").fetchall()
    else:
        rows = conn.execute(
            VISIT_SQL + "WHERE v.buyer_id = ? ORDER BY v.id DESC", (user["id"],)
        ).fetchall()
    return {"site_visits": [visit_to_json(r) for r in rows]}


@router.post("/{visit_id}/check-in")
def check_in(
    visit_id: int,
    body: CheckIn,
    user: dict = Depends(require_role("admin")),
    conn: sqlite3.Connection = Depends(get_db),
):
    with transaction(conn):
        visit = get_visit(conn, visit_id)
        if visit is None:
            api_error(404, "Visit not found")
        if visit["status"] == "checked_in":
            api_error(409, "This visit is already checked in")
        # encode(): compare_digest refuses text with non-English digits.
        if not secrets.compare_digest((body.otp or "").strip().encode(), visit["otp"].encode()):
            api_error(400, "Wrong OTP")
        conn.execute(
            "UPDATE site_visits SET status = 'checked_in', checked_in_at = ? WHERE id = ?",
            (now_iso(), visit_id),
        )
        visit = get_visit(conn, visit_id)
    return visit_to_json(visit)


@router.post("/{visit_id}/skip-otp")
def skip_otp(
    visit_id: int,
    user: dict = Depends(require_role("buyer")),
    conn: sqlite3.Connection = Depends(get_db),
):
    """Prototype only: go on without the OTP check. Remove this route when the site team checks OTPs."""
    with transaction(conn):
        visit = get_visit(conn, visit_id)
        if visit is None:
            api_error(404, "Visit not found")
        if visit["buyer_id"] != user["id"]:
            api_error(403, "This is not your visit")
        if visit["status"] == "checked_in":
            api_error(409, "This visit is already checked in")
        conn.execute("UPDATE site_visits SET status = 'checked_in' WHERE id = ?", (visit_id,))
        visit = get_visit(conn, visit_id)
    return visit_to_json(visit)


@router.post("/{visit_id}/decision")
def decide(
    visit_id: int,
    body: Decision,
    user: dict = Depends(require_role("buyer")),
    conn: sqlite3.Connection = Depends(get_db),
):
    """The buyer's own answer to "How was your visit?". It can be changed later."""
    with transaction(conn):
        visit = get_visit(conn, visit_id)
        if visit is None:
            api_error(404, "Visit not found")
        if visit["buyer_id"] != user["id"]:
            api_error(403, "This is not your visit")
        if body.decision not in ("interested", "not_interested"):
            api_error(400, "decision must be interested or not_interested")
        if visit["status"] != "checked_in":
            api_error(409, "Finish your site visit first")
        conn.execute(
            "UPDATE site_visits SET decision = ?, decided_at = ? WHERE id = ?",
            (body.decision, now_iso(), visit_id),
        )
        visit = get_visit(conn, visit_id)
    return visit_to_json(visit)
