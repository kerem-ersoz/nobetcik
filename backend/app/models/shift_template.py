import uuid

from sqlalchemy import Boolean, ForeignKey, JSON, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, IDMixin, TimestampMixin


class ShiftTemplate(Base, IDMixin, TimestampMixin):
    __tablename__ = "shift_templates"

    org_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("organizations.id"), index=True
    )
    name: Mapped[str] = mapped_column(String(100))
    description: Mapped[str | None] = mapped_column(String(500), default=None)
    is_night: Mapped[bool] = mapped_column(Boolean, default=False)
    required_count: Mapped[int] = mapped_column(default=1)
    required_tags: Mapped[list[str] | None] = mapped_column(JSON, default=None)
    config: Mapped[dict | None] = mapped_column(JSON, default=None)

    # Relationships
    organization: Mapped["Organization"] = relationship(  # noqa: F821
        back_populates="shift_templates"
    )
