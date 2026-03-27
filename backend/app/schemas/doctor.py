import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class DoctorCreate(BaseModel):
    name: str
    email: str | None = None
    phone: str | None = None
    seniority: int = 0
    tags: list[str] | None = None


class DoctorUpdate(BaseModel):
    name: str | None = None
    phone: str | None = None
    seniority: int | None = None
    tags: list[str] | None = None
    meta: dict[str, Any] | None = None


class DoctorRead(BaseModel):
    """Full doctor data — for admin/scheduler."""

    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    org_id: uuid.UUID
    name: str
    email: str | None = None
    phone: str | None = None
    seniority: int
    tags: list[str] | None = None
    meta: dict[str, Any] | None = None
    created_at: datetime


class DoctorPublicRead(BaseModel):
    """Limited data — for doctor role viewing co-workers."""

    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    name: str
    seniority: int
    tags: list[str] | None = None
