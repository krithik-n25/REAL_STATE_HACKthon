import json
import logging
import re

import httpx
import pytest

from app import ai_service
from app.pricing import property_cost
from tests.conftest import add_visit
from tests.test_phase2 import NEW_ID, PROJECT, assert_error, login

KEY = "test-key-that-must-stay-secret"
NOT_ALLOWED = "You are not allowed to do this"
SLOT = "2099-01-05T10:00:00Z"
FILTER_KEYS = {"project_id", "bhk", "min_price", "max_price", "floor_min", "floor_max", "facing",
               "senior_friendly", "available_only"}


@pytest.fixture(autouse=True)
def no_real_ai(monkeypatch):
    """Tests never call Groq, even when server/.env has a key."""
    monkeypatch.setattr(ai_service, "AI_API_KEY", "")
    monkeypatch.setattr(ai_service, "AI_API_KEY_FALLBACK", "")


@pytest.fixture
def riya(client):
    return login(client, "riya@aashray.in")


@pytest.fixture
def arjun(client):
    return login(client, "arjun@aashray.in")


@pytest.fixture
def engineer(client):
    return login(client, "engineer@aashray.in")


@pytest.fixture
def admin(client):
    return login(client, "admin@aashray.in")


def ask(client, question, **extra):
    r = client.post("/api/ai/ask", json={"question": question, **extra})
    assert r.status_code == 200, r.text
    data = r.json()
    assert set(data) == {"question", "language", "filters", "unit_ids", "count", "reply", "source"}
    assert set(data["filters"]) == FILTER_KEYS
    assert data["count"] == len(data["unit_ids"])
    return data


# ---------- AI: fallback parser ----------
def test_demo_question(client):
    data = ask(client, "2BHK ground floor 45 lakh ni andar?")
    assert (data["language"], data["source"]) == ("gu", "fallback")
    f = data["filters"]
    assert (f["bhk"], f["floor_max"], f["max_price"], f["available_only"], f["project_id"]) == (
        2, 0, 4500000, True, 1)
    # The true price of a ground floor 2BHK is 53.2 lakh, so the honest answer is "none".
    assert data["unit_ids"] == []

    data = ask(client, "2BHK ground floor 55 lakh ni andar?")
    assert data["unit_ids"]
    for unit_id in data["unit_ids"]:
        u = client.get(f"/api/units/{unit_id}").json()["unit"]
        assert (u["bhk"], u["floor"], u["status"]) == (2, 0, "available")
        assert u["total_price"] <= 5500000


def test_ai_and_filters_give_the_same_flats(client):
    data = ask(client, "2 bhk low floor north under 60 lakh")
    same = client.post("/api/units/search", json=data["filters"]).json()
    assert data["unit_ids"] == same["unit_ids"] != []


def test_hindi_senior_question(client):
    data = ask(client, "बुजुर्गों के लिए फ्लैट")
    assert (data["language"], data["filters"]["senior_friendly"]) == ("hi", True)
    assert data["unit_ids"]
    for unit_id in data["unit_ids"]:
        assert client.get(f"/api/units/{unit_id}").json()["unit"]["senior_friendly"]


@pytest.mark.parametrize("question, language", [
    ("2 bhk under 60 lakh", "en"),
    ("૨ BHK ફ્લેટ", "gu"),
    ("2 bhk ketla ma malse", "gu"),
    ("45 lakh thi ochu", "gu"),
    ("2 bhk chahiye", "hi"),
    ("50 lakh se kam", "hi"),
    ("the kitchen", "en"),  # "che" only counts as a whole word
])
def test_language(question, language):
    assert ai_service.detect_language(question) == language


@pytest.mark.parametrize("question, expected", [
    ("3bhk", {"bhk": 3}),
    ("12 bhk", {}),
    ("under 45 lakh", {"max_price": 4500000}),
    ("50 lakh", {"max_price": 5000000}),
    ("45.5 lac", {"max_price": 4550000}),
    ("1.2 crore se kam", {"max_price": 12000000}),
    ("50 લાખની અંદર", {"max_price": 5000000}),
    ("50 लाख से कम", {"max_price": 5000000}),
    ("1 करोड़ से कम", {"max_price": 10000000}),
    ("under 50,00,000", {"max_price": 5000000}),
    ("above 60 lakh", {"min_price": 6000000}),
    ("60 lakh thi vadhu", {"min_price": 6000000}),
    ("60 lakh upar", {"min_price": 6000000}),
    ("60 लाख से ज्यादा", {"min_price": 6000000}),
    ("above 40 lakh and under 60 lakh", {"min_price": 4000000, "max_price": 6000000}),
    ("40 to 60 lakh", {"min_price": 4000000, "max_price": 6000000}),
    ("between 40 lakh and 60 lakh", {"min_price": 4000000, "max_price": 6000000}),
    ("above 60 lakh under 40 lakh", {"max_price": 4000000}),  # impossible range
    ("0 lakh", {}),
    ("ગ્રાઉન્ડ ફ્લોર", {"floor_max": 0}),
    ("ग्राउंड", {"floor_max": 0}),
    ("low floor", {"floor_max": 2}),
    ("wheelchair", {"senior_friendly": True}),
    ("વડીલ માટે", {"senior_friendly": True}),
    ("purv facing", {"facing": "east"}),
    ("ઉત્તર", {"facing": "north"}),
    ("पश्चिम", {"facing": "west"}),
    ("dakshin", {"facing": "south"}),
    ("at least 60 lakh", {"min_price": 6000000}),  # "least" is not "east"
])
def test_fallback_parse(question, expected):
    empty = {"bhk": None, "min_price": None, "max_price": None, "floor_min": None,
             "floor_max": None, "facing": None, "senior_friendly": False, "available_only": True}
    assert ai_service.fallback_parse(question) == {**empty, **expected}


def test_replies(client):
    many = ask(client, "2 bhk")
    assert many["count"] > 5
    assert many["reply"].startswith(
        f"Found {many['count']} flats for you: A-G01 (₹53.2 L), A-G02 (₹53.2 L), ")
    assert many["reply"].endswith(f"… and {many['count'] - 5} more.")
    assert many["reply"].count("₹") == 5
    assert re.search(r"^તમારા માટે \d+ ફ્લેટ મળ્યા: .*₹53\.2 લાખ.*… અને બીજા \d+\.$",
                     ask(client, "2 BHK ફ્લેટ")["reply"])
    assert re.search(r"^आपके लिए \d+ फ्लैट मिले: .*₹53\.2 लाख.*… और \d+ और।$",
                     ask(client, "2 BHK फ्लैट")["reply"])
    few = ask(client, "2 bhk ground floor")
    assert few["count"] <= 5 and "more" not in few["reply"] and few["reply"].endswith(" L).")


def test_no_match_reply_in_every_language(client):
    for question, reply in [
        ("1 bhk under 5 lakh", "No flats match. Try a bigger budget or another BHK."),
        ("1 bhk 5 लाख से कम", "कोई फ्लैट नहीं मिला। बजट बढ़ाकर या दूसरा BHK आज़माएँ।"),
        ("1 bhk 5 લાખની અંદર", "કોઈ ફ્લેટ મળ્યો નથી. બજેટ વધારીને અથવા બીજો BHK અજમાવો."),
    ]:
        data = ask(client, question)
        assert (data["count"], data["unit_ids"], data["reply"]) == (0, [], reply)


def test_question_errors(client):
    for body in ({}, {"question": ""}, {"question": "  "}, {"question": None}):
        assert_error(client.post("/api/ai/ask", json=body), 400, "question is required")
    assert_error(client.post("/api/ai/ask", json={"question": "a" * 301}), 400,
                 "question is too long (max 300 characters)")
    ask(client, "a" * 300)


def test_ask_about_another_project(client, admin):
    client.post("/api/projects", json=PROJECT, headers=admin)
    data = ask(client, "1 bhk", project_id=NEW_ID)
    assert data["filters"]["project_id"] == NEW_ID
    assert data["count"] == 30 and min(data["unit_ids"]) > 64


# ---------- AI: Groq ----------
GOOD = {"bhk": 1, "min_price": None, "max_price": 4000000, "floor_min": None, "floor_max": None,
        "facing": None, "senior_friendly": False, "available_only": True, "language": "hi"}


@pytest.fixture
def groq(monkeypatch):
    """Turns the AI on with a fake Groq. Call it with the answer (or error) to return."""
    monkeypatch.setattr(ai_service, "AI_API_KEY", KEY)
    monkeypatch.setattr(ai_service, "AI_MODEL", "test-model")
    calls = []

    def set_answer(answer, status=200):
        def fake_post(url, **kwargs):
            calls.append((url, kwargs))
            if isinstance(answer, Exception):
                raise answer
            body = {"choices": [{"message": {"content": answer}}]}
            return httpx.Response(status, json=body, request=httpx.Request("POST", url))

        monkeypatch.setattr(ai_service.httpx, "post", fake_post)
        return calls

    return set_answer


def test_groq_answer_is_used(client, groq):
    calls = groq(json.dumps(GOOD))
    data = ask(client, "chhota ghar batao")
    assert (data["source"], data["language"]) == ("ai", "hi")
    assert (data["filters"]["bhk"], data["filters"]["max_price"]) == (1, 4000000)
    assert data["unit_ids"]
    url, kwargs = calls[0]
    assert url == "https://api.groq.com/openai/v1/chat/completions"
    assert kwargs["headers"] == {"Authorization": f"Bearer {KEY}"}
    assert kwargs["json"]["model"] == "test-model"
    assert KEY not in url  # URLs end up in logs
    assert kwargs["timeout"] == 8
    assert "chhota ghar batao" in json.dumps(kwargs["json"])


def test_unknown_ai_language_keeps_our_own(client, groq):
    groq(json.dumps({**GOOD, "language": "fr"}))
    data = ask(client, "2 bhk joie che")
    assert (data["source"], data["language"]) == ("ai", "gu")


@pytest.mark.parametrize("answer", [
    "not json", "[]", "null", "5",
    *[json.dumps({**GOOD, **bad}) for bad in (
        {"bhk": 4}, {"bhk": "2"}, {"bhk": True}, {"max_price": -1}, {"max_price": 0},
        {"max_price": 4.5}, {"min_price": 5000000}, {"floor_max": -1},
        {"floor_min": 3, "floor_max": 1}, {"facing": "up"}, {"facing": []},
        {"senior_friendly": "yes"},
    )],
    httpx.ReadTimeout("slow"), httpx.ConnectError("offline"), RuntimeError("anything"),
])
def test_bad_ai_answers_use_the_fallback(client, groq, answer):
    groq(answer)
    data = ask(client, "2 bhk")
    assert (data["source"], data["filters"]["bhk"]) == ("fallback", 2)


def test_garbage_from_llm_parse_uses_the_fallback(client, monkeypatch):
    monkeypatch.setattr(ai_service, "AI_API_KEY", KEY)
    for garbage in ("garbage", {"bhk": "many"}, None, 7):
        monkeypatch.setattr(ai_service, "llm_parse", lambda q: garbage)
        assert ask(client, "2 bhk")["source"] == "fallback"


def test_key_never_leaks(client, groq, caplog):
    caplog.set_level(logging.DEBUG)
    groq(json.dumps(GOOD), status=403)
    r = client.post("/api/ai/ask", json={"question": "2 bhk"})
    assert r.json()["source"] == "fallback"
    groq(httpx.ConnectError(f"failed for key {KEY}"))
    r2 = client.post("/api/ai/ask", json={"question": "2 bhk"})
    assert KEY not in r.text + r2.text + caplog.text


KEY_2 = "second-test-key-also-secret"


@pytest.fixture
def two_keys(monkeypatch):
    """Two keys; the first one always fails the given way. Returns the (key, model) calls made."""
    for name, value in [("AI_API_KEY", KEY), ("AI_MODEL", "model-1"),
                        ("AI_API_KEY_FALLBACK", KEY_2), ("AI_MODEL_FALLBACK", "model-2")]:
        monkeypatch.setattr(ai_service, name, value)

    def start(first, second=200):
        calls = []

        def fake_post(url, headers, json, **kwargs):
            key = headers["Authorization"].removeprefix("Bearer ")
            calls.append((key, json["model"]))
            result = first if key == KEY else second
            if isinstance(result, Exception):
                raise result
            body = {"choices": [{"message": {"content": GOOD_TEXT}}]}
            return httpx.Response(result, json=body, request=httpx.Request("POST", url))

        monkeypatch.setattr(ai_service.httpx, "post", fake_post)
        return calls

    return start


GOOD_TEXT = json.dumps(GOOD)
FIRST, SECOND = (KEY, "model-1"), (KEY_2, "model-2")


def test_second_key_is_not_used_while_the_first_works(client, two_keys):
    calls = two_keys(first=200)
    assert ask(client, "2 bhk")["source"] == "ai"
    assert calls == [FIRST]


@pytest.mark.parametrize("refused", [429, 401, 503])
def test_second_key_takes_over_when_the_first_is_refused(client, two_keys, caplog, refused):
    calls = two_keys(first=refused)
    data = ask(client, "2 bhk")
    assert (data["source"], data["filters"]["bhk"]) == ("ai", 1)  # GOOD says 1
    assert calls == [FIRST, SECOND]
    assert str(refused) in caplog.text
    assert KEY not in caplog.text and KEY_2 not in caplog.text


def test_both_keys_refused_uses_the_keyword_parser(client, two_keys, caplog):
    calls = two_keys(first=429, second=429)
    data = ask(client, "2 bhk")
    assert (data["source"], data["filters"]["bhk"]) == ("fallback", 2)
    assert calls == [FIRST, SECOND]
    assert KEY_2 not in caplog.text


def test_timeout_does_not_make_the_buyer_wait_twice(client, two_keys):
    calls = two_keys(first=httpx.ReadTimeout("slow"))
    assert ask(client, "2 bhk")["source"] == "fallback"
    assert calls == [FIRST]


def test_only_the_second_key_is_set(client, two_keys, monkeypatch):
    calls = two_keys(first=200)
    monkeypatch.setattr(ai_service, "AI_API_KEY", "")
    assert ask(client, "2 bhk")["source"] == "ai"
    assert calls == [SECOND]


# ---------- Site visits ----------
def book_visit(client, who, **change):
    body = {"unit_id": 9, "visit_at": SLOT, "visit_needs": ["senior_assistance"], **change}
    return client.post("/api/site-visits", json=body, headers=who)


def check_in(client, who, visit_id, otp):
    return client.post(f"/api/site-visits/{visit_id}/check-in", json={"otp": otp}, headers=who)


def test_book_visit(client, riya):
    r = book_visit(client, riya)
    assert r.status_code == 201
    v = r.json()
    assert re.fullmatch(r"\d{4}", v["otp"])
    assert v == {
        "id": 2, "buyer_id": 1, "buyer_name": "Riya Patel", "unit_id": 9, "unit_no": "A-201",
        "project_id": 1, "project_name": "Aashray Residency",
        "visit_at": SLOT, "visit_needs": ["senior_assistance"], "otp": v["otp"],
        "status": "scheduled", "checked_in_at": None, "otp_skipped": False, "decision": "pending", "decided_at": None,
    }
    r = book_visit(client, riya, visit_at="2099-01-05T17:00:00.000Z", visit_needs=None)
    assert (r.json()["visit_at"], r.json()["visit_needs"]) == ("2099-01-05T17:00:00Z", [])


SLOT_TEXT = "slot must be 10:00, 12:00, 15:00 or 17:00"
FUTURE = "visit_at must be in the future"


@pytest.mark.parametrize("change, status, message", [
    ({"unit_id": 999, "visit_at": None}, 404, "Flat not found"),
    ({"unit_id": None}, 404, "Flat not found"),
    ({"visit_at": "2099-01-05T11:00:00Z"}, 400, SLOT_TEXT),
    ({"visit_at": "2099-01-05T10:30:00Z"}, 400, SLOT_TEXT),
    ({"visit_at": "2020-01-05T11:00:00Z"}, 400, SLOT_TEXT),
    ({"visit_at": "2020-01-05T10:00:00Z"}, 400, FUTURE),
    ({"visit_at": None}, 400, FUTURE),
    ({"visit_at": "tomorrow"}, 400, FUTURE),
    ({"visit_needs": ["spa"]}, 400, "visit_needs has an unknown value"),
])
def test_visit_errors(client, riya, change, status, message):
    assert_error(book_visit(client, riya, **change), status, message)


def test_visit_roles(client, riya, engineer, admin):
    for who in (engineer, admin):
        assert_error(book_visit(client, who), 403, NOT_ALLOWED)
    for who in (riya, engineer):
        assert_error(check_in(client, who, 1, "1234"), 403, NOT_ALLOWED)
    assert_error(client.get("/api/site-visits", headers=engineer), 403, NOT_ALLOWED)
    assert_error(client.get("/api/site-visits"), 401, "Please log in")
    assert_error(client.post("/api/site-visits"), 401, "Please log in")


def test_visit_list_shows_only_own_otps(client, riya, arjun, admin):
    a, b, c = (book_visit(client, who).json() for who in (riya, arjun, riya))

    def visits(who):
        return client.get("/api/site-visits", headers=who).json()["site_visits"]

    assert visits(riya) == [c, a]
    seeded = visits(arjun)[-1]  # Arjun's old visit from the seed
    assert visits(arjun) == [b, seeded]
    assert visits(admin) == [c, b, a, seeded]


def test_check_in(client, riya, admin):
    v = book_visit(client, riya).json()
    wrong = "0000" if v["otp"] != "0000" else "1111"
    for otp in (wrong, "", None, "૧૨૩૪"):
        assert_error(check_in(client, admin, v["id"], otp), 400, "Wrong OTP")
    r = check_in(client, admin, v["id"], v["otp"])
    assert r.status_code == 200
    assert r.json() == {**v, "status": "checked_in", "checked_in_at": r.json()["checked_in_at"]}
    assert r.json()["checked_in_at"].endswith("Z")
    assert_error(check_in(client, admin, v["id"], v["otp"]), 409, "This visit is already checked in")
    assert_error(check_in(client, admin, 99, "1234"), 404, "Visit not found")


# ---------- Admin summary ----------
def test_summary(client, riya, engineer, admin, db):
    def summary(query=""):
        r = client.get(f"/api/admin/summary{query}", headers=admin)
        assert r.status_code == 200
        return r.json()

    paid = db.execute("SELECT amount FROM payment_demands").fetchone()["amount"]
    # Every seeded booking paid 10% of its property cost to Aashray; stamp duty is not our money.
    ten_percent = sum(property_cost(u) // 10 for u in db.execute(
        "SELECT * FROM units WHERE project_id = 1 AND status = 'booked'"))
    collected = ten_percent + paid
    # 5 of 8 floors are built: 24 flats are not, and 3 of those are already booked.
    fresh = {"total_units": 64, "available_units": 33, "under_construction_units": 21,
             "on_hold_units": 0, "booked_units": 10,
             "total_collected": collected, "total_pending": 0, "pending_proofs": 4}
    assert summary() == fresh

    add_visit(db)
    assert client.post("/api/units/9/hold", headers=riya).status_code == 200
    assert summary() == {**fresh, "available_units": 32, "on_hold_units": 1}
    db.execute("UPDATE units SET hold_until = '2020-01-01T00:00:00Z' WHERE id = 9")
    assert summary() == fresh  # expired holds are freed first

    # Booking 3 is Arjun's; one overdue and one due demand are both pending.
    db.execute("INSERT INTO payment_demands (booking_id, milestone_id, amount, due_date, created_at) "
               "VALUES (3, 1, 1000, '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z'), "
               "(3, 3, 500, '2099-01-01T00:00:00Z', '2020-01-01T00:00:00Z')")
    assert summary()["total_pending"] == 1500

    client.post("/api/projects", json=PROJECT, headers=admin)
    assert summary(f"?project_id={NEW_ID}") == {
        "total_units": 90, "available_units": 0, "under_construction_units": 90,
        "on_hold_units": 0, "booked_units": 0,
        "total_collected": 0, "total_pending": 0, "pending_proofs": 6}
    assert summary("?project_id=1")["total_units"] == 64

    for who in (riya, engineer):
        assert_error(client.get("/api/admin/summary", headers=who), 403, NOT_ALLOWED)


def test_summary_counts_unbuilt_floors_as_under_construction(client, admin):
    """3 of 8 floors built, 2 towers, 4 flats per floor: 24 ready and 40 still being built."""
    types = [{"position": p, "bhk": 2, "carpet_area": 780, "super_area": 1090, "base_price": 4500000,
              "parking_charge": 0, "facing": "north", "near_lift": True} for p in (1, 2, 3, 4)]
    body = {**PROJECT, "towers": ["A", "B"], "floors_per_tower": 8, "units_per_floor": 4,
            "built_floors": 3, "unit_types": types}
    assert client.post("/api/projects", json=body, headers=admin).status_code == 201
    data = client.get(f"/api/admin/summary?project_id={NEW_ID}", headers=admin).json()
    assert (data["total_units"], data["available_units"], data["under_construction_units"]) == (64, 24, 40)
