import json
import re
import sqlite3

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.config import TOKEN_MAX_PERCENT
from app.db import get_db, now_iso, transaction
from app.eligibility import booking_eligibility
from app.errors import api_error
from app.pricing import total_price
from app.routers.payment_demands import load_demands
from app.routers.units import free_unit, unit_to_json
from app.security import require_role
from app.serializers import booking_to_json

router = APIRouter()

VISIT_NEEDS = ("wheelchair", "pickup", "gujarati_speaker", "senior_assistance")

BOOKING_SQL = (
    "SELECT b.*, u.unit_no, u.project_id FROM bookings b JOIN units u ON u.id = b.unit_id "
)


# Every field is optional so a missing one gives OUR error text.
class BookingCreate(BaseModel):
    unit_id: int | None = None
    buyer_name: str | None = None
    phone: str | None = None
    co_owner_name: str | None = None
    token_amount: int | None = None
    visit_needs: list[str] | None = None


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
    if body.token_amount is None or body.token_amount <= 0:
        api_error(400, "token_amount must be more than 0")
    visit_needs = body.visit_needs or []
    if any(need not in VISIT_NEEDS for need in visit_needs):
        api_error(400, "visit_needs has an unknown value")

    # BEGIN IMMEDIATE locks out other writers, so two bookings can never interleave.
    with transaction(conn):
        unit = conn.execute("SELECT * FROM units WHERE id = ?", (body.unit_id,)).fetchone()
        if unit is None:
            api_error(404, "Flat not found")
        if unit["status"] == "booked":
            api_error(409, "This flat is already booked")
        if unit["status"] != "on_hold" or unit["held_by"] != user["id"]:
            api_error(403, "Hold this flat first")

        booking = None
        if unit["hold_until"] < now_iso():
            free_unit(conn, unit["id"])  # must be saved, so the error comes after the commit
        else:
            if body.token_amount > total_price(unit) * TOKEN_MAX_PERCENT // 100:
                api_error(400, "Token amount cannot be more than 10% of the flat price (RERA rule)")
            try:
                booking_id = conn.execute(
                    "INSERT INTO bookings (unit_id, buyer_id, buyer_name, phone, co_owner_name, "
                    "token_amount, visit_needs, booked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                    (
                        unit["id"], user["id"], buyer_name, body.phone,
                        (body.co_owner_name or "").strip() or None,
                        body.token_amount, json.dumps(visit_needs), now_iso(),
                    ),
                ).lastrowid
            except sqlite3.IntegrityError:  # UNIQUE(unit_id): the final safety net
                api_error(409, "This flat is already booked")
            conn.execute(
                "UPDATE units SET status = 'booked', hold_until = NULL, held_by = NULL WHERE id = ?",
                (unit["id"],),
            )
            booking = conn.execute(BOOKING_SQL + "WHERE b.id = ?", (booking_id,)).fetchone()

    if booking is None:
        api_error(400, "Your hold has expired. Please hold the flat again")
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
        BOOKING_SQL + "WHERE b.buyer_id = ? ORDER BY b.booked_at DESC, b.id DESC LIMIT 1",
        (user["id"],),
    ).fetchone()
    if booking is None:
        return {"booking": None, "unit": None, "demands": [], "summary": None}
    unit = conn.execute("SELECT * FROM units WHERE id = ?", (booking["unit_id"],)).fetchone()
    demands = load_demands(conn, booking["id"])
    paid = sum(d["amount"] for d in demands if d["status"] == "paid")
    return {
        "booking": booking_to_json(booking),
        "unit": unit_to_json(unit),
        "demands": demands,
        "summary": {
            "total_price": total_price(unit),
            "paid_amount": booking["token_amount"] + paid,
            "pending_amount": sum(d["amount"] for d in demands) - paid,  # due + overdue
        },
    }


@router.get("")
def list_bookings(
    user: dict = Depends(require_role("admin")), conn: sqlite3.Connection = Depends(get_db)
):
    rows = conn.execute(BOOKING_SQL + "ORDER BY b.booked_at DESC, b.id DESC").fetchall()
    return {"bookings": [{**booking_to_json(r), "project_id": r["project_id"]} for r in rows]}
