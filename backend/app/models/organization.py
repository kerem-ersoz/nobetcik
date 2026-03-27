import uuid

from sqlalchemy import JSON, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, IDMixin, SoftDeleteMixin, TimestampMixin


class Organization(Base, IDMixin, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "organizations"

    name: Mapped[str] = mapped_column(String(255))
    slug: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    settings: Mapped[dict | None] = mapped_column(JSON, default=None)
    meta: Mapped[dict | None] = mapped_column(JSON, default=None)

    # Relationships
    doctors: Mapped[list["Doctor"]] = relationship(  # noqa: F821
        back_populates="organization", lazy="selectin"
    )
    shift_templates: Mapped[list["ShiftTemplate"]] = relationship(  # noqa: F821
        back_populates="organization", lazy="selectin"
    )
