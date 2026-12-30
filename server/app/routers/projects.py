import sqlite3
from datetime import timezone
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.db import get_db, parse_iso
from app.errors import api_error
from app.security import require_role
from app.standard_milestones import insert_standard_milestones
from app.unit_factory import build_units, insert_units

router = APIRouter()

# Upper limit keeps numbers inside what SQLite can store.
Number = Annotated[int, Field(le=1_000_000_000_000)]


# Every field is optional so a missing one gives OUR error text.
class UnitType(BaseModel):
    position: int | None = None
    bhk: int | None = None
    carpet_area: Number | None = None
    super_area: Number | None = None
    base_price: Number | None = None
    parking_charge: Number | None = None
    facing: str | None = None
    near_lift: bool | None = None


class ProjectCreate(BaseModel):
    name: str | None = None
    location: str | None = None
    possession_date: str | None = None
    towers: list[str] | None = None
    floors_per_tower: int | None = None
    units_per_floor: int | None = None
    built_floors: int | None = None
    floor_rise_per_floor: Number | None = None
    maintenance_deposit: Number | None = None
    unit_types: list[UnitType] | None = None


def project_to_json(row) -> dict:
    return {**dict(row), "towers": row["towers"].split(",")}


def clean_date(value: str | None) -> str:
    if not value or not value.strip():
        api_error(400, "possession_date is required")
    try:
        return parse_iso(value.strip()).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except (ValueError, OverflowError):
        api_error(400, "possession_date must be a valid date")


def check_unit_type(t: UnitType) -> dict:
    if t.bhk not in (1, 2, 3):
        api_error(400, "bhk must be 1, 2 or 3")
    if t.facing not in ("north", "south", "east", "west"):
        api_error(400, "facing must be north, south, east or west")
    if not t.carpet_area or t.carpet_area < 0:
        api_error(400, "carpet_area must be more than 0")
    if not t.super_area or t.super_area < 0:
        api_error(400, "super_area must be more than 0")
    if t.carpet_area > t.super_area:
        api_error(400, "carpet_area cannot be more than super_area")
    if not t.base_price or t.base_price < 0:
        api_error(400, "base_price must be more than 0")
    parking = t.parking_charge or 0  # 0 = no parking, allowed
    if parking < 0:
        api_error(400, "parking_charge cannot be negative")
    return {**t.model_dump(), "parking_charge": parking, "near_lift": bool(t.near_lift)}


def validate_project(body: ProjectCreate) -> dict:
    name = (body.name or "").strip()
    if not name:
        api_error(400, "name is required")
    location = (body.location or "").strip()
    if not location:
        api_error(400, "location is required")
    possession_date = clean_date(body.possession_date)

    towers = [t.strip() for t in body.towers or []]
    if not 1 <= len(towers) <= 4 or not all(towers):
        api_error(400, "towers must have 1 to 4 names")
    # Towers are stored as "A,B", so a comma inside a name would break the list.
    if any(len(t) > 3 or "," in t for t in towers):
        api_error(400, "tower names can have up to 3 characters and no commas")
    if len({t.lower() for t in towers}) != len(towers):
        api_error(400, "tower names must be different")

    floors = body.floors_per_tower
    if floors is None or not 1 <= floors <= 20:
        api_error(400, "floors_per_tower must be 1 to 20")
    per_floor = body.units_per_floor
    if per_floor is None or not 1 <= per_floor <= 4:
        api_error(400, "units_per_floor must be 1 to 4")

    types = body.unit_types or []
    positions = [t.position for t in types]
    if len(positions) != per_floor or set(positions) != set(range(1, per_floor + 1)):
        api_error(400, "unit_types must have one entry for each position from 1 to units_per_floor")
    unit_types = [check_unit_type(t) for t in types]

    built_floors = 0 if body.built_floors is None else body.built_floors
    if not 0 <= built_floors <= floors:
        api_error(400, "built_floors must be 0 to floors_per_tower")
    floor_rise = 20_000 if body.floor_rise_per_floor is None else body.floor_rise_per_floor
    if floor_rise < 0:
        api_error(400, "floor_rise_per_floor cannot be negative")
    maintenance = 60_000 if body.maintenance_deposit is None else body.maintenance_deposit
    if maintenance < 0:
        api_error(400, "maintenance_deposit cannot be negative")

    return {
        "name": name,
        "location": location,
        "possession_date": possession_date,
        "towers": towers,
        "floors_per_tower": floors,
        "units_per_floor": per_floor,
        "built_floors": built_floors,
        "unit_types": unit_types,
        "floor_rise_per_floor": floor_rise,
        "maintenance_deposit": maintenance,
    }


@router.get("")
def list_projects(conn: sqlite3.Connection = Depends(get_db)):
    rows = conn.execute("SELECT * FROM projects ORDER BY id").fetchall()
    return {"projects": [project_to_json(r) for r in rows]}


@router.post("", status_code=201)
def create_project(
    body: ProjectCreate,
    user: dict = Depends(require_role("admin")),
    conn: sqlite3.Connection = Depends(get_db),
):
    p = validate_project(body)
    # One transaction: the project, its flats and its milestones are saved, or nothing is.
    conn.execute("BEGIN IMMEDIATE")
    try:
        names = conn.execute("SELECT name FROM projects").fetchall()
        if p["name"].lower() in {r["name"].lower() for r in names}:
            api_error(409, "A project with this name already exists")
        project_id = conn.execute(
            "INSERT INTO projects (name, location, possession_date, towers, floors_per_tower, "
            "units_per_floor, built_floors) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                p["name"], p["location"], p["possession_date"], ",".join(p["towers"]),
                p["floors_per_tower"], p["units_per_floor"], p["built_floors"],
            ),
        ).lastrowid
        units = build_units(
            project_id, p["towers"], p["floors_per_tower"], p["units_per_floor"],
            p["unit_types"], p["floor_rise_per_floor"], p["maintenance_deposit"],
        )
        insert_units(conn, units)
        insert_standard_milestones(conn, project_id)
        row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        conn.execute("COMMIT")
    except BaseException:
        conn.execute("ROLLBACK")
        raise
    return {"project": project_to_json(row), "units_created": len(units)}


@router.get("/{project_id}")
def get_project(project_id: int, conn: sqlite3.Connection = Depends(get_db)):
    row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
    if row is None:
        api_error(404, "Project not found")
    return project_to_json(row)
