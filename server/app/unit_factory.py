"""Shared building + flat generation: used by seed.py and POST /api/projects."""


def insert_project(conn, columns: dict) -> int:
    """columns = projects column -> value (names come from our code). Returns the new id."""
    names = ", ".join(columns)
    values = ", ".join(f":{name}" for name in columns)
    return conn.execute(f"INSERT INTO projects ({names}) VALUES ({values})", columns).lastrowid


def build_units(
    project_id: int,
    towers: list[str],
    floors: int,
    units_per_floor: int,
    unit_types: list[dict],
    floor_rise_per_floor: int,
    maintenance_deposit: int,
) -> list[dict]:
    """unit_types: one dict per position (position, bhk, carpet_area, super_area,
    base_price, parking_charge, facing, near_lift)."""
    types = {t["position"]: t for t in unit_types}
    units = []
    for tower in towers:
        for floor in range(floors):
            for position in range(1, units_per_floor + 1):
                t = types[position]
                units.append(
                    {
                        "project_id": project_id,
                        "tower": tower,
                        "floor": floor,
                        "position": position,
                        "unit_no": f"{tower}-{floor or 'G'}0{position}",
                        "bhk": t["bhk"],
                        "carpet_area": t["carpet_area"],
                        "super_area": t["super_area"],
                        "base_price": t["base_price"],
                        "floor_rise_charge": floor * floor_rise_per_floor,
                        "parking_charge": t["parking_charge"],
                        "maintenance_deposit": maintenance_deposit,
                        "facing": t["facing"],
                        "near_lift": int(t["near_lift"]),
                        "has_ramp": int(floor == 0),
                        "senior_friendly": int(floor <= 2 and bool(t["near_lift"])),
                        "status": "available",
                    }
                )
    return units


def insert_units(conn, units: list[dict]) -> None:
    conn.executemany(
        "INSERT INTO units (project_id, tower, floor, position, unit_no, bhk, carpet_area, "
        "super_area, base_price, floor_rise_charge, parking_charge, maintenance_deposit, "
        "facing, near_lift, has_ramp, senior_friendly, status) "
        "VALUES (:project_id, :tower, :floor, :position, :unit_no, :bhk, :carpet_area, "
        ":super_area, :base_price, :floor_rise_charge, :parking_charge, :maintenance_deposit, "
        ":facing, :near_lift, :has_ramp, :senior_friendly, :status)",
        units,
    )
