"""Phase 5-A, part 1: company, building location + look, floor plans."""
import json

import pytest

from app import photos
from app.pricing import total_price
from tests.test_phase2 import PROJECT, admin, assert_error, login  # noqa: F401

NOT_ALLOWED = "You are not allowed to do this"
PIN = "Pick the building location on the map"
STYLE = "style must be courtyard, modern_glass, brick_classic or slim_tower"
COLOUR = "Colours must be hex like #A1B2C3"
ROOM = "Each room needs a name, length_ft and width_ft (1–60)"
JPG = b"\xff\xd8\xff" + b"0" * 50
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 50
ROOMS = [{"name": "Living", "length_ft": 16, "width_ft": 12}, {"name": "Bath", "length_ft": 7.5, "width_ft": 5}]


@pytest.fixture(autouse=True)
def upload_dir(tmp_path, monkeypatch):
    """Uploaded test files never land in the real uploads folder."""
    monkeypatch.setattr(photos, "UPLOAD_DIR", tmp_path)
    return tmp_path


def photo(data=JPG, name="a.jpg", kind="image/jpeg"):
    return {"photo": (name, data, kind)}


# ---------- Company ----------
def test_company_is_public(client, db):
    data = client.get("/api/company").json()
    assert set(data) == {"id", "name", "tagline", "about", "headquarters", "logo_url", "founded_year", "created_at"}
    assert (data["id"], data["name"], data["tagline"], data["headquarters"]) == (
        1, "Aashray", "A Little help, A better Life", "Ahmedabad, Gujarat")
    db.execute("PRAGMA foreign_keys = OFF")
    db.execute("DELETE FROM companies")
    assert_error(client.get("/api/company"), 404, "Company not found")


def test_update_company(client, admin):
    body = {"name": " Aashray Homes ", "tagline": "Hi", "about": "", "headquarters": "Pune", "founded_year": 2015}
    r = client.put("/api/company", json=body, headers=admin)
    assert r.status_code == 200
    assert (r.json()["name"], r.json()["about"], r.json()["founded_year"]) == ("Aashray Homes", None, 2015)
    assert client.get("/api/company").json() == r.json()
    assert_error(client.put("/api/company", json={"name": " "}, headers=admin), 400, "name is required")
    huge = client.put("/api/company", json={"name": "A", "founded_year": 10**30}, headers=admin)
    assert huge.status_code == 400 and set(huge.json()) == {"error"}


def test_company_logo(client, admin, upload_dir):
    r = client.post("/api/company/logo", files=photo(PNG, "l.png", "image/png"), headers=admin)
    assert r.status_code == 200
    assert r.json()["logo_url"].startswith("/uploads/") and r.json()["logo_url"].endswith(".png")
    assert (upload_dir / r.json()["logo_url"].rsplit("/", 1)[1]).read_bytes() == PNG


@pytest.mark.parametrize("url", ["/api/company/logo", "/api/projects/1/photo"])
def test_photo_errors(client, admin, url):
    assert_error(client.post(url, headers=admin), 400, "Photo proof is required")
    assert_error(client.post(url, files=photo(b"hello"), headers=admin), 400, "Only JPG or PNG photos are allowed")
    big = photo(JPG + b"0" * (5 * 1024 * 1024))
    assert_error(client.post(url, files=big, headers=admin), 400, "Photo must be smaller than 5 MB")


# ---------- Admin only ----------
@pytest.mark.parametrize("method, url", [
    ("PUT", "/api/company"), ("POST", "/api/company/logo"), ("PATCH", "/api/projects/1"),
    ("POST", "/api/projects/1/photo"), ("POST", "/api/projects/1/floor-plans"),
])
def test_admin_only(client, method, url):
    assert_error(client.request(method, url), 401, "Please log in")
    for email in ("riya@aashray.in", "engineer@aashray.in"):
        assert_error(client.request(method, url, headers=login(client, email)), 403, NOT_ALLOWED)


# ---------- Seeded buildings ----------
def test_seeded_buildings(client, db):
    items = client.get("/api/projects").json()["projects"]
    assert [(p["name"], p["city"], p["style"], len(p["towers"]), p["floors_per_tower"], p["units_per_floor"])
            for p in items] == [
        ("Aashray Residency", "Ahmedabad", "courtyard", 2, 8, 4),
        ("Aashray Apartments", "Mumbai", "modern_glass", 2, 14, 4),
        ("Aashray Heights", "Pune", "slim_tower", 1, 18, 4),
        ("Aashray Greens", "Bengaluru", "brick_classic", 3, 6, 4),
        ("Aashray Towers", "Hyderabad", "modern_glass", 2, 12, 6),
        ("Aashray Enclave", "Gurugram", "courtyard", 2, 10, 4),
    ]
    looks = {(p["style"], p["primary_color"], p["secondary_color"], p["roof_color"]) for p in items}
    assert len(looks) == 6
    for p in items:
        assert 6 <= p["lat"] <= 37 and 68 <= p["lng"] <= 98
        assert p["company_id"] == 1 and p["photo_url"] is None
        rows = db.execute("SELECT * FROM units WHERE project_id = ?", (p["id"],)).fetchall()
        assert any(u["status"] == "booked" for u in rows)
        # Same rule as the legend and admin summary: an unbuilt floor is not "available".
        ready = [u for u in rows if u["status"] == "available" and u["floor"] < p["built_floors"]]
        assert p["stats"] == {
            "total_units": len(p["towers"]) * p["floors_per_tower"] * p["units_per_floor"],
            "available_units": len(ready),
            "starting_price": min(total_price(u) for u in rows if u["status"] == "available"),
        }
        assert client.get(f"/api/projects/{p['id']}").json() == p
        milestones = client.get(f"/api/milestones?project_id={p['id']}").json()["milestones"]
        assert [m["percent_due"] for m in milestones] == [10, 15, 15, 20, 25, 15]
        assert all(client.get(m["proof_url"]).status_code == 200 for m in milestones if m["status"] == "done")
    booked = db.execute("SELECT COUNT(*) FROM units WHERE status = 'booked'").fetchone()[0]
    assert booked == db.execute("SELECT COUNT(*) FROM bookings").fetchone()[0]


def test_seeded_floor_plans_add_up_to_the_carpet_area(client, db):
    for (project_id,) in db.execute("SELECT id FROM projects").fetchall():
        plans = client.get(f"/api/projects/{project_id}/floor-plans").json()["floor_plans"]
        assert [p["bhk"] for p in plans] == [1, 2, 3]
        for plan in plans:
            assert set(plan) == {"id", "project_id", "bhk", "image_url", "rooms", "created_at"}
            assert sum(r["name"].startswith("Bedroom") for r in plan["rooms"]) == plan["bhk"]
            row = db.execute("SELECT carpet_area FROM units WHERE project_id = ? AND bhk = ?",
                             (project_id, plan["bhk"])).fetchone()
            if row:
                area = sum(r["length_ft"] * r["width_ft"] for r in plan["rooms"])
                assert 0.85 <= area / row["carpet_area"] <= 1.05


# ---------- Create + edit a building ----------
def test_create_saves_location_and_look(client, admin):
    r = client.post("/api/projects", json=PROJECT, headers=admin)
    assert r.status_code == 201
    project = r.json()["project"]
    for key in ("city", "state", "locality", "lat", "lng", "style", "primary_color", "secondary_color", "roof_color"):
        assert project[key] == PROJECT[key]
    # Nothing is built yet, but the flats can already be booked, so there is a price.
    assert project["stats"]["available_units"] == 0 and project["stats"]["starting_price"] > 2900000
    assert client.get(f"/api/projects/{project['id']}/floor-plans").json() == {"floor_plans": []}


def test_eight_flats_per_floor(client, admin):
    types = [{**PROJECT["unit_types"][0], "position": n} for n in range(1, 9)]
    body = {**PROJECT, "units_per_floor": 8, "unit_types": types}
    r = client.post("/api/projects", json=body, headers=admin)
    assert (r.status_code, r.json()["units_created"]) == (201, 240)


LOOK_ERRORS = [
    ({"style": "castle"}, STYLE),
    ({"primary_color": "red"}, COLOUR),
    ({"secondary_color": "#12345"}, COLOUR),
    ({"roof_color": "#GGGGGG"}, COLOUR),
    ({"roof_color": "#A1B2C3\n"}, COLOUR),
]


@pytest.mark.parametrize("change, message", [
    ({"city": " "}, "city is required"),
    ({"city": None}, "city is required"),
    ({"lat": None}, PIN),
    ({"lng": None}, PIN),
    ({"lat": 5.9}, PIN),
    ({"lng": 98.1}, PIN),
    *LOOK_ERRORS,
])
def test_create_location_and_look_errors(client, admin, change, message):
    assert_error(client.post("/api/projects", json={**PROJECT, **change}, headers=admin), 400, message)


def test_edit_look(client, admin):
    before = client.get("/api/projects/1").json()
    r = client.patch("/api/projects/1", json={"style": "slim_tower", "roof_color": "#a1b2c3"}, headers=admin)
    assert r.status_code == 200
    assert r.json() == {**before, "style": "slim_tower", "roof_color": "#A1B2C3"}
    r = client.patch("/api/projects/1", json={"built_floors": 8}, headers=admin)
    assert r.json()["stats"]["available_units"] == 54
    assert client.patch("/api/projects/1", json={}, headers=admin).json() == r.json()
    assert_error(client.patch("/api/projects/99", json={}, headers=admin), 404, "Project not found")


@pytest.mark.parametrize("change, message", [
    *LOOK_ERRORS, ({"built_floors": 9}, "built_floors must be 0 to floors_per_tower")])
def test_edit_look_errors(client, admin, change, message):
    assert_error(client.patch("/api/projects/1", json=change, headers=admin), 400, message)


def test_building_photo(client, admin, upload_dir):
    first = client.post("/api/projects/2/photo", files=photo(), headers=admin)
    assert first.status_code == 200 and first.json()["id"] == 2
    url = first.json()["photo_url"]
    assert (upload_dir / url.rsplit("/", 1)[1]).read_bytes() == JPG
    assert client.get("/api/projects/2").json()["photo_url"] == url
    # A second photo gets a new address, so browsers never show the old one.
    assert client.post("/api/projects/2/photo", files=photo(), headers=admin).json()["photo_url"] != url
    saved = len(list(upload_dir.iterdir()))
    assert_error(client.post("/api/projects/99/photo", files=photo(), headers=admin), 404, "Project not found")
    assert len(list(upload_dir.iterdir())) == saved


# ---------- Floor plans ----------
def save_plan(client, headers, bhk="2", rooms=None, project_id=1, files=None):
    data = {"bhk": bhk, "rooms": json.dumps(ROOMS) if rooms is None else rooms}
    return client.post(f"/api/projects/{project_id}/floor-plans", data=data, files=files, headers=headers)


def test_save_floor_plan_replaces_that_bhk(client, admin):
    r = save_plan(client, admin, files={"image": ("p.png", PNG, "image/png")})
    assert r.status_code == 201
    plan = r.json()
    assert (plan["project_id"], plan["bhk"], plan["rooms"]) == (1, 2, ROOMS)
    assert plan["image_url"].endswith(".png")
    plans = client.get("/api/projects/1/floor-plans").json()["floor_plans"]
    assert [p["bhk"] for p in plans] == [1, 2, 3] and plans[1] == plan
    # Editing only the rooms keeps the picture that was uploaded before.
    again = save_plan(client, admin, rooms=json.dumps(ROOMS[::-1])).json()
    assert (again["rooms"], again["image_url"]) == (ROOMS[::-1], plan["image_url"])


def test_floor_plan_errors(client, admin):
    for bhk in ("4", "two", ""):
        assert_error(save_plan(client, admin, bhk=bhk), 400, "bhk must be 1, 2 or 3")
    for rooms in ("[]", json.dumps(ROOMS[:1]), "not json", "{}", ""):
        assert_error(save_plan(client, admin, rooms=rooms), 400, "Add at least 2 rooms")
    good = ROOMS[0]
    for bad in ({**good, "name": " "}, {**good, "length_ft": 0}, {**good, "width_ft": 61}, {**good, "width_ft": "9"},
                {**good, "width_ft": True}, {"name": "Hall"}, "Hall"):
        assert_error(save_plan(client, admin, rooms=json.dumps([good, bad])), 400, ROOM)
    bad_image = {"image": ("p.png", b"hello", "image/png")}
    assert_error(save_plan(client, admin, files=bad_image), 400, "Only JPG or PNG photos are allowed")
    assert_error(save_plan(client, admin, project_id=99), 404, "Project not found")
    assert_error(client.get("/api/projects/99/floor-plans"), 404, "Project not found")
