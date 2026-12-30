"""Recorded payments. No real money moves: a real bank/UPI integration can plug in here."""
import re
import sqlite3
from datetime import timedelta

from app.config import TOKEN_REFUND_DAYS
from app.db import now_iso, parse_iso
from app.errors import api_error
from app.pricing import ltv_percent, max_loan, property_cost, round_half_up


def clean_reference(value: str | None) -> str:
    """A UTR / bank reference as banks print it: 12-22 letters or digits."""
    value = (value or "").strip()
    if not re.fullmatch(r"[A-Za-z0-9]{12,22}", value):
        api_error(400, "Enter a valid UTR / reference number (12–22 letters or digits)")
    return value.upper()


def document_no(kind: str, number: int, at: str) -> str:
    """document_no("RC", 101, "2026-12-30T...") -> "AAS/RC/2026/0101" """
    return f"AAS/{kind}/{at[:4]}/{number:04d}"


def record_payment(conn: sqlite3.Connection, booking_id: int, kind: str, payer: str, amount: int,
                   reference_no: str, demand_id: int | None = None, paid_at: str | None = None) -> dict:
    """Call it inside a transaction: the receipt number is built from the next id."""
    paid_at = paid_at or now_iso()
    payment_id = conn.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM payments").fetchone()[0]
    conn.execute(
        "INSERT INTO payments (id, booking_id, demand_id, kind, payer, amount, reference_no, "
        "receipt_no, paid_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (payment_id, booking_id, demand_id, kind, payer, amount, reference_no,
         document_no("RC", payment_id, paid_at), paid_at),
    )
    return dict(conn.execute("SELECT * FROM payments WHERE id = ?", (payment_id,)).fetchone())


def load_payments(conn: sqlite3.Connection, booking_id: int) -> list[dict]:
    rows = conn.execute("SELECT * FROM payments WHERE booking_id = ? ORDER BY id", (booking_id,))
    return [dict(r) for r in rows]


def cancel_until(booking) -> str | None:
    """Until when the buyer can cancel with a full refund. None = not possible (any more).

    booking = a row of bookings.BOOKING_SQL. Once the agreement money is paid, a token refund
    would lose that money, so it already counts as "agreement".
    """
    if (booking["status"] != "confirmed" or booking["agreement_paid"]
            or booking["stage"] not in ("token_paid", "allotted")):
        return None
    until = parse_iso(booking["booked_at"]) + timedelta(days=TOKEN_REFUND_DAYS)
    until = until.strftime("%Y-%m-%dT%H:%M:%SZ")
    return until if until >= now_iso() else None


def split_shares(conn: sqlite3.Connection, booking, unit, amount: int) -> tuple[int, int]:
    """(buyer_share, bank_share) of a stage. Banks pay only after the buyer's own share is used up."""
    if booking["payment_plan"] == "self":
        return amount, 0
    own_contribution = property_cost(unit) - booking["loan_amount"]
    # Token and agreement money, plus every buyer share already asked for (paid or still open).
    committed = conn.execute(
        "SELECT (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE booking_id = :id "
        "AND kind IN ('token', 'agreement')) + "
        "(SELECT COALESCE(SUM(buyer_share), 0) FROM payment_demands WHERE booking_id = :id)",
        {"id": booking["id"]},
    ).fetchone()[0]
    buyer_share = min(amount, max(0, own_contribution - committed))
    return buyer_share, amount - buyer_share


def loan_summary(booking, unit, payments: list[dict]) -> dict:
    """Who pays what. Government charges are never part of the property cost or the loan."""
    cost = property_cost(unit)
    limit = max_loan(cost)
    loan = 0 if booking["payment_plan"] == "self" else booking["loan_amount"]  # None = no plan yet

    def paid_by(payer: str) -> int:
        return sum(p["amount"] for p in payments if p["payer"] == payer and p["kind"] != "govt_charges")

    return {
        "property_cost": cost,
        "max_ltv_percent": ltv_percent(limit),
        "max_loan": limit,
        "loan_amount": loan,
        "own_contribution": None if loan is None else cost - loan,
        "buyer_paid": paid_by("buyer"),
        "bank_disbursed": paid_by("bank"),
        "pre_emi": round_half_up(paid_by("bank") * (booking["interest_rate"] or 0) / 100 / 12),
    }
