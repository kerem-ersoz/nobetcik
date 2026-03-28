import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict


class ScheduleRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    org_id: uuid.UUID
    month_start: date
    status: str
    created_at: datetime


class AssignmentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    schedule_id: uuid.UUID
    doctor_id: uuid.UUID
    shift_template_id: uuid.UUID
    date: date
    is_manual_override: bool
    doctor_display_name: str | None = None


class ScheduleGenerateRequest(BaseModel):
    month_start: date


class AssignmentCreate(BaseModel):
    schedule_id: uuid.UUID
    doctor_id: uuid.UUID
    shift_template_id: uuid.UUID
    date: date


class AssignmentUpdate(BaseModel):
    doctor_id: uuid.UUID | None = None
    shift_template_id: uuid.UUID | None = None


class ScheduleGenerateResponse(BaseModel):
    schedule: ScheduleRead
    progress_url: str


class ScheduleReoptimizeRequest(BaseModel):
    locked_assignments: list[uuid.UUID]  # assignment IDs to lock
