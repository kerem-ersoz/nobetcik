import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, model_validator


class ShiftTemplateCreate(BaseModel):
    name: str
    description: str | None = None
    is_night: bool = False
    required_count: int = 1
    required_tags: list[str] | None = None
    min_seniority: int = 0
    config: dict[str, Any] | None = None


class ShiftTemplateUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    is_night: bool | None = None
    required_count: int | None = None
    required_tags: list[str] | None = None
    min_seniority: int | None = None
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
    min_seniority: int = 0
    config: dict[str, Any] | None = None
    created_at: datetime

    @model_validator(mode="before")
    @classmethod
    def extract_min_seniority(cls, data: Any) -> Any:
        """Pull min_seniority from config JSONB if not set directly."""
        if hasattr(data, "__dict__"):  # ORM model
            cfg = getattr(data, "config", None) or {}
            return {**{k: getattr(data, k) for k in data.__class__.__table__.columns.keys()}, "min_seniority": cfg.get("min_seniority", 0)}
        if isinstance(data, dict):
            cfg = data.get("config") or {}
            data.setdefault("min_seniority", cfg.get("min_seniority", 0))
        return data
