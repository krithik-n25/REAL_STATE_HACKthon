"""Resets the whole database to the demo data: uv run python -m app.seed"""
import shutil
from html import escape
from pathlib import Path

from app.config import BOOKING_TOKEN, DB_PATH, SEED_PHOTO_DIR, UPLOAD_DIR
from app.db import get_conn, now_iso
from app.default_floor_plans import insert_default_floor_plans
from app.payments import document_no, record_payment, split_shares
from app.pricing import (
    agreement_amount,
    government_charges,
    property_cost,
    round_half_up,
)
from app.security import hash_password
from app.standard_milestones import STANDARD_MILESTONES
from app.unit_factory import build_units, insert_project, insert_units

# Demo values only, one password per role
PASSWORDS = {"buyer": "buyer@123", "site_engineer": "engineer@123", "admin": "admin@123"}
ARJUN, ENGINEER, OFFLINE = 2, 3, 5

USERS = [  # ids 1..5 in this order
    ("Riya Patel", "riya@aashray.in", "buyer"),
    ("Arjun Shah", "arjun@aashray.in", "buyer"),
    ("Ramesh Mehta", "engineer@aashray.in", "site_engineer"),
    ("Kavita Desai", "admin@aashray.in", "admin"),
    ("Offline Buyer", "offline@aashray.in", "buyer"),
]

# When the engineer verified stage 1, 2, 3, 4 (always before the demand letter)
VERIFIED_AT = ("2026-10-15T09:00:00Z", "2026-11-30T09:00:00Z", "2026-12-10T09:00:00Z", "2026-12-20T09:00:00Z")
DONE_MILESTONES = 2  # building 1: the first two already have a proof photo

UNIT_TYPES = [
    {"position": 1, "bhk": 2, "carpet_area": 780, "super_area": 1090, "base_price": 4_500_000,
     "parking_charge": 250_000, "facing": "north", "near_lift": True},
    {"position": 2, "bhk": 2, "carpet_area": 780, "super_area": 1090, "base_price": 4_500_000,
     "parking_charge": 250_000, "facing": "south", "near_lift": True},
    {"position": 3, "bhk": 1, "carpet_area": 520, "super_area": 730, "base_price": 2_800_000,
     "parking_charge": 150_000, "facing": "west", "near_lift": False},
    {"position": 4, "bhk": 3, "carpet_area": 1150, "super_area": 1600, "base_price": 6_800_000,
     "parking_charge": 350_000, "facing": "east", "near_lift": False},
]


def flat(position, bhk, carpet_area, super_area, base_price, parking_charge, facing, near_lift=False):
    return {"position": position, "bhk": bhk, "carpet_area": carpet_area, "super_area": super_area,
            "base_price": base_price, "parking_charge": parking_charge, "facing": facing,
            "near_lift": near_lift}


# "columns" are saved in the projects table. done = how many milestones already have proof,
# chosen to agree with built_floors. Building 1 must never change: the demo uses its numbers.
PROJECTS = [
    {
        "columns": {
            "name": "Aashray Residency", "location": "Gota, Ahmedabad", "locality": "Gota",
            "city": "Ahmedabad", "state": "Gujarat", "lat": 23.1036, "lng": 72.5410,
            "possession_date": "2028-06-30T00:00:00Z", "towers": "A,B", "floors_per_tower": 8,
            "units_per_floor": 4, "built_floors": 5, "style": "courtyard",
            "primary_color": "#F3E6D3", "secondary_color": "#8B5E3C", "roof_color": "#B5543A",
        },
        "unit_types": UNIT_TYPES, "floor_rise": 20_000, "done": DONE_MILESTONES,
        "booked": ["A-G04", "A-103", "A-302", "A-404", "A-501", "A-703", "B-G02", "B-204", "B-401", "B-603"],
    },
    {
        "columns": {
            "name": "Aashray Apartments", "location": "Powai, Mumbai", "locality": "Powai",
            "city": "Mumbai", "state": "Maharashtra", "lat": 19.1176, "lng": 72.9060,
            "possession_date": "2027-12-31T00:00:00Z", "towers": "A,B", "floors_per_tower": 14,
            "units_per_floor": 4, "built_floors": 11, "style": "modern_glass",
            "primary_color": "#DDE7EE", "secondary_color": "#2F4858", "roof_color": "#3A3F44",
        },
        "unit_types": [
            flat(1, 2, 720, 1040, 8_100_000, 500_000, "west", True),
            flat(2, 3, 1080, 1540, 12_300_000, 700_000, "east", True),
            flat(3, 1, 460, 680, 5_100_000, 300_000, "north"),
            flat(4, 2, 720, 1040, 8_000_000, 500_000, "south"),
        ],
        "floor_rise": 45_000, "done": 3,
        "booked": ["A-102", "A-304", "A-601", "A-902", "B-G01", "B-403", "B-702"],
    },
    {
        "columns": {
            "name": "Aashray Heights", "location": "Hinjewadi, Pune", "locality": "Hinjewadi",
            "city": "Pune", "state": "Maharashtra", "lat": 18.5913, "lng": 73.7389,
            "possession_date": "2027-09-30T00:00:00Z", "towers": "A", "floors_per_tower": 18,
            "units_per_floor": 4, "built_floors": 18, "style": "slim_tower",
            "primary_color": "#F4F1EC", "secondary_color": "#4F6D7A", "roof_color": "#C9A66B",
        },
        "unit_types": [
            flat(1, 2, 760, 1070, 5_400_000, 300_000, "east", True),
            flat(2, 2, 760, 1070, 5_300_000, 300_000, "west", True),
            flat(3, 3, 1120, 1570, 8_200_000, 400_000, "south"),
            flat(4, 1, 500, 710, 3_400_000, 200_000, "north"),
        ],
        "floor_rise": 25_000, "done": 4,
        "booked": ["A-G02", "A-301", "A-703", "A-1102", "A-1504"],
    },
    {
        "columns": {
            "name": "Aashray Greens", "location": "Whitefield, Bengaluru", "locality": "Whitefield",
            "city": "Bengaluru", "state": "Karnataka", "lat": 12.9698, "lng": 77.7500,
            "possession_date": "2027-06-30T00:00:00Z", "towers": "A,B,C", "floors_per_tower": 6,
            "units_per_floor": 4, "built_floors": 6, "style": "brick_classic",
            "primary_color": "#B4553A", "secondary_color": "#F2E8DA", "roof_color": "#6B3A2A",
        },
        "unit_types": [
            flat(1, 3, 1250, 1720, 9_600_000, 500_000, "east", True),
            flat(2, 2, 840, 1170, 6_300_000, 350_000, "north", True),
            flat(3, 2, 840, 1170, 6_300_000, 350_000, "south"),
            flat(4, 3, 1250, 1720, 9_500_000, 500_000, "west"),
        ],
        "floor_rise": 30_000, "done": 4,
        "booked": ["A-G01", "A-203", "B-102", "B-404", "C-301", "C-502"],
    },
    {
        "columns": {
            "name": "Aashray Towers", "location": "Gachibowli, Hyderabad", "locality": "Gachibowli",
            "city": "Hyderabad", "state": "Telangana", "lat": 17.4401, "lng": 78.3489,
            "possession_date": "2028-03-31T00:00:00Z", "towers": "A,B", "floors_per_tower": 12,
            "units_per_floor": 6, "built_floors": 9, "style": "modern_glass",
            "primary_color": "#E6E1D6", "secondary_color": "#1F6F78", "roof_color": "#5B4B3A",
        },
        "unit_types": [
            flat(1, 2, 800, 1120, 5_900_000, 300_000, "east"),
            flat(2, 1, 530, 750, 3_600_000, 200_000, "south", True),
            flat(3, 3, 1180, 1640, 8_800_000, 450_000, "west"),
            flat(4, 2, 800, 1120, 5_800_000, 300_000, "east"),
            flat(5, 1, 530, 750, 3_600_000, 200_000, "north", True),
            flat(6, 3, 1180, 1640, 8_900_000, 450_000, "west"),
        ],
        "floor_rise": 30_000, "done": 3,
        "booked": ["A-105", "A-303", "A-706", "B-G04", "B-202", "B-501", "B-803"],
    },
    {
        "columns": {
            "name": "Aashray Enclave", "location": "Sector 65, Gurugram", "locality": "Sector 65",
            "city": "Gurugram", "state": "Haryana", "lat": 28.4089, "lng": 77.0727,
            "possession_date": "2028-09-30T00:00:00Z", "towers": "A,B", "floors_per_tower": 10,
            "units_per_floor": 4, "built_floors": 7, "style": "courtyard",
            "primary_color": "#E3C9A8", "secondary_color": "#5A3E2B", "roof_color": "#7A2E2A",
        },
        "unit_types": [
            flat(1, 3, 1220, 1700, 10_900_000, 600_000, "north", True),
            flat(2, 2, 810, 1140, 7_200_000, 400_000, "east", True),
            flat(3, 2, 810, 1140, 7_100_000, 400_000, "south"),
            flat(4, 3, 1220, 1700, 10_800_000, 600_000, "west"),
        ],
        "floor_rise": 35_000, "done": 3,
        "booked": ["A-101", "A-402", "A-603", "B-G04", "B-302"],
    },
]

BOOKED = PROJECTS[0]["booked"]


def seed_users(conn):
    now = now_iso()
    for name, email, role in USERS:
        conn.execute(
            "INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)",
            (name, email, hash_password(PASSWORDS[role]), role, now),
        )


def seed_company(conn):
    conn.execute(
        "INSERT INTO companies (name, tagline, about, headquarters, created_at) VALUES (?, ?, ?, ?, ?)",
        (
            "Aashray", "A Little help, A better Life",
            "Aashray builds honest homes across India – real area, true price, proof before payment.",
            "Ahmedabad, Gujarat", now_iso(),
        ),
    )


def seed_project(conn, project: dict, photos: list[Path]):
    columns = project["columns"]
    project_id = insert_project(conn, columns)
    insert_units(conn, build_units(
        project_id, columns["towers"].split(","), columns["floors_per_tower"],
        columns["units_per_floor"], project["unit_types"], project["floor_rise"], 60_000,
    ))
    seed_bookings(conn, project_id, project["booked"])
    seed_milestones(conn, project_id, project["done"], photos)
    insert_default_floor_plans(conn, project_id, project["unit_types"])


def seed_bookings(conn, project_id: int, booked: list[str]):
    for unit_no in booked:
        unit = conn.execute(
            "SELECT * FROM units WHERE project_id = ? AND unit_no = ?", (project_id, unit_no)
        ).fetchone()
        if (project_id, unit_no) == (1, "A-302"):
            buyer = (ARJUN, "Arjun Shah", "9824012345")
        else:
            buyer = (OFFLINE, "Offline Buyer", "9000000000")
        booking_id = conn.execute(
            "INSERT INTO bookings (unit_id, buyer_id, buyer_name, phone, token_amount, visit_needs, "
            "status, booked_at) VALUES (?, ?, ?, ?, ?, '[]', 'confirmed', '2026-11-20T10:00:00Z')",
            (unit["id"], *buyer, BOOKING_TOKEN),
        ).lastrowid
        conn.execute("UPDATE units SET status = 'booked' WHERE id = ?", (unit["id"],))
        seed_paperwork(conn, booking_id, unit, home_loan=buyer[0] == ARJUN)


def seed_paperwork(conn, booking_id: int, unit, home_loan: bool):
    """Token, allotment letter, agreement and payment plan are done: ready for stage payments."""
    signed = "2026-11-28T10:00:00Z"
    plan = {
        "booking_no": document_no("BK", booking_id, signed),
        "stage": "plan_selected",
        "allotment_no": document_no("AL", booking_id, signed),
        "allotted_at": "2026-11-22T10:00:00Z",
        "agreement_registration_no": f"REG/2026/{booking_id:05d}",
        "agreement_signed_at": signed,
        "payment_plan": "self",
    }
    if home_loan:
        plan |= {
            "payment_plan": "home_loan", "bank_name": "HDFC Bank",
            "loan_amount": round_half_up(property_cost(unit) * 80 / 100),
            "interest_rate": 8.5, "tenure_years": 20, "sanction_reference": "HDFC/HL/2026/77812",
        }
    conn.execute(
        f"UPDATE bookings SET {', '.join(f'{name} = :{name}' for name in plan)} WHERE id = :id",
        {**plan, "id": booking_id},
    )
    for day, kind, amount in (
        ("20", "token", BOOKING_TOKEN),
        ("25", "agreement", agreement_amount(unit)),
        ("25", "govt_charges", government_charges(unit)),
    ):
        record_payment(conn, booking_id, kind, "buyer", amount,
                       f"UTR202611{day}{booking_id:06d}", paid_at=f"2026-11-{day}T10:00:00Z")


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


def seed_photos() -> list[Path]:
    if not SEED_PHOTO_DIR.is_dir():
        return []
    return sorted(p for p in SEED_PHOTO_DIR.iterdir() if p.suffix.lower() in (".jpg", ".jpeg", ".png"))


def seed_milestones(conn, project_id: int, done_count: int, photos: list[Path]):
    for seq, (name, percent) in enumerate(STANDARD_MILESTONES, start=1):
        done = seq <= done_count
        proof = (proof_photo(seq, name, photos), ENGINEER, VERIFIED_AT[seq - 1]) if done else (None, None, None)
        conn.execute(
            "INSERT INTO milestones (project_id, seq, name, percent_due, status, proof_url, "
            "completed_by, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (project_id, seq, name, percent, "done" if done else "pending", *proof),
        )


def seed_arjun_payment(conn):
    """The foundation stage, fully paid: his own share first, the bank's share after it."""
    booking = conn.execute("SELECT * FROM bookings WHERE buyer_id = ?", (ARJUN,)).fetchone()
    unit = conn.execute("SELECT * FROM units WHERE id = ?", (booking["unit_id"],)).fetchone()
    milestone = conn.execute("SELECT * FROM milestones WHERE project_id = 1 AND seq = 2").fetchone()
    amount = round_half_up(property_cost(unit) * milestone["percent_due"] / 100)
    buyer_share, bank_share = split_shares(conn, booking, unit, amount)
    demand_id = conn.execute(
        "INSERT INTO payment_demands (booking_id, milestone_id, letter_no, amount, buyer_share, "
        "bank_share, due_date, status, created_at, paid_at) VALUES (?, ?, 'AAS/DL/2026/0001', ?, ?, ?, "
        "'2026-12-15T00:00:00Z', 'paid', '2026-12-01T10:00:00Z', '2026-12-12T10:00:00Z')",
        (booking["id"], milestone["id"], amount, buyer_share, bank_share),
    ).lastrowid
    for payer, share, reference_no, day in (
        ("buyer", buyer_share, "UTR20261210000003", 10),
        ("bank", bank_share, "HDFCDISB20261212", 12),
    ):
        record_payment(conn, booking["id"], "stage", payer, share, reference_no,
                       demand_id=demand_id, paid_at=f"2026-12-{day}T10:00:00Z")


def seed_arjun_visit(conn):
    """Arjun visited, was checked in by OTP and said yes before he booked."""
    unit_id = conn.execute(
        "SELECT unit_id FROM bookings WHERE buyer_id = ?", (ARJUN,)
    ).fetchone()["unit_id"]
    conn.execute(
        "INSERT INTO site_visits (buyer_id, unit_id, visit_at, otp, status, checked_in_at, "
        "created_at, decision, decided_at) VALUES (?, ?, '2026-11-18T10:00:00Z', '4821', "
        "'checked_in', '2026-11-18T10:05:00Z', '2026-11-15T09:00:00Z', 'interested', "
        "'2026-11-18T12:00:00Z')",
        (ARJUN, unit_id),
    )


def seed():
    DB_PATH.unlink(missing_ok=True)
    conn = get_conn()
    try:
        conn.executescript((Path(__file__).parent / "schema.sql").read_text(encoding="utf-8"))
        conn.execute("BEGIN")
        seed_users(conn)
        seed_company(conn)
        photos = seed_photos()
        for project in PROJECTS:
            seed_project(conn, project, photos)
        seed_arjun_visit(conn)
        seed_arjun_payment(conn)
        conn.execute("COMMIT")
        flats = conn.execute("SELECT COUNT(*) FROM units").fetchone()[0]
        booked = conn.execute("SELECT COUNT(*) FROM bookings").fetchone()[0]
    finally:
        conn.close()
    print(f"Seeded {len(PROJECTS)} buildings, {flats} flats ({booked} booked), {len(USERS)} users")


if __name__ == "__main__":
    seed()
