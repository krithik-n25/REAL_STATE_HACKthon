import os
import shutil
import tempfile
from pathlib import Path

# Must happen BEFORE the app is imported, so tests never touch aashray.db or the real photos.
_tmp = tempfile.TemporaryDirectory(prefix="aashray_test_")
os.environ["AASHRAY_DB"] = str(Path(_tmp.name) / "test.db")
os.environ["AASHRAY_UPLOADS"] = str(Path(_tmp.name) / "uploads")

import pytest
from fastapi.testclient import TestClient

from app.config import DB_PATH
from app.db import get_conn
from app.main import app
from app.seed import seed


@pytest.fixture(scope="session")
def seeded_db():
    """The seed runs once; each test then gets its own copy (hashing passwords is slow)."""
    seed()
    return Path(shutil.copy(DB_PATH, Path(_tmp.name) / "seeded.db"))


@pytest.fixture
def client(seeded_db):
    """Fresh seed data for every test."""
    shutil.copy(seeded_db, DB_PATH)
    with TestClient(app, raise_server_exceptions=False) as c:
        yield c


def add_visit(conn, buyer_id=1, unit_id=9):
    """A verified visit with a "yes", so this buyer may book in that building."""
    conn.execute(
        "INSERT INTO site_visits (buyer_id, unit_id, visit_at, otp, status, checked_in_at, created_at, "
        "decision, decided_at) VALUES (?, ?, '2026-12-01T10:00:00Z', '1111', 'checked_in', "
        "'2026-12-01T10:00:00Z', '2026-12-01T09:00:00Z', 'interested', '2026-12-01T11:00:00Z')",
        (buyer_id, unit_id))


@pytest.fixture
def db(client):
    conn = get_conn()
    yield conn
    conn.close()
