import os
import shutil
import tempfile
from pathlib import Path

# Must happen BEFORE the app is imported, so tests never touch aashray.db.
_tmp = tempfile.TemporaryDirectory(prefix="aashray_test_")
os.environ["AASHRAY_DB"] = str(Path(_tmp.name) / "test.db")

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


@pytest.fixture
def db(client):
    conn = get_conn()
    yield conn
    conn.close()
