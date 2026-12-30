import sqlite3

from fastapi import APIRouter, Depends

from app.db import get_db
from app.errors import api_error

router = APIRouter()


@router.get("/{project_id}")
def get_project(project_id: int, conn: sqlite3.Connection = Depends(get_db)):
    row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
    if row is None:
        api_error(404, "Project not found")
    return {**dict(row), "towers": row["towers"].split(",")}
