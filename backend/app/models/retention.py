import uuid

from sqlalchemy import ForeignKey, Integer, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, IDMixin, TimestampMixin


class DataRetentionPolicy(Base, IDMixin, TimestampMixin):
    __tablename__ = "data_retention_policies"

    org_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("organizations.id"), unique=True, index=True
    )
    retention_days: Mapped[int] = mapped_column(Integer, default=365)
    description: Mapped[str | None] = mapped_column(String(500), default=None)
