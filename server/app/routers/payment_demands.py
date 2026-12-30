import sqlite3
from datetime import timezone

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.db import get_db, now_iso, parse_iso, transaction
from app.errors import api_error
from app.payments import clean_reference, document_no, record_payment, split_shares
from app.pricing import property_cost, round_half_up
from app.security import require_role
from app.serializers import demand_to_json

router = APIRouter()

DEMAND_SQL = (
    "SELECT d.*, m.name AS milestone_name, m.proof_url, m.completed_at AS verified_at, "
    "e.name AS verified_by, b.buyer_id, buyer.paid_at AS buyer_paid_at, bank.paid_at AS bank_paid_at "
    "FROM payment_demands d "
    "JOIN milestones m ON m.id = d.milestone_id JOIN bookings b ON b.id = d.booking_id "
    "LEFT JOIN users e ON e.id = m.completed_by "
    "LEFT JOIN payments buyer ON buyer.demand_id = d.id AND buyer.payer = 'buyer' "
    "LEFT JOIN payments bank ON bank.demand_id = d.id AND bank.payer = 'bank' "
)


# Every field is optional so a missing one gives OUR error text.
class DemandCreate(BaseModel):
    booking_id: int | None = None
    milestone_id: int | None = None
    due_date: str | None = None


class StagePayment(BaseModel):
    reference_no: str | None = None


def load_demands(conn: sqlite3.Connection, booking_id: int) -> list[dict]:
    rows = conn.execute(
        DEMAND_SQL + "WHERE d.booking_id = ? ORDER BY m.seq", (booking_id,)
    ).fetchall()
    return [demand_to_json(r) for r in rows]


def get_demand(conn: sqlite3.Connection, demand_id: int):
    row = conn.execute(DEMAND_SQL + "WHERE d.id = ?", (demand_id,)).fetchone()
    if row is None:
        api_error(404, "Payment demand not found")
    return row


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
    """Issues the demand letter and splits the amount between the buyer and the bank."""
    due_date = clean_due_date(body.due_date)
    with transaction(conn):
        booking = conn.execute("SELECT * FROM bookings WHERE id = ?", (body.booking_id,)).fetchone()
        if booking is None:
            api_error(404, "Booking not found")
        if booking["status"] == "cancelled":
            api_error(409, "This booking is cancelled")
        unit = conn.execute("SELECT * FROM units WHERE id = ?", (booking["unit_id"],)).fetchone()
        milestone = conn.execute(
            "SELECT * FROM milestones WHERE id = ?", (body.milestone_id,)
        ).fetchone()
        if milestone is None:
            api_error(404, "Milestone not found")
        if milestone["project_id"] != unit["project_id"]:
            api_error(400, "This milestone belongs to another project")
        if booking["stage"] != "plan_selected":
            api_error(409, "Buyer must choose a payment plan first")
        if milestone["seq"] == 1:
            api_error(400, "Booking stage is paid through the token and agreement")
        ensure_milestone_has_proof(milestone)

        amount = round_half_up(property_cost(unit) * milestone["percent_due"] / 100)
        buyer_share, bank_share = split_shares(conn, booking, unit, amount)
        now = now_iso()
        try:
            demand_id = conn.execute(
                "INSERT INTO payment_demands (booking_id, milestone_id, amount, buyer_share, "
                "bank_share, due_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (body.booking_id, body.milestone_id, amount, buyer_share, bank_share, due_date, now),
            ).lastrowid
        except sqlite3.IntegrityError:  # UNIQUE(booking_id, milestone_id)
            api_error(409, "A demand for this milestone already exists for this booking")
        conn.execute(
            "UPDATE payment_demands SET letter_no = ? WHERE id = ?",
            (document_no("DL", demand_id, now), demand_id),
        )
        row = get_demand(conn, demand_id)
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


def record_share(conn: sqlite3.Connection, demand, payer: str, reference_no: str) -> dict:
    """Record one part of the stage. The demand is paid when no part is open any more."""
    payment = record_payment(conn, demand["booking_id"], "stage", payer,
                             demand[f"{payer}_share"], reference_no, demand_id=demand["id"])
    other = "bank" if payer == "buyer" else "buyer"
    complete = demand[f"{other}_share"] == 0 or demand[f"{other}_paid_at"] is not None
    conn.execute(
        "UPDATE payment_demands SET status = ?, paid_at = ? WHERE id = ?",
        ("paid" if complete else "partially_paid", payment["paid_at"] if complete else None, demand["id"]),
    )
    return payment


@router.post("/{demand_id}/buyer-payment", status_code=201)
def pay_buyer_share(
    demand_id: int,
    body: StagePayment,
    user: dict = Depends(require_role("buyer")),
    conn: sqlite3.Connection = Depends(get_db),
):
    with transaction(conn):
        demand = get_demand(conn, demand_id)
        if demand["buyer_id"] != user["id"]:
            api_error(403, "This is not your payment")
        if demand["buyer_share"] == 0:
            api_error(400, "Nothing to pay from your side for this stage")
        if demand["buyer_paid_at"]:
            api_error(409, "Your share is already paid")
        return record_share(conn, demand, "buyer", clean_reference(body.reference_no))


@router.post("/{demand_id}/bank-disbursement", status_code=201)
def record_bank_disbursement(
    demand_id: int,
    body: StagePayment,
    user: dict = Depends(require_role("admin")),
    conn: sqlite3.Connection = Depends(get_db),
):
    with transaction(conn):
        demand = get_demand(conn, demand_id)
        if demand["bank_share"] == 0:
            api_error(400, "This stage has no bank share")
        if demand["bank_paid_at"]:
            api_error(409, "Bank share already recorded")
        return record_share(conn, demand, "bank", clean_reference(body.reference_no))
