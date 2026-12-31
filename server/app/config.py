import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent  # server/
load_dotenv(BASE_DIR / ".env")

DB_PATH = Path(os.getenv("AASHRAY_DB") or BASE_DIR / "aashray.db")
UPLOAD_DIR = Path(os.getenv("AASHRAY_UPLOADS") or BASE_DIR / "uploads")
SEED_PHOTO_DIR = BASE_DIR / "seed_photos"

JWT_SECRET = os.getenv("JWT_SECRET", "change-me-aashray")
AI_API_KEY = os.getenv("AI_API_KEY", "")
AI_MODEL = os.getenv("AI_MODEL", "")
# Used when the first key is refused, for example when its limit is reached
AI_API_KEY_FALLBACK = os.getenv("AI_API_KEY_FALLBACK", "")
AI_MODEL_FALLBACK = os.getenv("AI_MODEL_FALLBACK", "")
# Voice (Sarvam AI). SARAVAM_API_KEY is an earlier spelling that is still in some .env files.
SARVAM_API_KEY = os.getenv("SARVAM_API_KEY") or os.getenv("SARAVAM_API_KEY", "")

# Demo rates
GST_PERCENT = 5
STAMP_DUTY_PERCENT = 4.9
REGISTRATION_PERCENT = 1

HOLD_MINUTES = 15

# Phase 5-B: the real buying flow
BOOKING_TOKEN = 51_000          # fixed, refundable
TOKEN_REFUND_DAYS = 15          # full refund if cancelled in time and before the agreement
RERA_MAX_BEFORE_AGREEMENT = 10  # % of the property cost
# RBI loan-to-value: (loan up to, max % of the property cost). The LOAN amount picks the slab.
LTV_SLABS = [(3_000_000, 90), (7_500_000, 80), (None, 75)]
JWT_HOURS = 8

ALLOWED_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"]
