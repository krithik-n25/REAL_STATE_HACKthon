import sqlite3
import time

from fastapi import APIRouter, Depends, File, UploadFile

from app.config import UPLOAD_DIR
from app.db import get_db, now_iso, transaction
from app.errors import api_error
from app.photos import read_photo
from app.security import require_role
from app.serializers import milestone_to_json

router = APIRouter()

MILESTONE_SQL = (
    "SELECT m.*, e.name AS verified_by FROM milestones m LEFT JOIN users e ON e.id = m.completed_by "
)


@router.get("")
def list_milestones(project_id: int = 1, conn: sqlite3.Connection = Depends(get_db)):
    rows = conn.execute(
        MILESTONE_SQL + "WHERE m.project_id = ? ORDER BY m.seq", (project_id,)
    ).fetchall()
    return {"milestones": [milestone_to_json(r) for r in rows]}


@router.post("/{milestone_id}/proof")
def upload_proof(
    milestone_id: int,
    photo: UploadFile | None = File(None),
    user: dict = Depends(require_role("site_engineer")),
    conn: sqlite3.Connection = Depends(get_db),
):
    data, extension = read_photo(photo)
    path = UPLOAD_DIR / f"m{milestone_id}_{int(time.time())}.{extension}"
    with transaction(conn):
        row = conn.execute("SELECT * FROM milestones WHERE id = ?", (milestone_id,)).fetchone()
        if row is None:
            api_error(404, "Milestone not found")
        if row["status"] == "done":
            api_error(409, "This milestone is already done")
        path.write_bytes(data)
        conn.execute(
            "UPDATE milestones SET status = 'done', proof_url = ?, completed_by = ?, "
            "completed_at = ? WHERE id = ?",
            (f"/uploads/{path.name}", user["id"], now_iso(), milestone_id),
        )
        row = conn.execute(MILESTONE_SQL + "WHERE m.id = ?", (milestone_id,)).fetchone()
    return milestone_to_json(row)
