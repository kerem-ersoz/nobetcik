import uuid

from sqlalchemy import ForeignKey, JSON, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, IDMixin, SoftDeleteMixin, TimestampMixin


class Doctor(Base, IDMixin, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "doctors"

    org_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("organizations.id"), index=True
    )
    user_id: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(255))
    email: Mapped[str | None] = mapped_column(String(255))
    phone: Mapped[str | None] = mapped_column(String(50), default=None)
    seniority: Mapped[int] = mapped_column(default=0)
    tags: Mapped[list[str] | None] = mapped_column(JSON, default=None)
    meta: Mapped[dict | None] = mapped_column(JSON, default=None)

    # Relationships
    organization: Mapped["Organization"] = relationship(  # noqa: F821
        back_populates="doctors"
    )
    availability_entries: Mapped[list["Availability"]] = relationship(  # noqa: F821
        back_populates="doctor", cascade="all, delete-orphan"
    )
