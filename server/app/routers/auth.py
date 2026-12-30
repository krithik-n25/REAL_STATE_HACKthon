import sqlite3

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.db import get_db
from app.errors import api_error
from app.security import (
    create_token,
    get_current_user,
    hash_password,
    user_to_json,
    verify_password,
)

router = APIRouter()

# Checked when the email is unknown, so both failures take the same time
# and nobody can find valid emails by timing the login.
_DUMMY_HASH = hash_password("no-such-user")

ROLES = ("buyer", "site_engineer", "admin")


class LoginBody(BaseModel):
    # Optional so a missing field gives our error text.
    email: str | None = None
    password: str | None = None
    role: str | None = None  # which login door was used


@router.post("/login")
def login(body: LoginBody, conn: sqlite3.Connection = Depends(get_db)):
    email = (body.email or "").strip().lower()
    if not email or not body.password:
        api_error(400, "Email and password are required")
    role = (body.role or "").strip()
    if not role:
        api_error(400, "Choose your role to log in")
    if role not in ROLES:
        api_error(400, "role must be buyer, site_engineer or admin")

    row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    password_ok = verify_password(body.password, row["password_hash"] if row else _DUMMY_HASH)
    # One message for every failure: never reveal which part was wrong.
    if row is None or not password_ok or row["role"] != role:
        api_error(401, "Wrong email, password or role")
    return {"token": create_token(row), "user": user_to_json(row)}


@router.get("/me")
def me(user: dict = Depends(get_current_user)):
    return {"user": user}
