import uuid

from sqlalchemy import ForeignKey, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, IDMixin, TimestampMixin


class Invitation(Base, IDMixin, TimestampMixin):
    __tablename__ = "invitations"

    org_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("organizations.id"), index=True
    )
    email: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(50))  # admin, scheduler, doctor
    status: Mapped[str] = mapped_column(
        String(50), default="pending"
    )  # pending, accepted, expired
    invited_by: Mapped[str] = mapped_column(String(255))  # user sub from JWT
    b2c_user_id: Mapped[str | None] = mapped_column(String(255), default=None)
