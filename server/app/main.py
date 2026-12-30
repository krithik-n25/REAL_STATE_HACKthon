from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import ALLOWED_ORIGINS, UPLOAD_DIR
from app.errors import register_error_handlers
from app.routers import (
    admin,
    ai,
    auth,
    bookings,
    company,
    floor_plans,
    health,
    milestones,
    payment_demands,
    projects,
    site_visits,
    units,
)

app = FastAPI(title="Aashray API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
    allow_credentials=False,
)
register_error_handlers(app)

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")

app.include_router(health.router, prefix="/api", tags=["health"])
app.include_router(projects.router, prefix="/api/projects", tags=["projects"])
app.include_router(floor_plans.router, prefix="/api/projects", tags=["floor-plans"])
app.include_router(company.router, prefix="/api/company", tags=["company"])
app.include_router(units.router, prefix="/api/units", tags=["units"])
app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(bookings.router, prefix="/api/bookings", tags=["bookings"])
app.include_router(milestones.router, prefix="/api/milestones", tags=["milestones"])
app.include_router(payment_demands.router, prefix="/api/payment-demands", tags=["payment-demands"])
app.include_router(ai.router, prefix="/api/ai", tags=["ai"])
app.include_router(site_visits.router, prefix="/api/site-visits", tags=["site-visits"])
app.include_router(admin.router, prefix="/api/admin", tags=["admin"])
