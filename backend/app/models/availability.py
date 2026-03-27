import uuid
from datetime import date

from sqlalchemy import Date, ForeignKey, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, IDMixin, TimestampMixin


class Availability(Base, IDMixin, TimestampMixin):
    __tablename__ = "availability"

    org_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("organizations.id"), index=True
    )
    doctor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("doctors.id"), index=True
    )
    date: Mapped[date] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(50), default="blocked")
    reason: Mapped[str | None] = mapped_column(String(255), default=None)

    # Relationships
    doctor: Mapped["Doctor"] = relationship(  # noqa: F821
        back_populates="availability_entries"
    )
