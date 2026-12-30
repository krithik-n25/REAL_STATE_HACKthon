"""Resets the whole database to the demo data: uv run python -m app.seed"""
import shutil
from html import escape
from pathlib import Path

from app.config import DB_PATH, SEED_PHOTO_DIR, UPLOAD_DIR
from app.db import get_conn, now_iso
from app.pricing import round_half_up, total_price
from app.security import hash_password

PASSWORD = "demo123"  # demo value only
ARJUN, ENGINEER, OFFLINE = 2, 3, 5

USERS = [  # ids 1..5 in this order
    ("Riya Patel", "riya@aashray.in", "buyer"),
    ("Arjun Shah", "arjun@aashray.in", "buyer"),
    ("Ramesh Mehta", "engineer@aashray.in", "site_engineer"),
    ("Kavita Desai", "admin@aashray.in", "admin"),
    ("Offline Buyer", "offline@aashray.in", "buyer"),
]

# bhk -> (carpet_area, super_area, base_price, parking_charge)
FLAT_TYPES = {
    1: (520, 730, 2_800_000, 150_000),
    2: (780, 1090, 4_500_000, 250_000),
    3: (1150, 1600, 6_800_000, 350_000),
}
# position -> (bhk, facing, near_lift)
POSITIONS = {1: (2, "north", 1), 2: (2, "south", 1), 3: (1, "west", 0), 4: (3, "east", 0)}

BOOKED = ["A-G04", "A-103", "A-302", "A-404", "A-501", "A-703", "B-G02", "B-204", "B-401", "B-603"]

MILESTONES = [  # (name, percent_due, done)
    ("Booking & agreement", 10, True),
    ("Foundation complete", 15, True),
    ("5th slab complete", 15, False),
    ("Top slab complete", 20, False),
    ("Finishing & plaster", 25, False),
    ("Possession", 15, False),
]


def seed_users(conn):
    now = now_iso()
    for name, email, role in USERS:
        conn.execute(
            "INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)",
            (name, email, hash_password(PASSWORD), role, now),
        )


def seed_project(conn):
    conn.execute(
        "INSERT INTO projects (name, location, possession_date, towers, floors_per_tower, "
        "units_per_floor, built_floors) VALUES (?, ?, ?, ?, ?, ?, ?)",
        ("Aashray Residency", "Gota, Ahmedabad", "2028-06-30T00:00:00Z", "A,B", 8, 4, 5),
    )


def seed_units(conn):
    for tower in ("A", "B"):
        for floor in range(8):
            for position, (bhk, facing, near_lift) in POSITIONS.items():
                carpet, super_area, base, parking = FLAT_TYPES[bhk]
                unit_no = f"{tower}-{floor or 'G'}0{position}"
                conn.execute(
                    "INSERT INTO units (project_id, tower, floor, position, unit_no, bhk, carpet_area, "
                    "super_area, base_price, floor_rise_charge, parking_charge, maintenance_deposit, "
                    "facing, near_lift, has_ramp, senior_friendly) "
                    "VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 60000, ?, ?, ?, ?)",
                    (
                        tower, floor, position, unit_no, bhk, carpet, super_area, base,
                        floor * 20_000, parking, facing, near_lift,
                        int(floor == 0), int(floor <= 2 and near_lift == 1),
                    ),
                )


def seed_bookings(conn):
    for unit_no in BOOKED:
        unit_id = conn.execute("SELECT id FROM units WHERE unit_no = ?", (unit_no,)).fetchone()["id"]
        if unit_no == "A-302":
            buyer = (ARJUN, "Arjun Shah", "9824012345", 200_000)
        else:
            buyer = (OFFLINE, "Offline Buyer", "9000000000", 100_000)
        conn.execute(
            "INSERT INTO bookings (unit_id, buyer_id, buyer_name, phone, token_amount, visit_needs, "
            "status, booked_at) VALUES (?, ?, ?, ?, ?, '[]', 'confirmed', '2026-11-20T10:00:00Z')",
            (unit_id, *buyer),
        )
        conn.execute("UPDATE units SET status = 'booked' WHERE id = ?", (unit_id,))


def proof_photo(seq: int, name: str, photos: list[Path]) -> str:
    """Put a proof picture in uploads/seed/ and return its URL path."""
    folder = UPLOAD_DIR / "seed"
    folder.mkdir(parents=True, exist_ok=True)
    if seq <= len(photos):
        photo = photos[seq - 1]
        shutil.copy(photo, folder / photo.name)
        return f"/uploads/seed/{photo.name}"
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500">'
        '<rect width="100%" height="100%" fill="#9ca3af"/>'
        '<text x="50%" y="50%" text-anchor="middle" font-family="sans-serif" font-size="32" '
        f'fill="#ffffff">{escape(name)} – photo proof</text></svg>'
    )
    file_name = f"milestone_{seq}.svg"
    (folder / file_name).write_text(svg, encoding="utf-8")
    return f"/uploads/seed/{file_name}"


def seed_milestones(conn):
    photos = []
    if SEED_PHOTO_DIR.is_dir():
        photos = sorted(
            p for p in SEED_PHOTO_DIR.iterdir() if p.suffix.lower() in (".jpg", ".jpeg", ".png")
        )
    for seq, (name, percent, done) in enumerate(MILESTONES, start=1):
        proof = (proof_photo(seq, name, photos), ENGINEER, now_iso()) if done else (None, None, None)
        conn.execute(
            "INSERT INTO milestones (project_id, seq, name, percent_due, status, proof_url, "
            "completed_by, completed_at) VALUES (1, ?, ?, ?, ?, ?, ?, ?)",
            (seq, name, percent, "done" if done else "pending", *proof),
        )


def seed_arjun_payment(conn):
    booking = conn.execute("SELECT * FROM bookings WHERE buyer_id = ?", (ARJUN,)).fetchone()
    unit = conn.execute("SELECT * FROM units WHERE id = ?", (booking["unit_id"],)).fetchone()
    milestone = conn.execute("SELECT * FROM milestones WHERE seq = 2").fetchone()
    amount = round_half_up(total_price(unit) * milestone["percent_due"] / 100)
    conn.execute(
        "INSERT INTO payment_demands (booking_id, milestone_id, amount, due_date, status, "
        "created_at, paid_at) VALUES (?, ?, ?, '2026-12-15T00:00:00Z', 'paid', "
        "'2026-12-01T10:00:00Z', '2026-12-10T10:00:00Z')",
        (booking["id"], milestone["id"], amount),
    )


def seed():
    DB_PATH.unlink(missing_ok=True)
    conn = get_conn()
    try:
        conn.executescript((Path(__file__).parent / "schema.sql").read_text(encoding="utf-8"))
        conn.execute("BEGIN")
        seed_users(conn)
        seed_project(conn)
        seed_units(conn)
        seed_bookings(conn)
        seed_milestones(conn)
        seed_arjun_payment(conn)
        conn.execute("COMMIT")
    finally:
        conn.close()
    print(f"Seeded 64 units ({len(BOOKED)} booked), {len(USERS)} users, {len(MILESTONES)} milestones")


if __name__ == "__main__":
    seed()
