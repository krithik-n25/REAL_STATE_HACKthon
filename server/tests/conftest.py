import os
import tempfile
from pathlib import Path

# Must happen BEFORE the app is imported, so tests never touch aashray.db.
_tmp = tempfile.TemporaryDirectory(prefix="aashray_test_")
os.environ["AASHRAY_DB"] = str(Path(_tmp.name) / "test.db")

import pytest
from fastapi.testclient import TestClient

from app.db import get_conn
from app.main import app
from app.seed import seed


@pytest.fixture
def client():
    """Fresh seed data for every test."""
    seed()
    with TestClient(app, raise_server_exceptions=False) as c:
        yield c


@pytest.fixture
def db(client):
    conn = get_conn()
    yield conn
    conn.close()
