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
    demanded = number(
        "SELECT COALESCE(SUM(d.amount), 0) FROM payment_demands d "
        "JOIN bookings b ON b.id = d.booking_id JOIN units u ON u.id = b.unit_id "
        "WHERE u.project_id = ?"
    )
    payments = (
        "SELECT COALESCE(SUM(p.amount), 0) FROM payments p "
        "JOIN bookings b ON b.id = p.booking_id JOIN units u ON u.id = b.unit_id "
        "WHERE u.project_id = ? AND p.kind "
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
        # Refunds are negative. Stamp duty goes to the government, not to us.
        "total_collected": number(payments + "!= 'govt_charges'"),
        "total_pending": demanded - number(payments + "= 'stage'"),
        "pending_proofs": number(
            "SELECT COUNT(*) FROM milestones WHERE project_id = ? AND status = 'pending'"
        ),
    }
