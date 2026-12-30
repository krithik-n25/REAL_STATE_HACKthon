from app import seed as seed_module
from app.routers import units
from app.security import hash_password, verify_password

UNIT_KEYS = {
    "id", "project_id", "tower", "floor", "position", "unit_no", "bhk", "carpet_area",
    "super_area", "facing", "near_lift", "has_ramp", "senior_friendly", "status",
    "hold_until", "total_price",
}


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


def test_units_list(client):
    r = client.get("/api/units")
    assert r.status_code == 200
    items = r.json()["units"]
    assert len(items) == 64
    assert items[0]["unit_no"] == "A-G01"
    assert [u["id"] for u in items] == list(range(1, 65))
    assert all(set(u) == UNIT_KEYS for u in items)
    assert [u["unit_no"] for u in items if u["status"] == "booked"] == seed_module.BOOKED


def test_unit_detail_matches_contract_example(client):
    r = client.get("/api/units/9")
    assert r.status_code == 200
    assert r.json() == {
        "unit": {
            "id": 9, "project_id": 1, "tower": "A", "floor": 2, "position": 1,
            "unit_no": "A-201", "bhk": 2, "carpet_area": 780, "super_area": 1090,
            "facing": "north", "near_lift": True, "has_ramp": False, "senior_friendly": True,
            "status": "available", "hold_until": None, "total_price": 5359610,
        },
        "price_breakdown": {
            "base_price": 4500000, "floor_rise_charge": 40000, "parking_charge": 250000,
            "gst": 227000, "stamp_duty": 234710, "registration_fee": 47900,
            "maintenance_deposit": 60000, "total_price": 5359610,
            "price_per_carpet_sqft": 6871, "price_per_super_sqft": 4917,
            "rates": {"gst_percent": 5, "stamp_duty_percent": 4.9, "registration_percent": 1},
        },
    }
    assert r.json()["unit"]["near_lift"] is True  # 1 == True, so check the real type


def test_project(client):
    r = client.get("/api/projects/1")
    assert r.status_code == 200
    project = r.json()
    assert (project.pop("company_id"), project.pop("photo_url")) == (1, None)
    # 33 available: not booked, and on one of the 5 built floors (same as the admin summary).
    assert project.pop("stats") == {
        "total_units": 64, "available_units": 33,
        "starting_price": client.get("/api/units/3").json()["unit"]["total_price"]}
    assert project == {
        "id": 1, "name": "Aashray Residency", "location": "Gota, Ahmedabad",
        "possession_date": "2028-06-30T00:00:00Z", "towers": ["A", "B"],
        "floors_per_tower": 8, "units_per_floor": 4, "built_floors": 5,
        "city": "Ahmedabad", "state": "Gujarat", "locality": "Gota", "lat": 23.1036, "lng": 72.541,
        "style": "courtyard", "primary_color": "#F3E6D3", "secondary_color": "#8B5E3C",
        "roof_color": "#B5543A",
    }


def test_errors_use_contract_shape(client):
    for url, status, message in [
        ("/api/units/999", 404, "Flat not found"),
        ("/api/projects/99", 404, "Project not found"),
        ("/api/nothing", 404, "Not Found"),
    ]:
        r = client.get(url)
        assert r.status_code == status
        assert r.json() == {"error": message}

    r = client.get("/api/units/abc")
    assert r.status_code == 400
    assert set(r.json()) == {"error"}
    assert r.json()["error"].startswith("unit_id: ")


def test_server_error_is_json_and_readable_by_browser(client, monkeypatch):
    def boom(row):
        raise RuntimeError("secret detail")

    monkeypatch.setattr(units, "unit_to_json", boom)
    r = client.get("/api/units", headers={"Origin": "http://localhost:5173"})
    assert r.status_code == 500
    assert r.json() == {"error": "Something went wrong on the server"}
    assert r.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_cors(client):
    for origin in ("http://localhost:5173", "http://127.0.0.1:5173"):
        r = client.get("/api/health", headers={"Origin": origin})
        assert r.headers["access-control-allow-origin"] == origin
    r = client.get("/api/health", headers={"Origin": "http://evil.example"})
    assert "access-control-allow-origin" not in r.headers


def test_only_expired_holds_are_released(client, db):
    hold = "UPDATE units SET status = 'on_hold', held_by = 1, hold_until = ? WHERE id = ?"
    db.execute(hold, ("2020-01-01T00:00:00Z", 9))
    db.execute(hold, ("2099-01-01T00:00:00Z", 10))

    items = {u["id"]: u for u in client.get("/api/units").json()["units"]}
    assert (items[9]["status"], items[9]["hold_until"]) == ("available", None)
    assert (items[10]["status"], items[10]["hold_until"]) == ("on_hold", "2099-01-01T00:00:00Z")
    assert db.execute("SELECT held_by FROM units WHERE id = 9").fetchone()["held_by"] is None


def test_seed_milestones_photos_and_payment(client, db):
    rows = db.execute("SELECT * FROM milestones WHERE project_id = 1 ORDER BY seq").fetchall()
    assert [m["percent_due"] for m in rows] == [10, 15, 15, 20, 25, 15]
    assert [m["status"] for m in rows] == ["done", "done"] + ["pending"] * 4
    for m in rows[:2]:
        assert client.get(m["proof_url"]).status_code == 200

    demand = db.execute("SELECT * FROM payment_demands").fetchone()
    # A-302, Arjun's flat: 15% of the property cost (5038000), without government charges
    assert client.get("/api/units/14").json()["unit"]["unit_no"] == "A-302"
    assert demand["amount"] == 755700
    assert demand["status"] == "paid"


def test_passwords(db):
    stored = db.execute("SELECT password_hash FROM users WHERE id = 1").fetchone()[0]
    assert stored.startswith("pbkdf2_sha256$100000$")
    assert verify_password("buyer@123", stored)
    assert not verify_password("wrong", stored)
    assert hash_password("buyer@123") != stored  # fresh salt every time
