import sqlite3
from typing import Literal

from fastapi import APIRouter, Depends, File, UploadFile
from pydantic import BaseModel

from app import speech_service
from app.ai_service import build_reply, understand
from app.db import get_db
from app.errors import api_error
from app.routers.units import SearchFilters, search_unit_ids

router = APIRouter()

MAX_QUESTION = 300
MAX_SPOKEN_TEXT = 500  # longer than any reply we build
MAX_AUDIO_BYTES = 5 * 1024 * 1024

Language = Literal["en", "hi", "gu"]


class AskBody(BaseModel):
    question: str | None = None
    project_id: int | None = None  # default 1
    language: Language | None = None  # what the buyer spoke; None = typed, so we detect it


class SpeakBody(BaseModel):
    text: str | None = None
    language: Language = "en"


@router.post("/ask")
def ask(body: AskBody, conn: sqlite3.Connection = Depends(get_db)):
    question = (body.question or "").strip()
    if not question:
        api_error(400, "question is required")
    if len(question) > MAX_QUESTION:
        api_error(400, "question is too long (max 300 characters)")

    found, language, source = understand(question)
    language = body.language or language
    project_id = 1 if body.project_id is None else body.project_id
    filters = SearchFilters(**found, project_id=project_id)
    ids = search_unit_ids(conn, filters)  # the SAME search the filter panel uses
    rows = conn.execute("SELECT * FROM units WHERE project_id = ?", (project_id,)).fetchall()
    by_id = {r["id"]: r for r in rows}
    return {
        "question": question,
        "language": language,
        "filters": filters.model_dump(),
        "unit_ids": ids,
        "count": len(ids),
        "reply": build_reply(language, [by_id[i] for i in ids]),
        "source": source,
    }


@router.post("/transcribe")
def transcribe(audio: UploadFile | None = File(None)):
    if audio is None:
        api_error(400, "audio is required")
    audio_type = (audio.content_type or "").split(";")[0].strip().lower()  # "audio/webm;codecs=opus"
    if audio_type not in speech_service.AUDIO_TYPES:
        api_error(400, "Only WebM, OGG or MP4 audio is allowed")
    data = audio.file.read(MAX_AUDIO_BYTES + 1)
    if len(data) > MAX_AUDIO_BYTES:
        api_error(400, "Audio must be smaller than 5 MB")
    if not data:
        api_error(400, "No speech was heard. Please try again")
    try:
        text, language = speech_service.transcribe(data, audio_type)
    except speech_service.SpeechError:
        api_error(503, "Voice input is not available right now. Please type your question")
    if not text:
        api_error(400, "No speech was heard. Please try again")
    return {"text": text, "language": language}


@router.post("/speak")
def speak(body: SpeakBody):
    text = (body.text or "").strip()
    if not text:
        api_error(400, "text is required")
    if len(text) > MAX_SPOKEN_TEXT:
        api_error(400, "text is too long (max 500 characters)")
    try:
        audio = speech_service.speak(text, body.language)
    except speech_service.SpeechError:
        api_error(503, "The Aashray voice is not available right now")
    return {"audio": audio, "mime": "audio/mpeg"}
