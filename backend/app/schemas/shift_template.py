import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class ShiftTemplateCreate(BaseModel):
    name: str
    description: str | None = None
    is_night: bool = False
    required_count: int = 1
    required_tags: list[str] | None = None
    config: dict[str, Any] | None = None


class ShiftTemplateUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    is_night: bool | None = None
    required_count: int | None = None
    required_tags: list[str] | None = None
    config: dict[str, Any] | None = None


class ShiftTemplateRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    org_id: uuid.UUID
    name: str
    description: str | None = None
    is_night: bool
    required_count: int
    required_tags: list[str] | None = None
    config: dict[str, Any] | None = None
    created_at: datetime
