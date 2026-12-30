import sqlite3
from typing import Annotated

from fastapi import APIRouter, Depends, File, UploadFile
from pydantic import BaseModel, Field

from app.db import get_db
from app.errors import api_error
from app.photos import read_photo, save_photo
from app.security import require_role

router = APIRouter()


class CompanyUpdate(BaseModel):
    name: str | None = None
    tagline: str | None = None
    about: str | None = None
    headquarters: str | None = None
    founded_year: Annotated[int, Field(ge=1800, le=2100)] | None = None


def load_company(conn: sqlite3.Connection) -> dict:
    """Aashray is one company, so there is exactly one row."""
    row = conn.execute("SELECT * FROM companies ORDER BY id LIMIT 1").fetchone()
    if row is None:
        api_error(404, "Company not found")
    return dict(row)


@router.get("")
def get_company(conn: sqlite3.Connection = Depends(get_db)):
    return load_company(conn)


@router.put("")
def update_company(
    body: CompanyUpdate,
    user: dict = Depends(require_role("admin")),
    conn: sqlite3.Connection = Depends(get_db),
):
    def clean(text: str | None) -> str | None:
        return (text or "").strip() or None

    if clean(body.name) is None:
        api_error(400, "name is required")
    company = load_company(conn)
    conn.execute(
        "UPDATE companies SET name = ?, tagline = ?, about = ?, headquarters = ?, founded_year = ? "
        "WHERE id = ?",
        (
            clean(body.name), clean(body.tagline), clean(body.about), clean(body.headquarters),
            body.founded_year, company["id"],
        ),
    )
    return load_company(conn)


@router.post("/logo")
def upload_logo(
    photo: UploadFile | None = File(None),
    user: dict = Depends(require_role("admin")),
    conn: sqlite3.Connection = Depends(get_db),
):
    data, extension = read_photo(photo)
    company = load_company(conn)
    url = save_photo("logo", data, extension)
    conn.execute("UPDATE companies SET logo_url = ? WHERE id = ?", (url, company["id"]))
    return load_company(conn)
