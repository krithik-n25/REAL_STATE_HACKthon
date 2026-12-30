import copy
from datetime import datetime, timedelta, timezone

import jwt
import pytest

from app.config import JWT_SECRET
from app.routers import projects

NEW_ID = 7  # the seed has 6 buildings, so the first one a test adds is number 7

EXPIRED = "Your session has expired. Please log in again"

PROJECT = {
    "name": "Shanti Heights", "location": "Bopal, Ahmedabad",
    "city": "Ahmedabad", "state": "Gujarat", "locality": "Bopal", "lat": 23.03, "lng": 72.46,
    "style": "brick_classic", "primary_color": "#B4553A", "secondary_color": "#F2E8DA", "roof_color": "#6B3A2A",
    "possession_date": "2028-12-31T00:00:00Z",
    "towers": ["A", "B", "C"], "floors_per_tower": 10, "units_per_floor": 3,
    "built_floors": 0, "floor_rise_per_floor": 20000, "maintenance_deposit": 60000,
    "unit_types": [
        {"position": 1, "bhk": 2, "carpet_area": 800, "super_area": 1120, "base_price": 4800000,
         "parking_charge": 250000, "facing": "north", "near_lift": True},
        {"position": 2, "bhk": 3, "carpet_area": 1150, "super_area": 1600, "base_price": 6900000,
         "parking_charge": 350000, "facing": "east", "near_lift": False},
        {"position": 3, "bhk": 1, "carpet_area": 520, "super_area": 730, "base_price": 2900000,
         "parking_charge": 150000, "facing": "west", "near_lift": True},
    ],
}


ACCOUNTS = {  # email -> (password, role)
    "riya@aashray.in": ("buyer@123", "buyer"),
    "arjun@aashray.in": ("buyer@123", "buyer"),
    "offline@aashray.in": ("buyer@123", "buyer"),
    "engineer@aashray.in": ("engineer@123", "site_engineer"),
    "admin@aashray.in": ("admin@123", "admin"),
}


def login(client, email):
    password, role = ACCOUNTS[email]
    r = client.post("/api/auth/login", json={"email": email, "password": password, "role": role})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['token']}"}


@pytest.fixture
def admin(client):
    return login(client, "admin@aashray.in")


def assert_error(r, status, message):
    assert (r.status_code, r.json()) == (status, {"error": message})


# ---------- Auth ----------
def test_login_ok(client):
    r = client.post("/api/auth/login", json={
        "email": "  Riya@Aashray.in ", "password": "buyer@123", "role": "buyer"})
    assert r.status_code == 200
    assert r.json()["user"] == {
        "id": 1, "name": "Riya Patel", "email": "riya@aashray.in", "role": "buyer",
    }
    payload = jwt.decode(r.json()["token"], JWT_SECRET, algorithms=["HS256"])
    assert (payload["user_id"], payload["role"]) == (1, "buyer")
    hours_left = (payload["exp"] - datetime.now(timezone.utc).timestamp()) / 3600
    assert 7.9 < hours_left <= 8


def test_every_account_opens_only_its_own_door(client):
    for email, (password, own_role) in ACCOUNTS.items():
        for role in ("buyer", "site_engineer", "admin"):
            r = client.post("/api/auth/login", json={"email": email, "password": password, "role": role})
            if role == own_role:
                assert r.status_code == 200
                assert r.json()["user"]["role"] == role
            else:
                assert_error(r, 401, "Wrong email, password or role")


def test_wrong_credentials_all_look_the_same(client):
    for email, password, role in [
        ("riya@aashray.in", "engineer@123", "buyer"),  # another role's password
        ("riya@aashray.in", "demo123", "buyer"),  # the old password
        ("nobody@aashray.in", "buyer@123", "buyer"),
    ]:
        r = client.post("/api/auth/login", json={"email": email, "password": password, "role": role})
        assert_error(r, 401, "Wrong email, password or role")


def test_login_input_errors_in_order(client):
    riya = {"email": "riya@aashray.in", "password": "buyer@123"}
    for body, message in [
        ({}, "Email and password are required"),
        ({"email": " ", "password": "x", "role": "owner"}, "Email and password are required"),
        ({"email": "riya@aashray.in", "role": "buyer"}, "Email and password are required"),
        (riya, "Choose your role to log in"),
        ({**riya, "role": ""}, "Choose your role to log in"),
        ({**riya, "role": "owner"}, "role must be buyer, site_engineer or admin"),
    ]:
        assert_error(client.post("/api/auth/login", json=body), 400, message)


def test_me(client):
    r = client.get("/api/auth/me", headers=login(client, "engineer@aashray.in"))
    assert r.status_code == 200
    assert r.json()["user"]["role"] == "site_engineer"


def test_me_rejects_bad_tokens(client):
    def token(secret=JWT_SECRET, hours=1, user_id=1):
        exp = datetime.now(timezone.utc) + timedelta(hours=hours)
        return jwt.encode({"user_id": user_id, "role": "buyer", "exp": exp}, secret, algorithm="HS256")

    assert_error(client.get("/api/auth/me"), 401, "Please log in")
    for value in (
        "", "Bearer", "Bearer ", "Bearer nonsense", f"Basic {token()}",
        f"Bearer {token(secret='some-other-secret')}", f"Bearer {token(user_id=999)}",
    ):
        r = client.get("/api/auth/me", headers={"Authorization": value})
        assert_error(r, 401, "Please log in")
    r = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token(hours=-1)}"})
    assert_error(r, 401, EXPIRED)


# ---------- Projects ----------
def test_create_project_roles(client):
    assert_error(client.post("/api/projects", json=PROJECT), 401, "Please log in")
    for email in ("riya@aashray.in", "engineer@aashray.in"):
        r = client.post("/api/projects", json=PROJECT, headers=login(client, email))
        assert_error(r, 403, "You are not allowed to do this")
    assert len(client.get("/api/projects").json()["projects"]) == 6


def test_create_project(client, admin):
    r = client.post("/api/projects", json=PROJECT, headers=admin)
    assert r.status_code == 201
    project = {k: PROJECT[k] for k in PROJECT if k not in
               ("unit_types", "floor_rise_per_floor", "maintenance_deposit")}
    stats = r.json()["project"]["stats"]
    assert r.json() == {"project": {"id": NEW_ID, "company_id": 1, "photo_url": None, "stats": stats, **project},
                        "units_created": 90}
    assert [p["id"] for p in client.get("/api/projects").json()["projects"]] == [1, 2, 3, 4, 5, 6, NEW_ID]
    assert client.get(f"/api/projects/{NEW_ID}").json() == r.json()["project"]

    units = client.get(f"/api/units?project_id={NEW_ID}").json()["units"]
    assert len(units) == 90
    assert units[0]["unit_no"] == "A-G01"
    by_no = {u["unit_no"]: u for u in units}
    assert len(by_no) == 90
    assert by_no["A-G01"]["has_ramp"] and by_no["A-G01"]["senior_friendly"]
    assert by_no["C-203"]["senior_friendly"] and not by_no["C-303"]["senior_friendly"]
    assert not by_no["A-102"]["senior_friendly"]
    price = client.get(f"/api/units/{by_no['B-901']['id']}").json()["price_breakdown"]
    assert price["floor_rise_charge"] == 180000

    # Project 1 is untouched.
    assert len(client.get("/api/units").json()["units"]) == 64
    assert client.get("/api/units/9").json()["unit"]["total_price"] == 5359610


def test_create_project_defaults(client, admin):
    body = copy.deepcopy(PROJECT)
    for key in ("built_floors", "floor_rise_per_floor", "maintenance_deposit"):
        del body[key]
    r = client.post("/api/projects", json=body, headers=admin)
    assert r.json()["project"]["built_floors"] == 0
    unit = next(u for u in client.get(f"/api/units?project_id={NEW_ID}").json()["units"] if u["unit_no"] == "A-101")
    price = client.get(f"/api/units/{unit['id']}").json()["price_breakdown"]
    assert (price["floor_rise_charge"], price["maintenance_deposit"]) == (20000, 60000)


def test_duplicate_name(client, admin):
    r = client.post("/api/projects", json={**PROJECT, "name": " aashray RESIDENCY "}, headers=admin)
    assert_error(r, 409, "A project with this name already exists")


POSITIONS = "unit_types must have one entry for each position from 1 to units_per_floor"


@pytest.mark.parametrize("change, message", [
    ({"name": " "}, "name is required"),
    ({"location": None}, "location is required"),
    ({"possession_date": None}, "possession_date is required"),
    ({"possession_date": "soon"}, "possession_date must be a valid date"),
    ({"towers": []}, "towers must have 1 to 4 names"),
    ({"towers": ["A", "B", "C", "D", "E"]}, "towers must have 1 to 4 names"),
    ({"towers": ["A", " "]}, "towers must have 1 to 4 names"),
    ({"towers": ["A,B"]}, "tower names can have up to 3 characters and no commas"),
    ({"towers": ["A", "a"]}, "tower names must be different"),
    ({"floors_per_tower": 21}, "floors_per_tower must be 1 to 20"),
    ({"units_per_floor": 9}, "units_per_floor must be 1 to 8"),
    ({"units_per_floor": 0}, "units_per_floor must be 1 to 8"),
    ({"units_per_floor": 2}, POSITIONS),
    ({"unit_types": None}, POSITIONS),
    ({"built_floors": 11}, "built_floors must be 0 to floors_per_tower"),
])
def test_project_validation(client, admin, change, message):
    r = client.post("/api/projects", json={**PROJECT, **change}, headers=admin)
    assert_error(r, 400, message)


@pytest.mark.parametrize("change, message", [
    ({"position": 1}, POSITIONS),
    ({"bhk": 4}, "bhk must be 1, 2 or 3"),
    ({"facing": "up"}, "facing must be north, south, east or west"),
    ({"carpet_area": 1601}, "carpet_area cannot be more than super_area"),
    ({"base_price": 0}, "base_price must be more than 0"),
])
def test_unit_type_validation(client, admin, change, message):
    body = copy.deepcopy(PROJECT)
    body["unit_types"][1].update(change)
    assert_error(client.post("/api/projects", json=body, headers=admin), 400, message)


def test_wrong_type_is_a_400(client, admin):
    r = client.post("/api/projects", json={**PROJECT, "floors_per_tower": "many"}, headers=admin)
    assert r.status_code == 400
    assert set(r.json()) == {"error"}


def test_failed_create_saves_nothing(client, admin, monkeypatch):
    real = projects.insert_units

    def crash_after_insert(conn, units):
        real(conn, units)
        raise RuntimeError("crash")

    monkeypatch.setattr(projects, "insert_units", crash_after_insert)
    r = client.post("/api/projects", json=PROJECT, headers=admin)
    assert_error(r, 500, "Something went wrong on the server")
    assert len(client.get("/api/projects").json()["projects"]) == 6
    assert client.get(f"/api/units?project_id={NEW_ID}").json() == {"units": []}


# ---------- Search ----------
def search(client, **filters):
    r = client.post("/api/units/search", json=filters)
    assert r.status_code == 200
    data = r.json()
    assert data["count"] == len(data["unit_ids"])
    return data["unit_ids"]


def test_search_matches_the_unit_list(client):
    units = client.get("/api/units").json()["units"]

    def expect(rule):
        ids = [u["id"] for u in units if rule(u)]
        assert ids  # an empty expectation would prove nothing
        return ids

    assert search(client) == [u["id"] for u in units]
    assert search(client, bhk=2, floor_max=2, senior_friendly=True, available_only=True) == expect(
        lambda u: u["bhk"] == 2 and u["floor"] <= 2 and u["senior_friendly"] and u["status"] == "available")
    assert search(client, max_price=5359610, bhk=2) == expect(
        lambda u: u["bhk"] == 2 and u["total_price"] <= 5359610)
    assert search(client, min_price=5359610, facing="north") == expect(
        lambda u: u["facing"] == "north" and u["total_price"] >= 5359610)
    assert search(client, floor_min=3, floor_max=4) == expect(lambda u: 3 <= u["floor"] <= 4)
    # null and false mean "no filter"
    assert len(search(client, bhk=None, senior_friendly=False, available_only=False)) == 64


def test_search_project_id(client, admin):
    client.post("/api/projects", json=PROJECT, headers=admin)
    ids = search(client, project_id=NEW_ID, bhk=1)
    assert len(ids) == 30 and min(ids) > 64
    assert search(client, project_id=99) == []


def test_search_errors(client):
    for body, message in [
        ({"bhk": 5}, "bhk must be 1, 2 or 3"),
        ({"facing": "up"}, "facing must be north, south, east or west"),
        ({"min_price": 6000000, "max_price": 5000000}, "max_price must be more than min_price"),
    ]:
        assert_error(client.post("/api/units/search", json=body), 400, message)


def test_units_of_missing_project(client):
    r = client.get("/api/units?project_id=99")
    assert (r.status_code, r.json()) == (200, {"units": []})
