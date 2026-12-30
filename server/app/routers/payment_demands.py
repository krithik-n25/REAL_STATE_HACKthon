import sqlite3
from datetime import timezone

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.db import get_db, now_iso, parse_iso, transaction
from app.errors import api_error
from app.pricing import round_half_up, total_price
from app.security import require_role
from app.serializers import demand_to_json

router = APIRouter()

DEMAND_SQL = (
    "SELECT d.*, m.name AS milestone_name, m.proof_url, b.buyer_id FROM payment_demands d "
    "JOIN milestones m ON m.id = d.milestone_id JOIN bookings b ON b.id = d.booking_id "
)


# Every field is optional so a missing one gives OUR error text.
class DemandCreate(BaseModel):
    booking_id: int | None = None
    milestone_id: int | None = None
    due_date: str | None = None


def load_demands(conn: sqlite3.Connection, booking_id: int) -> list[dict]:
    rows = conn.execute(
        DEMAND_SQL + "WHERE d.booking_id = ? ORDER BY m.seq", (booking_id,)
    ).fetchall()
    return [demand_to_json(r) for r in rows]


def clean_due_date(value: str | None) -> str:
    value = (value or "").strip()
    if not value:
        api_error(400, "due_date is required")
    try:
        if not value.endswith("Z"):
            raise ValueError("not a UTC date")
        # One stored format (no milliseconds), because overdue compares the text.
        return parse_iso(value).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except (ValueError, OverflowError):
        api_error(400, "due_date must be a date like 2027-01-20T00:00:00Z")


def ensure_milestone_has_proof(milestone) -> None:
    """THE proof-before-payment rule: no photo, no money."""
    if milestone["status"] != "done" or not milestone["proof_url"]:
        api_error(400, "Cannot raise a demand: this milestone has no photo proof yet")


@router.post("", status_code=201)
def create_demand(
    body: DemandCreate,
    user: dict = Depends(require_role("admin")),
    conn: sqlite3.Connection = Depends(get_db),
):
    due_date = clean_due_date(body.due_date)
    with transaction(conn):
        unit = conn.execute(
            "SELECT u.*, b.status AS booking_status FROM bookings b JOIN units u ON u.id = b.unit_id WHERE b.id = ?",
            (body.booking_id,),
        ).fetchone()
        if unit is None:
            api_error(404, "Booking not found")
        if unit["booking_status"] == "cancelled":
            api_error(409, "This booking is cancelled")
        milestone = conn.execute(
            "SELECT * FROM milestones WHERE id = ?", (body.milestone_id,)
        ).fetchone()
        if milestone is None:
            api_error(404, "Milestone not found")
        if milestone["project_id"] != unit["project_id"]:
            api_error(400, "This milestone belongs to another project")
        ensure_milestone_has_proof(milestone)

        amount = round_half_up(total_price(unit) * milestone["percent_due"] / 100)
        try:
            demand_id = conn.execute(
                "INSERT INTO payment_demands (booking_id, milestone_id, amount, due_date, "
                "created_at) VALUES (?, ?, ?, ?, ?)",
                (body.booking_id, body.milestone_id, amount, due_date, now_iso()),
            ).lastrowid
        except sqlite3.IntegrityError:  # UNIQUE(booking_id, milestone_id)
            api_error(409, "A demand for this milestone already exists for this booking")
        row = conn.execute(DEMAND_SQL + "WHERE d.id = ?", (demand_id,)).fetchone()
    return demand_to_json(row)


@router.get("")
def list_demands(
    booking_id: int | None = None,
    user: dict = Depends(require_role("admin")),
    conn: sqlite3.Connection = Depends(get_db),
):
    if booking_id is None:
        api_error(400, "booking_id is required")
    if conn.execute("SELECT 1 FROM bookings WHERE id = ?", (booking_id,)).fetchone() is None:
        api_error(404, "Booking not found")
    return {"payment_demands": load_demands(conn, booking_id)}


@router.patch("/{demand_id}/pay")
def pay_demand(
    demand_id: int,
    user: dict = Depends(require_role("buyer")),
    conn: sqlite3.Connection = Depends(get_db),
):
    with transaction(conn):
        row = conn.execute(DEMAND_SQL + "WHERE d.id = ?", (demand_id,)).fetchone()
        if row is None:
            api_error(404, "Payment demand not found")
        if row["buyer_id"] != user["id"]:
            api_error(403, "This is not your payment")
        if row["status"] == "paid":
            api_error(409, "This demand is already paid")
        conn.execute(
            "UPDATE payment_demands SET status = 'paid', paid_at = ? WHERE id = ?",
            (now_iso(), demand_id),
        )
        row = conn.execute(DEMAND_SQL + "WHERE d.id = ?", (demand_id,)).fetchone()
    return demand_to_json(row)
