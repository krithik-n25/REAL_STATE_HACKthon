"""The 10 steps of buying a home, and the buyer's next one (CONTRACT 10.6)."""
import sqlite3


def before_booking(conn: sqlite3.Connection, buyer_id: int) -> tuple[int, str]:
    visits = conn.execute(
        "SELECT status, decision FROM site_visits WHERE buyer_id = ?", (buyer_id,)
    ).fetchall()
    if any(v["decision"] == "interested" for v in visits):
        return 5, "Book your flat with the refundable token"
    if any(v["status"] == "checked_in" and v["decision"] == "pending" for v in visits):
        return 4, "Tell us if you want to book a flat"
    if any(v["status"] == "scheduled" for v in visits):
        return 3, "Share the OTP with our team at your visit, or skip it for now"
    if visits:
        return 1, "Explore another flat and book a free site visit"
    return 1, "Explore our buildings and book a free site visit"


def stage_payments(demands: list[dict]) -> str:
    for d in demands:
        if d["buyer_share"] and not d["buyer_paid_at"]:
            return f"Pay your share for {d['milestone_name']}"
    for d in demands:
        if d["bank_share"] and not d["bank_paid_at"]:
            return f"Your bank pays its share for {d['milestone_name']}. Give them the demand letter"
    return "Nothing to pay now. The next demand letter comes after a stage is verified with a photo"


def journey(conn: sqlite3.Connection, buyer_id: int, booking, demands: list[dict]) -> dict:
    """booking = a row of bookings.BOOKING_SQL, or None."""
    if booking is None or booking["status"] == "cancelled":
        step, text = before_booking(conn, buyer_id)
    elif booking["stage"] == "token_paid":
        step, text = 6, "Wait for your allotment letter. Nothing to pay now"
    elif booking["stage"] == "allotted" and not booking["agreement_paid"]:
        step, text = 7, "Pay the agreement amount and the government charges"
    elif booking["stage"] == "allotted":
        step, text = 7, "Aashray will register your Agreement for Sale"
    elif booking["stage"] == "agreement_signed":
        step, text = 8, "Choose how you will pay: home loan or your own money"
    elif booking["stage"] == "plan_selected":
        step, text = 9, stage_payments(demands)
    else:
        step, text = 10, "Your home is ready. Welcome home!"
    return {"current_step": step, "next_step": text}
