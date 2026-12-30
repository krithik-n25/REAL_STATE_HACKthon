import hashlib
import hmac
import os
import sqlite3
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, Header

from app.config import JWT_HOURS, JWT_SECRET
from app.db import get_db
from app.errors import api_error

ITERATIONS = 100_000
ALGORITHM = "HS256"


# ---------- Passwords ----------
def hash_password(pw: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, ITERATIONS)
    return f"pbkdf2_sha256${ITERATIONS}${salt.hex()}${digest.hex()}"


def verify_password(pw: str, stored: str) -> bool:
    try:
        _, iterations, salt_hex, hash_hex = stored.split("$")
        digest = hashlib.pbkdf2_hmac(
            "sha256", pw.encode(), bytes.fromhex(salt_hex), int(iterations)
        )
        return hmac.compare_digest(digest, bytes.fromhex(hash_hex))
    except ValueError:
        return False


# ---------- JWT ----------
def create_token(user) -> str:
    payload = {
        "user_id": user["id"],
        "role": user["role"],
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_HOURS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=ALGORITHM)


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(
            token, JWT_SECRET, algorithms=[ALGORITHM], options={"require": ["exp", "user_id"]}
        )
    except jwt.ExpiredSignatureError:
        api_error(401, "Your session has expired. Please log in again")
    except jwt.PyJWTError:
        api_error(401, "Please log in")


def user_to_json(row) -> dict:
    """The contract's User shape. Never includes password_hash."""
    return {"id": row["id"], "name": row["name"], "email": row["email"], "role": row["role"]}


# ---------- Route dependencies ----------
def get_current_user(
    authorization: str | None = Header(None), conn: sqlite3.Connection = Depends(get_db)
) -> dict:
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        api_error(401, "Please log in")
    payload = decode_token(token.strip())
    row = conn.execute("SELECT * FROM users WHERE id = ?", (payload["user_id"],)).fetchone()
    if row is None:
        api_error(401, "Please log in")
    return user_to_json(row)


def require_role(*roles: str):
    """Usage: user = Depends(require_role("admin"))"""

    def check(user: dict = Depends(get_current_user)) -> dict:
        if user["role"] not in roles:
            api_error(403, "You are not allowed to do this")
        return user

    return check
