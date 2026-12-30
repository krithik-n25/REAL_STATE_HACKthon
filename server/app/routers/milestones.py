import sqlite3
import time

from fastapi import APIRouter, Depends, File, UploadFile

from app.config import UPLOAD_DIR
from app.db import get_db, now_iso, transaction
from app.errors import api_error
from app.security import require_role
from app.serializers import milestone_to_json

router = APIRouter()

MAX_PHOTO_BYTES = 5 * 1024 * 1024
PHOTO_TYPES = ("image/jpeg", "image/png")
PHOTO_EXTENSIONS = (".jpg", ".jpeg", ".png")


def photo_extension(photo: UploadFile, data: bytes) -> str | None:
    """"jpg" or "png", or None when this is not a photo we accept."""
    named_like_photo = (photo.filename or "").lower().endswith(PHOTO_EXTENSIONS)
    if photo.content_type not in PHOTO_TYPES and not named_like_photo:
        return None
    # Name and type are chosen by the sender, so the first bytes of the file decide.
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    return None


@router.get("")
def list_milestones(project_id: int = 1, conn: sqlite3.Connection = Depends(get_db)):
    rows = conn.execute(
        "SELECT * FROM milestones WHERE project_id = ? ORDER BY seq", (project_id,)
    ).fetchall()
    return {"milestones": [milestone_to_json(r) for r in rows]}


@router.post("/{milestone_id}/proof")
def upload_proof(
    milestone_id: int,
    photo: UploadFile | None = File(None),
    user: dict = Depends(require_role("site_engineer")),
    conn: sqlite3.Connection = Depends(get_db),
):
    if photo is None:
        api_error(400, "Photo proof is required")
    data = photo.file.read(MAX_PHOTO_BYTES + 1)
    extension = photo_extension(photo, data)
    if extension is None:
        api_error(400, "Only JPG or PNG photos are allowed")
    if len(data) > MAX_PHOTO_BYTES:
        api_error(400, "Photo must be smaller than 5 MB")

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
        row = conn.execute("SELECT * FROM milestones WHERE id = ?", (milestone_id,)).fetchone()
    return milestone_to_json(row)
