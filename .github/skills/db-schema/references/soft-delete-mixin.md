# Soft Delete Mixin

SQLAlchemy mixin that adds soft delete behavior to models.

## Mixin Definition

```python
from datetime import datetime
from sqlalchemy import DateTime
from sqlalchemy.orm import Mapped, mapped_column


class SoftDeleteMixin:
    """Mixin for soft-deletable models. Adds deleted_at timestamp."""

    deleted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        default=None,
        index=True,
    )

    @property
    def is_deleted(self) -> bool:
        return self.deleted_at is not None
```

## Usage in Models

```python
class Doctor(Base, SoftDeleteMixin):
    __tablename__ = "doctors"
    # ... other columns
```

## Querying (Exclude Soft-Deleted by Default)

Add a class-level `where` clause or use a custom query helper:

```python
from sqlalchemy import select

# Always filter out soft-deleted records in normal queries
stmt = select(Doctor).where(Doctor.deleted_at.is_(None))

# To include soft-deleted records (e.g., for admin/compliance views)
stmt = select(Doctor)  # No filter
```

## Performing a Soft Delete

```python
async def soft_delete_doctor(session: AsyncSession, doctor_id: uuid.UUID) -> None:
    doctor = await session.get(Doctor, doctor_id)
    if doctor:
        doctor.deleted_at = datetime.now(UTC)
        await session.commit()
```

## Applied To

- `doctors` — medical scheduling history must be preserved
- `organizations` — prevent accidental data loss

## Not Applied To

- `audit_logs` — append-only, never deleted
- `assignments` — historical record, never deleted (anonymized via right-to-erasure)
- `availability`, `shift_templates` — can be hard-deleted (no historical significance)
