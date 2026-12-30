import json
import re
import sqlite3

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.config import BOOKING_TOKEN
from app.db import get_db, now_iso, transaction
from app.eligibility import booking_eligibility, ensure_can_book
from app.errors import api_error
from app.journey import journey
from app.payments import (
    cancel_until,
    clean_reference,
    document_no,
    load_payments,
    loan_summary,
    record_payment,
)
from app.pricing import (
    agreement_amount,
    agreement_dues,
    government_charges,
    ltv_percent,
    property_cost,
    total_price,
)
from app.routers.payment_demands import load_demands
from app.routers.projects import load_project
from app.routers.units import free_unit, unit_to_json
from app.security import require_role
from app.serializers import booking_to_json

router = APIRouter()

VISIT_NEEDS = ("wheelchair", "pickup", "gujarati_speaker", "senior_assistance")

BOOKING_SQL = (
    "SELECT b.*, u.unit_no, u.project_id, EXISTS (SELECT 1 FROM payments p "
    "WHERE p.booking_id = b.id AND p.kind = 'agreement') AS agreement_paid "
    "FROM bookings b JOIN units u ON u.id = b.unit_id "
)


# Every field is optional so a missing one gives OUR error text.
class BookingCreate(BaseModel):
    unit_id: int | None = None
    buyer_name: str | None = None
    phone: str | None = None
    co_owner_name: str | None = None
    visit_needs: list[str] | None = None
    token_reference: str | None = None  # UTR of the fixed token; the amount is never sent


class AgreementPayment(BaseModel):
    reference_no: str | None = None


class Agreement(BaseModel):
    registration_no: str | None = None


class PaymentPlan(BaseModel):
    plan: str | None = None
    bank_name: str | None = None
    loan_amount: int | None = None
    interest_rate: float | None = None
    tenure_years: int | None = None
    sanction_reference: str | None = None


def get_booking(conn: sqlite3.Connection, booking_id: int, buyer_id: int | None = None):
    """The booking or a 404. With buyer_id it must be that buyer's own booking."""
    booking = conn.execute(BOOKING_SQL + "WHERE b.id = ?", (booking_id,)).fetchone()
    if booking is None:
        api_error(404, "Booking not found")
    if buyer_id is not None and booking["buyer_id"] != buyer_id:
        api_error(403, "This is not your booking")
    return booking


def get_active_booking(conn: sqlite3.Connection, booking_id: int, buyer_id: int | None = None):
    booking = get_booking(conn, booking_id, buyer_id)
    if booking["status"] == "cancelled":
        api_error(409, "This booking is cancelled")
    return booking


@router.post("", status_code=201)
def create_booking(
    body: BookingCreate,
    user: dict = Depends(require_role("buyer")),
    conn: sqlite3.Connection = Depends(get_db),
):
    buyer_name = (body.buyer_name or "").strip()
    if not buyer_name:
        api_error(400, "buyer_name is required")
    if not re.fullmatch(r"[0-9]{10}", body.phone or ""):
        api_error(400, "phone must be 10 digits")
    visit_needs = body.visit_needs or []
    if any(need not in VISIT_NEEDS for need in visit_needs):
        api_error(400, "visit_needs has an unknown value")
    reference_no = clean_reference(body.token_reference)

    # BEGIN IMMEDIATE locks out other writers, so two bookings can never interleave.
    with transaction(conn):
        unit = conn.execute("SELECT * FROM units WHERE id = ?", (body.unit_id,)).fetchone()
        if unit is None:
            api_error(404, "Flat not found")
        if unit["status"] == "booked":
            api_error(409, "This flat is already booked")
        ensure_can_book(conn, user["id"], unit["project_id"])
        if unit["status"] != "on_hold" or unit["held_by"] != user["id"]:
            api_error(403, "Hold this flat first")

        booking = None
        if unit["hold_until"] < now_iso():
            free_unit(conn, unit["id"])  # must be saved, so the error comes after the commit
        else:
            booked_at = now_iso()
            try:
                booking_id = conn.execute(
                    "INSERT INTO bookings (unit_id, buyer_id, buyer_name, phone, co_owner_name, "
                    "token_amount, visit_needs, booked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                    (
                        unit["id"], user["id"], buyer_name, body.phone,
                        (body.co_owner_name or "").strip() or None,
                        BOOKING_TOKEN, json.dumps(visit_needs), booked_at,
                    ),
                ).lastrowid
            except sqlite3.IntegrityError:  # one_confirmed_booking_per_unit: the final safety net
                api_error(409, "This flat is already booked")
            conn.execute(
                "UPDATE units SET status = 'booked', hold_until = NULL, held_by = NULL WHERE id = ?",
                (unit["id"],),
            )
            conn.execute(
                "UPDATE bookings SET booking_no = ? WHERE id = ?",
                (document_no("BK", booking_id, booked_at), booking_id),
            )
            payment = record_payment(
                conn, booking_id, "token", "buyer", BOOKING_TOKEN, reference_no, paid_at=booked_at)
            booking = conn.execute(BOOKING_SQL + "WHERE b.id = ?", (booking_id,)).fetchone()

    if booking is None:
        api_error(400, "Your hold has expired. Please hold the flat again")
    return {**booking_to_json(booking), "payment": payment}


@router.post("/{booking_id}/cancel")
def cancel_booking(
    booking_id: int,
    user: dict = Depends(require_role("buyer")),
    conn: sqlite3.Connection = Depends(get_db),
):
    """Full token refund within 15 days and before the agreement."""
    with transaction(conn):
        booking = get_booking(conn, booking_id, user["id"])
        if booking["status"] == "cancelled":
            api_error(409, "This booking is already cancelled")
        if cancel_until(booking) is None:
            api_error(409, "Cancellation with full refund is only possible within 15 days "
                           "and before the agreement")
        now = now_iso()
        conn.execute(
            "UPDATE bookings SET status = 'cancelled', cancelled_at = ? WHERE id = ?",
            (now, booking_id),
        )
        free_unit(conn, booking["unit_id"])
        # The buyer sends no UTR for money they get back, so we make the reference ourselves.
        refund = record_payment(conn, booking_id, "refund", "buyer", -booking["token_amount"],
                                f"REFUND{now[:10].replace('-', '')}{booking_id:06d}", paid_at=now)
        booking = get_booking(conn, booking_id)
    return {**booking_to_json(booking), "payment": refund}


@router.post("/{booking_id}/allotment")
def issue_allotment(
    booking_id: int,
    user: dict = Depends(require_role("admin")),
    conn: sqlite3.Connection = Depends(get_db),
):
    # A booking cannot exist without its paid token, so only the stage has to be checked.
    with transaction(conn):
        booking = get_active_booking(conn, booking_id)
        if booking["stage"] != "token_paid":
            api_error(409, "The allotment letter is already issued")
        now = now_iso()
        conn.execute(
            "UPDATE bookings SET stage = 'allotted', allotment_no = ?, allotted_at = ? WHERE id = ?",
            (document_no("AL", booking_id, now), now, booking_id),
        )
        booking = get_booking(conn, booking_id)
    return booking_to_json(booking)


@router.post("/{booking_id}/agreement-payment", status_code=201)
def pay_agreement(
    booking_id: int,
    body: AgreementPayment,
    user: dict = Depends(require_role("buyer")),
    conn: sqlite3.Connection = Depends(get_db),
):
    """Two payments in one step: the rest of the 10% to Aashray, stamp duty + registration to the government."""
    with transaction(conn):
        booking = get_active_booking(conn, booking_id, user["id"])
        if booking["stage"] == "token_paid":
            api_error(409, "Wait for your allotment letter")
        if booking["agreement_paid"]:
            api_error(409, "Agreement amount already paid")
        reference_no = clean_reference(body.reference_no)
        unit = conn.execute("SELECT * FROM units WHERE id = ?", (booking["unit_id"],)).fetchone()
        now = now_iso()
        payments = [
            record_payment(conn, booking_id, kind, "buyer", amount, reference_no, paid_at=now)
            for kind, amount in (
                ("agreement", agreement_amount(unit)),
                ("govt_charges", government_charges(unit)),
            )
        ]
    return {"payments": payments}


@router.post("/{booking_id}/agreement")
def register_agreement(
    booking_id: int,
    body: Agreement,
    user: dict = Depends(require_role("admin")),
    conn: sqlite3.Connection = Depends(get_db),
):
    with transaction(conn):
        booking = get_active_booking(conn, booking_id)
        if booking["agreement_signed_at"]:
            api_error(409, "The agreement is already registered")
        if not booking["agreement_paid"]:
            api_error(409, "Buyer has not paid the agreement amount yet")
        registration_no = (body.registration_no or "").strip()
        if not registration_no:
            api_error(400, "registration_no is required")
        conn.execute(
            "UPDATE bookings SET stage = 'agreement_signed', agreement_registration_no = ?, "
            "agreement_signed_at = ? WHERE id = ?",
            (registration_no, now_iso(), booking_id),
        )
        booking = get_booking(conn, booking_id)
    return booking_to_json(booking)


def clean_loan(body: PaymentPlan, unit) -> dict:
    bank_name = (body.bank_name or "").strip()
    if not bank_name:
        api_error(400, "bank_name is required")
    loan = body.loan_amount or 0
    if loan <= 0:
        api_error(400, "loan_amount must be more than 0")
    percent = ltv_percent(loan)
    if loan * 100 > property_cost(unit) * percent:
        api_error(400, f"Loan cannot be more than {percent}% of the property cost (RBI limit)")
    if not 5 <= (body.interest_rate or 0) <= 15:
        api_error(400, "interest_rate must be between 5 and 15")
    if not 5 <= (body.tenure_years or 0) <= 30:
        api_error(400, "tenure_years must be between 5 and 30")
    sanction_reference = (body.sanction_reference or "").strip()
    if not sanction_reference:
        api_error(400, "sanction_reference is required for a home loan")
    return {
        "bank_name": bank_name, "loan_amount": loan, "interest_rate": body.interest_rate,
        "tenure_years": body.tenure_years, "sanction_reference": sanction_reference,
    }


@router.post("/{booking_id}/payment-plan")
def choose_payment_plan(
    booking_id: int,
    body: PaymentPlan,
    user: dict = Depends(require_role("buyer")),
    conn: sqlite3.Connection = Depends(get_db),
):
    with transaction(conn):
        booking = get_active_booking(conn, booking_id, user["id"])
        if booking["payment_plan"]:
            api_error(409, "Your payment plan is already set")
        if booking["stage"] != "agreement_signed":
            api_error(409, "Complete the agreement first")
        if body.plan not in ("home_loan", "self"):
            api_error(400, "plan must be home_loan or self")
        loan = dict.fromkeys(
            ("bank_name", "loan_amount", "interest_rate", "tenure_years", "sanction_reference"))
        if body.plan == "home_loan":
            unit = conn.execute("SELECT * FROM units WHERE id = ?", (booking["unit_id"],)).fetchone()
            loan = clean_loan(body, unit)
        conn.execute(
            "UPDATE bookings SET stage = 'plan_selected', payment_plan = :plan, bank_name = :bank_name, "
            "loan_amount = :loan_amount, interest_rate = :interest_rate, tenure_years = :tenure_years, "
            "sanction_reference = :sanction_reference WHERE id = :id",
            {**loan, "plan": body.plan, "id": booking_id},
        )
        booking = get_booking(conn, booking_id)
    return booking_to_json(booking)


@router.post("/{booking_id}/possession")
def give_possession(
    booking_id: int,
    user: dict = Depends(require_role("admin")),
    conn: sqlite3.Connection = Depends(get_db),
):
    """The last step. Stage 1 is paid with the agreement; every other stage needs a paid demand letter."""
    with transaction(conn):
        booking = get_active_booking(conn, booking_id)
        if booking["stage"] == "possession":
            api_error(409, "The possession letter is already issued")
        open_stages = conn.execute(
            "SELECT COUNT(*) FROM milestones m "
            "LEFT JOIN payment_demands d ON d.milestone_id = m.id AND d.booking_id = ? "
            "WHERE m.project_id = ? AND (m.status != 'done' OR m.proof_url IS NULL "
            "OR (m.seq > 1 AND COALESCE(d.status, '') != 'paid'))",
            (booking_id, booking["project_id"]),
        ).fetchone()[0]
        if booking["stage"] != "plan_selected" or open_stages:
            api_error(409, "All stages must be verified and paid before possession")
        now = now_iso()
        conn.execute(
            "UPDATE bookings SET stage = 'possession', possession_letter_no = ?, possession_at = ? WHERE id = ?",
            (document_no("PL", booking_id, now), now, booking_id),
        )
        booking = get_booking(conn, booking_id)
    return booking_to_json(booking)


@router.get("/eligibility")
def eligibility(
    unit_id: int | None = None,
    user: dict = Depends(require_role("buyer")),
    conn: sqlite3.Connection = Depends(get_db),
):
    unit = conn.execute("SELECT project_id FROM units WHERE id = ?", (unit_id,)).fetchone()
    if unit is None:
        api_error(404, "Flat not found")
    return booking_eligibility(conn, user["id"], unit["project_id"])


@router.get("/mine")
def my_booking(
    user: dict = Depends(require_role("buyer")), conn: sqlite3.Connection = Depends(get_db)
):
    booking = conn.execute(
        BOOKING_SQL + "WHERE b.buyer_id = ? "
        "ORDER BY b.status = 'confirmed' DESC, b.booked_at DESC, b.id DESC LIMIT 1",
        (user["id"],),
    ).fetchone()
    if booking is None:
        return {"booking": None, "unit": None, "project": None, "demands": [], "payments": [],
                "agreement_dues": None, "loan_summary": None, "summary": None,
                **journey(conn, user["id"], None, [])}
    unit = conn.execute("SELECT * FROM units WHERE id = ?", (booking["unit_id"],)).fetchone()
    demands = load_demands(conn, booking["id"])
    payments = load_payments(conn, booking["id"])
    stages_paid = sum(p["amount"] for p in payments if p["kind"] == "stage")
    return {
        "booking": booking_to_json(booking),
        "unit": unit_to_json(unit),
        "project": load_project(conn, unit["project_id"]),
        "demands": demands,
        "payments": payments,
        "agreement_dues": agreement_dues(unit),
        "loan_summary": loan_summary(booking, unit, payments),
        "summary": {
            "total_price": total_price(unit),
            "paid_amount": sum(p["amount"] for p in payments),
            "pending_amount": sum(d["amount"] for d in demands) - stages_paid,
        },
        **journey(conn, user["id"], booking, demands),
    }


@router.get("")
def list_bookings(
    user: dict = Depends(require_role("admin")), conn: sqlite3.Connection = Depends(get_db)
):
    rows = conn.execute(BOOKING_SQL + "ORDER BY b.booked_at DESC, b.id DESC").fetchall()
    return {"bookings": [{**booking_to_json(r), "project_id": r["project_id"]} for r in rows]}
