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
    # Floor 0 is the first built floor, so 3 built floors = floors 0, 1 and 2.
    built = "(SELECT built_floors FROM projects p WHERE p.id = units.project_id)"
    demands = (
        "SELECT COALESCE(SUM(d.amount), 0) FROM payment_demands d "
        "JOIN bookings b ON b.id = d.booking_id JOIN units u ON u.id = b.unit_id "
        "WHERE u.project_id = ? AND d.status = "
    )
    # Tokens, agreement amounts and refunds (negative). Stamp duty goes to the government, not to us.
    received = number(
        "SELECT COALESCE(SUM(p.amount), 0) FROM payments p "
        "JOIN bookings b ON b.id = p.booking_id JOIN units u ON u.id = b.unit_id "
        "WHERE u.project_id = ? AND p.kind != 'govt_charges'"
    )
    return {
        "total_units": number(units),
        "available_units": number(
            units + f" AND status = 'available' AND floor < {built}"
        ),
        "under_construction_units": number(
            units + f" AND status = 'available' AND floor >= {built}"
        ),
        "on_hold_units": number(units + " AND status = 'on_hold'"),
        "booked_units": number(units + " AND status = 'booked'"),
        "total_collected": received + number(demands + "'paid'"),
        "total_pending": number(demands + "'due'"),  # overdue is stored as due
        "pending_proofs": number(
            "SELECT COUNT(*) FROM milestones WHERE project_id = ? AND status = 'pending'"
        ),
    }
