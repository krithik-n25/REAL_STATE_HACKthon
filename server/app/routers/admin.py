import sqlite3

from fastapi import APIRouter, Depends

from app.db import get_db
from app.routers.units import release_expired_holds
from app.security import require_role

router = APIRouter()


@router.get("/summary")
def summary(
    project_id: int = 1,
    user: dict = Depends(require_role("admin")),
    conn: sqlite3.Connection = Depends(get_db),
):
    release_expired_holds(conn)

    def number(sql: str) -> int:
        return conn.execute(sql, (project_id,)).fetchone()[0]

    units = "SELECT COUNT(*) FROM units WHERE project_id = ?"
    demands = (
        "SELECT COALESCE(SUM(d.amount), 0) FROM payment_demands d "
        "JOIN bookings b ON b.id = d.booking_id JOIN units u ON u.id = b.unit_id "
        "WHERE u.project_id = ? AND d.status = "
    )
    tokens = number(
        "SELECT COALESCE(SUM(b.token_amount), 0) FROM bookings b "
        "JOIN units u ON u.id = b.unit_id WHERE u.project_id = ?"
    )
    return {
        "total_units": number(units),
        "available_units": number(units + " AND status = 'available'"),
        "on_hold_units": number(units + " AND status = 'on_hold'"),
        "booked_units": number(units + " AND status = 'booked'"),
        "total_collected": tokens + number(demands + "'paid'"),
        "total_pending": number(demands + "'due'"),  # overdue is stored as due
        "pending_proofs": number(
            "SELECT COUNT(*) FROM milestones WHERE project_id = ? AND status = 'pending'"
        ),
    }
