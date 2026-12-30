"""Floor plans of a building: /api/projects/{project_id}/floor-plans"""
import json
import sqlite3

from fastapi import APIRouter, Depends, File, Form, UploadFile

from app.db import get_db, now_iso
from app.errors import api_error
from app.photos import read_photo, save_photo
from app.security import require_role

router = APIRouter()


def plan_to_json(row) -> dict:
    return {**dict(row), "rooms": json.loads(row["rooms"])}


def check_project(conn: sqlite3.Connection, project_id: int) -> None:
    if conn.execute("SELECT 1 FROM projects WHERE id = ?", (project_id,)).fetchone() is None:
        api_error(404, "Project not found")


def clean_rooms(text: str | None) -> list[dict]:
    try:
        rooms = json.loads(text or "")
    except ValueError:
        rooms = None
    if not isinstance(rooms, list) or len(rooms) < 2:
        api_error(400, "Add at least 2 rooms")

    def is_length(value) -> bool:  # bool is an int in Python, so check the exact type
        return type(value) in (int, float) and 1 <= value <= 60

    clean = []
    for room in rooms:
        room = room if isinstance(room, dict) else {}
        name = room.get("name")
        length, width = room.get("length_ft"), room.get("width_ft")
        if not (isinstance(name, str) and name.strip() and is_length(length) and is_length(width)):
            api_error(400, "Each room needs a name, length_ft and width_ft (1–60)")
        clean.append({"name": name.strip(), "length_ft": length, "width_ft": width})
    return clean


@router.get("/{project_id}/floor-plans")
def list_floor_plans(project_id: int, conn: sqlite3.Connection = Depends(get_db)):
    check_project(conn, project_id)
    rows = conn.execute(
        "SELECT * FROM floor_plans WHERE project_id = ? ORDER BY bhk", (project_id,)
    ).fetchall()
    return {"floor_plans": [plan_to_json(r) for r in rows]}


@router.post("/{project_id}/floor-plans", status_code=201)
def save_floor_plan(
    project_id: int,
    bhk: str | None = Form(None),
    rooms: str | None = Form(None),
    image: UploadFile | None = File(None),
    user: dict = Depends(require_role("admin")),
    conn: sqlite3.Connection = Depends(get_db),
):
    check_project(conn, project_id)
    if bhk not in ("1", "2", "3"):
        api_error(400, "bhk must be 1, 2 or 3")
    room_list = clean_rooms(rooms)
    url = None
    if image is not None:
        data, extension = read_photo(image)
        url = save_photo(f"plan{project_id}_{bhk}", data, extension)
    # One plan per BHK: saving again replaces it. Without a new image the old one stays.
    conn.execute(
        "INSERT INTO floor_plans (project_id, bhk, image_url, rooms, created_at) VALUES (?, ?, ?, ?, ?) "
        "ON CONFLICT (project_id, bhk) DO UPDATE SET rooms = excluded.rooms, "
        "created_at = excluded.created_at, image_url = COALESCE(excluded.image_url, image_url)",
        (project_id, int(bhk), url, json.dumps(room_list), now_iso()),
    )
    row = conn.execute(
        "SELECT * FROM floor_plans WHERE project_id = ? AND bhk = ?", (project_id, int(bhk))
    ).fetchone()
    return plan_to_json(row)
