---
name: db-schema
description: "Database schema design, SQLAlchemy models, Alembic migrations, and PostgreSQL RLS policies. Use when creating or modifying tables, adding columns, writing migrations, setting up row-level security, implementing soft deletes, or working with JSONB meta columns."
---

# Database Schema Skill

## When to Use

- Creating new database tables or models
- Modifying existing schema (adding columns, indexes, constraints)
- Writing Alembic migrations
- Setting up or modifying RLS policies for tenant isolation
- Implementing soft deletes on a model
- Adding JSONB meta columns for schema flexibility

## Procedure

### Creating a New Tenant-Scoped Table

1. Create the SQLAlchemy model in `backend/app/models/` following the [model template](./references/model-template.md)
2. Add `org_id` column with FK to organizations
3. Include `SoftDeleteMixin` if the table needs soft deletes — see [soft delete pattern](./references/soft-delete-mixin.md)
4. Add `meta: Mapped[dict | None]` JSONB column if the table needs extensibility — see [JSONB meta pattern](./references/jsonb-meta-pattern.md)
5. Generate Alembic migration: `alembic revision --autogenerate -m "add_<table_name>"`
6. Add RLS policy in the migration — see [RLS policy template](./references/rls-policy.md)
7. Test: `alembic upgrade head && alembic downgrade -1 && alembic upgrade head`

### Adding a Column to an Existing Table

1. Add the column to the SQLAlchemy model
2. Generate migration: `alembic revision --autogenerate -m "add_<column>_to_<table>"`
3. Verify the auto-generated migration is correct (check `upgrade` and `downgrade`)
4. If the column is NOT NULL, provide a server default or backfill in the migration

### Modifying RLS Policies

1. Review the current policy in the migration history
2. Create a new migration that drops the old policy and creates the updated one
3. Never modify an existing migration file

## Reference Files

- [RLS Policy Template](./references/rls-policy.md) — SQL template for tenant isolation policies
- [Soft Delete Mixin](./references/soft-delete-mixin.md) — SQLAlchemy mixin for soft delete behavior
- [JSONB Meta Pattern](./references/jsonb-meta-pattern.md) — Extensible JSONB column pattern
- [Model Template](./references/model-template.md) — Base SQLAlchemy model with common columns
