from contextlib import asynccontextmanager
from collections.abc import AsyncGenerator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.middleware.audit import AuditLogMiddleware
from app.middleware.logging import setup_logging


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    setup_logging()
    yield


app = FastAPI(
    title="Nobetçik API",
    version="0.1.0",
    lifespan=lifespan,
    docs_url="/api/docs" if settings.app_env == "development" else None,
    redoc_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "https://nobetcik.com"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(AuditLogMiddleware)

# Routers
from app.routers import (  # noqa: E402
    availability,
    compliance,
    doctors,
    export,
    health,
    holidays,
    invitations,
    notifications,
    organizations,
    schedules,
    shift_templates,
)

app.include_router(health.router)
app.include_router(organizations.router)
app.include_router(doctors.router)
app.include_router(invitations.router)
app.include_router(shift_templates.router)
app.include_router(availability.router)
app.include_router(holidays.router)
app.include_router(schedules.router)
app.include_router(compliance.router)
app.include_router(export.router)
app.include_router(notifications.router)
