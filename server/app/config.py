import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent  # server/
load_dotenv(BASE_DIR / ".env")

DB_PATH = Path(os.getenv("AASHRAY_DB") or BASE_DIR / "aashray.db")
UPLOAD_DIR = BASE_DIR / "uploads"
SEED_PHOTO_DIR = BASE_DIR / "seed_photos"

JWT_SECRET = os.getenv("JWT_SECRET", "change-me-aashray")
AI_API_KEY = os.getenv("AI_API_KEY", "")
AI_MODEL = os.getenv("AI_MODEL", "")
# Used when the first key is refused, for example when its limit is reached
AI_API_KEY_FALLBACK = os.getenv("AI_API_KEY_FALLBACK", "")
AI_MODEL_FALLBACK = os.getenv("AI_MODEL_FALLBACK", "")

# Demo rates
GST_PERCENT = 5
STAMP_DUTY_PERCENT = 4.9
REGISTRATION_PERCENT = 1

HOLD_MINUTES = 15
TOKEN_MAX_PERCENT = 10
JWT_HOURS = 8

ALLOWED_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"]
