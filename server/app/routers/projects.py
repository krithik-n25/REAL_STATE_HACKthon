import re
import sqlite3
from datetime import timezone
from typing import Annotated

from fastapi import APIRouter, Depends, File, UploadFile
from pydantic import BaseModel, Field

from app.db import get_db, parse_iso
from app.errors import api_error
from app.photos import read_photo, save_photo
from app.pricing import total_price
from app.routers.units import release_expired_holds
from app.security import require_role
from app.standard_milestones import insert_standard_milestones
from app.unit_factory import build_units, insert_project, insert_units

router = APIRouter()

# Upper limit keeps numbers inside what SQLite can store.
Number = Annotated[int, Field(le=1_000_000_000_000)]

STYLES = ("courtyard", "modern_glass", "brick_classic", "slim_tower")
COLOURS = ("primary_color", "secondary_color", "roof_color")
LAT_RANGE, LNG_RANGE = (6, 37), (68, 98)  # India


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


class ProjectLook(BaseModel):
    """What an admin can change later: PATCH /api/projects/{id}"""

    style: str | None = None
    primary_color: str | None = None
    secondary_color: str | None = None
    roof_color: str | None = None
    built_floors: int | None = None


class ProjectCreate(ProjectLook):
    name: str | None = None
    location: str | None = None
    city: str | None = None
    state: str | None = None
    locality: str | None = None
    lat: float | None = None
    lng: float | None = None
    possession_date: str | None = None
    towers: list[str] | None = None
    floors_per_tower: int | None = None
    units_per_floor: int | None = None
    floor_rise_per_floor: Number | None = None
    maintenance_deposit: Number | None = None
    unit_types: list[UnitType] | None = None


def projects_to_json(conn: sqlite3.Connection, rows) -> list[dict]:
    """Project rows -> JSON, each with live stats counted from its flats."""
    release_expired_holds(conn)
    result = []
    for row in rows:
        units = conn.execute("SELECT * FROM units WHERE project_id = ?", (row["id"],)).fetchall()
        free = [u for u in units if u["status"] == "available"]
        stats = {
            "total_units": len(units),
            # A free flat on an unbuilt floor is "under construction", not "available" (CONTRACT 8.8).
            "available_units": sum(u["floor"] < row["built_floors"] for u in free),
            "starting_price": min((total_price(u) for u in free), default=None),
        }
        result.append({**dict(row), "towers": row["towers"].split(","), "stats": stats})
    return result


def load_project(conn: sqlite3.Connection, project_id: int) -> dict:
    rows = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchall()
    if not rows:
        api_error(404, "Project not found")
    return projects_to_json(conn, rows)[0]


def clean_look(body: ProjectLook, floors: int) -> dict:
    """The look fields that were sent, checked. Used by create and by PATCH."""
    look = body.model_dump(include=set(ProjectLook.model_fields), exclude_none=True)
    if look.get("style", STYLES[0]) not in STYLES:
        api_error(400, "style must be courtyard, modern_glass, brick_classic or slim_tower")
    for key in COLOURS:
        if key in look:
            if not re.fullmatch(r"#[0-9A-Fa-f]{6}", look[key]):
                api_error(400, "Colours must be hex like #A1B2C3")
            look[key] = look[key].upper()
    if not 0 <= look.get("built_floors", 0) <= floors:
        api_error(400, "built_floors must be 0 to floors_per_tower")
    return look


def clean_location(body: ProjectCreate) -> dict:
    city = (body.city or "").strip()
    if not city:
        api_error(400, "city is required")
    lat, lng = body.lat, body.lng
    if (
        lat is None or lng is None
        or not LAT_RANGE[0] <= lat <= LAT_RANGE[1]
        or not LNG_RANGE[0] <= lng <= LNG_RANGE[1]
    ):
        api_error(400, "Pick the building location on the map")
    return {
        "city": city,
        "state": (body.state or "").strip(),
        "locality": (body.locality or "").strip(),
        "lat": lat,
        "lng": lng,
    }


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
    place = clean_location(body)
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
    if per_floor is None or not 1 <= per_floor <= 8:
        api_error(400, "units_per_floor must be 1 to 8")

    types = body.unit_types or []
    positions = [t.position for t in types]
    if len(positions) != per_floor or set(positions) != set(range(1, per_floor + 1)):
        api_error(400, "unit_types must have one entry for each position from 1 to units_per_floor")
    unit_types = [check_unit_type(t) for t in types]

    look = clean_look(body, floors)
    floor_rise = 20_000 if body.floor_rise_per_floor is None else body.floor_rise_per_floor
    if floor_rise < 0:
        api_error(400, "floor_rise_per_floor cannot be negative")
    maintenance = 60_000 if body.maintenance_deposit is None else body.maintenance_deposit
    if maintenance < 0:
        api_error(400, "maintenance_deposit cannot be negative")

    return {
        "columns": {  # saved as they are; the database fills in what is missing
            "name": name,
            "location": location,
            "possession_date": possession_date,
            "towers": ",".join(towers),
            "floors_per_tower": floors,
            "units_per_floor": per_floor,
            **place,
            **look,
        },
        "towers": towers,
        "unit_types": unit_types,
        "floor_rise_per_floor": floor_rise,
        "maintenance_deposit": maintenance,
    }


@router.get("")
def list_projects(conn: sqlite3.Connection = Depends(get_db)):
    rows = conn.execute("SELECT * FROM projects ORDER BY id").fetchall()
    return {"projects": projects_to_json(conn, rows)}


@router.post("", status_code=201)
def create_project(
    body: ProjectCreate,
    user: dict = Depends(require_role("admin")),
    conn: sqlite3.Connection = Depends(get_db),
):
    p = validate_project(body)
    columns = p["columns"]
    # One transaction: the project, its flats and its milestones are saved, or nothing is.
    conn.execute("BEGIN IMMEDIATE")
    try:
        names = conn.execute("SELECT name FROM projects").fetchall()
        if columns["name"].lower() in {r["name"].lower() for r in names}:
            api_error(409, "A project with this name already exists")
        project_id = insert_project(conn, columns)
        units = build_units(
            project_id, p["towers"], columns["floors_per_tower"], columns["units_per_floor"],
            p["unit_types"], p["floor_rise_per_floor"], p["maintenance_deposit"],
        )
        insert_units(conn, units)
        insert_standard_milestones(conn, project_id)
        conn.execute("COMMIT")
    except BaseException:
        conn.execute("ROLLBACK")
        raise
    return {"project": load_project(conn, project_id), "units_created": len(units)}


@router.get("/{project_id}")
def get_project(project_id: int, conn: sqlite3.Connection = Depends(get_db)):
    return load_project(conn, project_id)


@router.patch("/{project_id}")
def update_project(
    project_id: int,
    body: ProjectLook,
    user: dict = Depends(require_role("admin")),
    conn: sqlite3.Connection = Depends(get_db),
):
    look = clean_look(body, load_project(conn, project_id)["floors_per_tower"])
    if look:
        # The column names come from ProjectLook, never from the request.
        changes = ", ".join(f"{key} = :{key}" for key in look)
        conn.execute(f"UPDATE projects SET {changes} WHERE id = :id", {**look, "id": project_id})
    return load_project(conn, project_id)


@router.post("/{project_id}/photo")
def upload_project_photo(
    project_id: int,
    photo: UploadFile | None = File(None),
    user: dict = Depends(require_role("admin")),
    conn: sqlite3.Connection = Depends(get_db),
):
    data, extension = read_photo(photo)
    load_project(conn, project_id)  # 404 before anything is written
    url = save_photo(f"p{project_id}", data, extension)
    conn.execute("UPDATE projects SET photo_url = ? WHERE id = ?", (url, project_id))
    return load_project(conn, project_id)
