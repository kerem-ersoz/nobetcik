import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr


class InvitationCreate(BaseModel):
    email: str
    role: str  # admin, scheduler, doctor


class InvitationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    org_id: uuid.UUID
    email: str
    role: str
    status: str
    invited_by: str
    created_at: datetime


class ConsentCreate(BaseModel):
    consent_type: str = "data_processing"


class ConsentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    doctor_id: uuid.UUID
    consent_type: str
    consent_version: str
    granted: bool
    created_at: datetime
