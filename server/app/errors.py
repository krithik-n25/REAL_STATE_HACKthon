from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import ALLOWED_ORIGINS


def api_error(status: int, message: str):
    raise HTTPException(status_code=status, detail=message)


async def http_error_handler(request: Request, exc: StarletteHTTPException):
    return JSONResponse({"error": str(exc.detail)}, status_code=exc.status_code, headers=exc.headers)


async def validation_error_handler(request: Request, exc: RequestValidationError):
    first = exc.errors()[0]
    # loc looks like ("body", "email") or ("path", "unit_id"); the last text part is the field.
    names = [part for part in first["loc"][1:] if isinstance(part, str)]
    field = names[-1] if names and first["type"] != "json_invalid" else "body"
    return JSONResponse({"error": f"{field}: {first['msg']}"}, status_code=400)


async def server_error_handler(request: Request, exc: Exception):
    # Starlette re-raises after this response, so uvicorn logs the full traceback.
    # It also runs outside CORSMiddleware, so add the header here; otherwise the
    # browser would report a 500 as a CORS error.
    headers = {}
    origin = request.headers.get("origin")
    if origin in ALLOWED_ORIGINS:
        headers = {"Access-Control-Allow-Origin": origin, "Vary": "Origin"}
    return JSONResponse(
        {"error": "Something went wrong on the server"}, status_code=500, headers=headers
    )


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(StarletteHTTPException, http_error_handler)
    app.add_exception_handler(RequestValidationError, validation_error_handler)
    app.add_exception_handler(Exception, server_error_handler)
