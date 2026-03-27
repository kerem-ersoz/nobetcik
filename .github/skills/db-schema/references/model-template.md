# Model Template

Base SQLAlchemy model pattern for the Nobetçik project.

## Base Model

```python
import uuid
from datetime import datetime, UTC
from sqlalchemy import DateTime, Uuid, text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class TimestampMixin:
    """Adds created_at and updated_at to any model."""

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        server_default=text("now()"),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        server_default=text("now()"),
        onupdate=lambda: datetime.now(UTC),
    )
```

## Tenant-Scoped Model Example

```python
import uuid
from sqlalchemy import ForeignKey, JSON, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship


class Doctor(Base, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "doctors"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid, primary_key=True, default=uuid.uuid4
    )
    org_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("organizations.id"), index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id"), unique=True
    )
    name: Mapped[str] = mapped_column(String(255))
    email: Mapped[str] = mapped_column(String(255))
    phone: Mapped[str | None] = mapped_column(String(50), default=None)
    seniority: Mapped[int] = mapped_column(default=0)
    meta: Mapped[dict | None] = mapped_column(JSON, default=None)

    # Relationships
    organization: Mapped["Organization"] = relationship(back_populates="doctors")
    tags: Mapped[list["DoctorTag"]] = relationship(back_populates="doctor")
    availability: Mapped[list["Availability"]] = relationship(back_populates="doctor")
```

## Checklist for New Models

1. Inherits from `Base`
2. Includes `TimestampMixin`
3. Includes `SoftDeleteMixin` if applicable (doctors, organizations)
4. Has `id` as UUID primary key with `default=uuid.uuid4`
5. Has `org_id` FK to organizations (if tenant-scoped)
6. Has `meta` JSONB column (if extensible)
7. Uses `Mapped[]` and `mapped_column()` (SQLAlchemy 2.0 style)
8. All string columns have explicit max length
9. Relationships use `back_populates`
