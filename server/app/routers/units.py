import sqlite3

from fastapi import APIRouter, Depends

from app.db import get_db, now_iso
from app.errors import api_error
from app.pricing import price_breakdown, total_price

router = APIRouter()


def unit_to_json(row) -> dict:
    return {
        "id": row["id"],
        "project_id": row["project_id"],
        "tower": row["tower"],
        "floor": row["floor"],
        "position": row["position"],
        "unit_no": row["unit_no"],
        "bhk": row["bhk"],
        "carpet_area": row["carpet_area"],
        "super_area": row["super_area"],
        "facing": row["facing"],
        "near_lift": bool(row["near_lift"]),
        "has_ramp": bool(row["has_ramp"]),
        "senior_friendly": bool(row["senior_friendly"]),
        "status": row["status"],
        "hold_until": row["hold_until"],
        "total_price": total_price(row),
    }


def release_expired_holds(conn: sqlite3.Connection) -> None:
    # ISO Z strings sort in time order, so a text compare is correct.
    conn.execute(
        "UPDATE units SET status = 'available', hold_until = NULL, held_by = NULL "
        "WHERE status = 'on_hold' AND hold_until < ?",
        (now_iso(),),
    )


@router.get("")
def list_units(conn: sqlite3.Connection = Depends(get_db)):
    release_expired_holds(conn)
    rows = conn.execute("SELECT * FROM units ORDER BY tower, floor, position").fetchall()
    return {"units": [unit_to_json(r) for r in rows]}


# Phase 2: POST /search


@router.get("/{unit_id}")
def get_unit(unit_id: int, conn: sqlite3.Connection = Depends(get_db)):
    release_expired_holds(conn)
    row = conn.execute("SELECT * FROM units WHERE id = ?", (unit_id,)).fetchone()
    if row is None:
        api_error(404, "Flat not found")
    return {"unit": unit_to_json(row), "price_breakdown": price_breakdown(row)}


# Phase 3: POST /{unit_id}/hold and DELETE /{unit_id}/hold
