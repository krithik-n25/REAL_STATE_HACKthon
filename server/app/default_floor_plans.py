"""Default room lists per BHK (used by seed.py). Sizes are in feet: (name, length, width)."""
import json
import math

from app.db import now_iso

DEFAULT_ROOMS = {  # bhk -> (carpet area these rooms are drawn for, rooms)
    1: (520, [
        ("Living", 14, 12), ("Dining", 8, 7), ("Kitchen", 9, 8), ("Bedroom 1", 12, 11),
        ("Bath 1", 7, 5), ("Balcony", 8, 4),
    ]),
    2: (780, [
        ("Living", 16, 12), ("Dining", 10, 8), ("Kitchen", 10, 8), ("Bedroom 1", 12, 11),
        ("Bedroom 2", 11, 10), ("Bath 1", 7, 5), ("Bath 2", 7, 5), ("Utility", 6, 5), ("Balcony", 10, 4),
    ]),
    3: (1150, [
        ("Living", 18, 14), ("Dining", 12, 10), ("Kitchen", 11, 9), ("Bedroom 1", 14, 12),
        ("Bedroom 2", 12, 11), ("Bedroom 3", 12, 10), ("Bath 1", 8, 5), ("Bath 2", 7, 5),
        ("Bath 3", 7, 5), ("Utility", 7, 5), ("Balcony", 12, 5),
    ]),
}


def default_rooms(bhk: int, carpet_area: int | None = None) -> list[dict]:
    """The room list, scaled to this building's carpet area (to the nearest half foot)."""
    drawn_for, rooms = DEFAULT_ROOMS[bhk]
    scale = math.sqrt((carpet_area or drawn_for) / drawn_for)

    def feet(x: float) -> float:
        return round(x * scale * 2) / 2

    return [{"name": n, "length_ft": feet(length), "width_ft": feet(width)} for n, length, width in rooms]


def insert_default_floor_plans(conn, project_id: int, unit_types: list[dict]) -> None:
    carpet = {t["bhk"]: t["carpet_area"] for t in unit_types}
    conn.executemany(
        "INSERT INTO floor_plans (project_id, bhk, rooms, created_at) VALUES (?, ?, ?, ?)",
        [(project_id, bhk, json.dumps(default_rooms(bhk, carpet.get(bhk))), now_iso()) for bhk in DEFAULT_ROOMS],
    )
