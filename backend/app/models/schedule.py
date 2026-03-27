import uuid
from datetime import date

from sqlalchemy import Boolean, Date, ForeignKey, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, IDMixin, TimestampMixin


class Schedule(Base, IDMixin, TimestampMixin):
    __tablename__ = "schedules"

    org_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("organizations.id"), index=True
    )
    month_start: Mapped[date] = mapped_column(Date)
    status: Mapped[str] = mapped_column(
        String(50), default="draft"
    )  # draft, generating, solving, failed, published

    # Relationships
    assignments: Mapped[list["Assignment"]] = relationship(
        back_populates="schedule", cascade="all, delete-orphan"
    )


class Assignment(Base, IDMixin, TimestampMixin):
    __tablename__ = "assignments"

    org_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("organizations.id"), index=True
    )
    schedule_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("schedules.id"), index=True
    )
    doctor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("doctors.id"), index=True
    )
    shift_template_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("shift_templates.id"), index=True
    )
    date: Mapped[date] = mapped_column(Date)
    is_manual_override: Mapped[bool] = mapped_column(Boolean, default=False)
    doctor_display_name: Mapped[str | None] = mapped_column(String(255), default=None)

    # Relationships
    schedule: Mapped["Schedule"] = relationship(back_populates="assignments")
