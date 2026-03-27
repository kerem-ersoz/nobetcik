# JSONB Meta Column Pattern

Extensible JSONB column for storing experimental or rarely-queried fields without schema migrations.

## Column Definition

```python
from sqlalchemy import JSON
from sqlalchemy.orm import Mapped, mapped_column


class Doctor(Base):
    # ... typed columns for stable fields ...

    meta: Mapped[dict | None] = mapped_column(
        JSON,
        default=None,
        server_default=None,
        comment="Extensible metadata. Promote to real columns when stable.",
    )
```

## Pydantic Schema

```python
from pydantic import BaseModel, ConfigDict
from typing import Any


class DoctorRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    name: str
    # ... typed fields ...
    meta: dict[str, Any] | None = None
```

## When to Use Meta vs Real Columns

| Use meta | Use a real column |
|---|---|
| Field is experimental, may be removed | Field is stable and permanent |
| Field is not used in WHERE clauses or JOINs | Field is queried, filtered, or joined on |
| Field varies by tenant (custom attributes) | Field is universal across all tenants |
| During prototyping, before schema stabilizes | After the schema stabilizes |

## Promotion Process

When a meta field stabilizes:
1. Add a real column to the model
2. Write a migration that: adds the column → backfills from `meta->>'field_name'` → removes the key from meta
3. Update application code to use the real column

## Tables with Meta Columns

- `doctors.meta` — custom attributes per tenant (e.g., badge number, department)
- `shift_templates.config` — shift-specific settings (e.g., minimum seniority, special requirements)
- `organizations.settings` — org-level configuration (e.g., scheduling preferences, notification settings)
