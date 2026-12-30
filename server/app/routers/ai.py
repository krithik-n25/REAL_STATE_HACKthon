import sqlite3

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.ai_service import build_reply, understand
from app.db import get_db
from app.errors import api_error
from app.routers.units import SearchFilters, search_unit_ids

router = APIRouter()

MAX_QUESTION = 300


class AskBody(BaseModel):
    question: str | None = None
    project_id: int | None = None  # default 1


@router.post("/ask")
def ask(body: AskBody, conn: sqlite3.Connection = Depends(get_db)):
    question = (body.question or "").strip()
    if not question:
        api_error(400, "question is required")
    if len(question) > MAX_QUESTION:
        api_error(400, "question is too long (max 300 characters)")

    found, language, source = understand(question)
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
