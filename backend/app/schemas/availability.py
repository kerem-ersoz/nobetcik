import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict


class AvailabilityCreate(BaseModel):
    date: date
    status: str = "blocked"
    reason: str | None = None


class AvailabilityBulkCreate(BaseModel):
    entries: list[AvailabilityCreate]


class AvailabilityRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    doctor_id: uuid.UUID
    date: date
    status: str
    reason: str | None = None
    created_at: datetime


class HolidayCreate(BaseModel):
    date: date
    name: str
    description: str | None = None


class HolidayRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    org_id: uuid.UUID
    date: date
    name: str
    description: str | None = None
    created_at: datetime
