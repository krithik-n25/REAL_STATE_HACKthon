"""Photo uploads: the same checks for milestone proof, building photos, plans and the logo."""
import time

from fastapi import UploadFile

from app.config import UPLOAD_DIR
from app.errors import api_error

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


def read_photo(photo: UploadFile | None) -> tuple[bytes, str]:
    """(bytes, extension) of a valid photo, or a 400."""
    if photo is None:
        api_error(400, "Photo proof is required")
    data = photo.file.read(MAX_PHOTO_BYTES + 1)
    extension = photo_extension(photo, data)
    if extension is None:
        api_error(400, "Only JPG or PNG photos are allowed")
    if len(data) > MAX_PHOTO_BYTES:
        api_error(400, "Photo must be smaller than 5 MB")
    return data, extension


def save_photo(prefix: str, data: bytes, extension: str) -> str:
    """Write the file and return its URL path. A new name every time, so browsers never show an old one."""
    name = f"{prefix}_{time.time_ns()}.{extension}"
    (UPLOAD_DIR / name).write_bytes(data)
    return f"/uploads/{name}"
