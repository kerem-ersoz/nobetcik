import uuid

from sqlalchemy import ForeignKey, Integer, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, IDMixin, TimestampMixin


class ScheduleHistory(Base, IDMixin, TimestampMixin):
    __tablename__ = "schedule_history"

    org_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("organizations.id"), index=True
    )
    doctor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("doctors.id"), index=True
    )
    schedule_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("schedules.id"), index=True
    )
    period: Mapped[str] = mapped_column(String(7))  # "2026-03"
    total_shifts: Mapped[int] = mapped_column(Integer, default=0)
    weekend_shifts: Mapped[int] = mapped_column(Integer, default=0)
    night_shifts: Mapped[int] = mapped_column(Integer, default=0)
    holiday_shifts: Mapped[int] = mapped_column(Integer, default=0)
