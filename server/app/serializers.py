"""Database rows -> the contract's JSON shapes (Phase 3)."""
import json

from app.db import now_iso
from app.payments import cancel_until

# Phase 5-B columns, shown as they are stored
FLOW_FIELDS = (
    "booking_no", "stage", "allotment_no", "allotted_at", "agreement_registration_no",
    "agreement_signed_at", "payment_plan", "bank_name", "loan_amount", "interest_rate",
    "tenure_years", "sanction_reference", "possession_letter_no", "possession_at", "cancelled_at",
)


def booking_to_json(row) -> dict:
    """row = a row of bookings.BOOKING_SQL."""
    return {
        "id": row["id"],
        "unit_id": row["unit_id"],
        "unit_no": row["unit_no"],
        "buyer_id": row["buyer_id"],
        "buyer_name": row["buyer_name"],
        "phone": row["phone"],
        "co_owner_name": row["co_owner_name"],
        "token_amount": row["token_amount"],
        "visit_needs": json.loads(row["visit_needs"]),
        "status": row["status"],
        "booked_at": row["booked_at"],
        **{name: row[name] for name in FLOW_FIELDS},
        "agreement_paid": bool(row["agreement_paid"]),
        "cancel_until": cancel_until(row),
    }


def milestone_to_json(row) -> dict:
    """row = a row of milestones.MILESTONE_SQL."""
    return {
        "id": row["id"],
        "project_id": row["project_id"],
        "seq": row["seq"],
        "name": row["name"],
        "percent_due": row["percent_due"],
        "status": row["status"],
        "proof_url": row["proof_url"],
        "completed_at": row["completed_at"],
        "verified_by": row["verified_by"],
    }


def demand_to_json(row) -> dict:
    """row = a row of payment_demands.DEMAND_SQL."""
    # "overdue" is never stored: it is worked out on every read.
    overdue = row["status"] == "due" and row["due_date"] < now_iso()
    return {
        "id": row["id"],
        "booking_id": row["booking_id"],
        "milestone_id": row["milestone_id"],
        "milestone_name": row["milestone_name"],
        "letter_no": row["letter_no"],
        "amount": row["amount"],
        "buyer_share": row["buyer_share"],
        "bank_share": row["bank_share"],
        "due_date": row["due_date"],
        "status": "overdue" if overdue else row["status"],
        "proof_url": row["proof_url"],
        "verified_by": row["verified_by"],
        "verified_at": row["verified_at"],
        "created_at": row["created_at"],
        "buyer_paid_at": row["buyer_paid_at"],
        "bank_paid_at": row["bank_paid_at"],
        "paid_at": row["paid_at"],
    }
