import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class OrgCreate(BaseModel):
    name: str
    slug: str


class OrgUpdate(BaseModel):
    name: str | None = None
    settings: dict[str, Any] | None = None


class OrgRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    name: str
    slug: str
    settings: dict[str, Any] | None = None
    meta: dict[str, Any] | None = None
    created_at: datetime
