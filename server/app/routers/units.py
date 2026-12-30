import sqlite3
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.config import HOLD_MINUTES
from app.db import get_db, now_iso, transaction
from app.eligibility import ensure_can_book
from app.errors import api_error
from app.pricing import price_breakdown, total_price
from app.security import require_role

router = APIRouter()


class SearchFilters(BaseModel):
    """Every field is optional; null = no filter."""

    project_id: int | None = None  # default 1
    bhk: int | None = None
    min_price: int | None = None
    max_price: int | None = None
    floor_min: int | None = None
    floor_max: int | None = None
    facing: str | None = None
    senior_friendly: bool | None = None
    available_only: bool | None = None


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


def free_unit(conn: sqlite3.Connection, unit_id: int) -> None:
    conn.execute(
        "UPDATE units SET status = 'available', hold_until = NULL, held_by = NULL WHERE id = ?",
        (unit_id,),
    )


def load_units(conn: sqlite3.Connection, project_id: int) -> list[sqlite3.Row]:
    release_expired_holds(conn)
    return conn.execute(
        "SELECT * FROM units WHERE project_id = ? ORDER BY tower, floor, position", (project_id,)
    ).fetchall()


def search_unit_ids(conn: sqlite3.Connection, f: SearchFilters) -> list[int]:
    """THE search. Used by POST /search and by the AI (Phase 4)."""
    if f.bhk is not None and f.bhk not in (1, 2, 3):
        api_error(400, "bhk must be 1, 2 or 3")
    if f.facing is not None and f.facing not in ("north", "south", "east", "west"):
        api_error(400, "facing must be north, south, east or west")
    if f.min_price is not None and f.max_price is not None and f.max_price <= f.min_price:
        api_error(400, "max_price must be more than min_price")

    def matches(u) -> bool:
        price = total_price(u)  # the honest price, so this can't be done in SQL
        return (
            (f.bhk is None or u["bhk"] == f.bhk)
            and (f.min_price is None or price >= f.min_price)
            and (f.max_price is None or price <= f.max_price)
            and (f.floor_min is None or u["floor"] >= f.floor_min)
            and (f.floor_max is None or u["floor"] <= f.floor_max)
            and (f.facing is None or u["facing"] == f.facing)
            and (not f.senior_friendly or bool(u["senior_friendly"]))
            and (not f.available_only or u["status"] == "available")
        )

    project_id = 1 if f.project_id is None else f.project_id
    return [u["id"] for u in load_units(conn, project_id) if matches(u)]


@router.get("")
def list_units(project_id: int = 1, conn: sqlite3.Connection = Depends(get_db)):
    return {"units": [unit_to_json(r) for r in load_units(conn, project_id)]}


@router.post("/search")
def search_units(filters: SearchFilters, conn: sqlite3.Connection = Depends(get_db)):
    ids = search_unit_ids(conn, filters)
    return {"unit_ids": ids, "count": len(ids)}


@router.get("/{unit_id}")
def get_unit(unit_id: int, conn: sqlite3.Connection = Depends(get_db)):
    release_expired_holds(conn)
    row = conn.execute("SELECT * FROM units WHERE id = ?", (unit_id,)).fetchone()
    if row is None:
        api_error(404, "Flat not found")
    return {"unit": unit_to_json(row), "price_breakdown": price_breakdown(row)}


@router.post("/{unit_id}/hold")
def hold_unit(
    unit_id: int,
    user: dict = Depends(require_role("buyer")),
    conn: sqlite3.Connection = Depends(get_db),
):
    with transaction(conn):
        release_expired_holds(conn)
        unit = conn.execute("SELECT * FROM units WHERE id = ?", (unit_id,)).fetchone()
        if unit is None:
            api_error(404, "Flat not found")
        if unit["status"] == "booked":
            api_error(409, "This flat is already booked")
        ensure_can_book(conn, user["id"], unit["project_id"])
        if unit["status"] == "on_hold":
            if unit["held_by"] != user["id"]:
                api_error(409, "This flat is on hold by another buyer. Try again in a few minutes")
            hold_until = unit["hold_until"]  # holding again never extends the time
        else:
            end = datetime.now(timezone.utc) + timedelta(minutes=HOLD_MINUTES)
            hold_until = end.strftime("%Y-%m-%dT%H:%M:%SZ")
            conn.execute(
                "UPDATE units SET status = 'on_hold', held_by = ?, hold_until = ? WHERE id = ?",
                (user["id"], hold_until, unit_id),
            )
    return {"unit_id": unit_id, "status": "on_hold", "hold_until": hold_until}


@router.delete("/{unit_id}/hold")
def release_hold(
    unit_id: int,
    user: dict = Depends(require_role("buyer")),
    conn: sqlite3.Connection = Depends(get_db),
):
    with transaction(conn):
        unit = conn.execute("SELECT * FROM units WHERE id = ?", (unit_id,)).fetchone()
        if unit is None:
            api_error(404, "Flat not found")
        if unit["status"] != "on_hold" or unit["held_by"] != user["id"]:
            api_error(403, "You do not hold this flat")
        free_unit(conn, unit_id)
    return {"unit_id": unit_id, "status": "available", "hold_until": None}
