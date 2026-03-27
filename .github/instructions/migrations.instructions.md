---
description: "Use when creating or modifying Alembic database migrations, schema changes, or data transformations. Covers safety checks, reversibility, and migration hygiene."
applyTo: "backend/alembic/**"
---

# Migration Guidelines

## Rules

- Every migration must be reversible — `downgrade()` must undo `upgrade()` completely
- One concern per migration — do not mix unrelated schema changes
- Never drop a column in the same migration that removes the code using it — deploy code removal first, drop column in a follow-up migration
- Never modify a migration that has been applied to production — create a new one

## Naming

Alembic auto-generates revision IDs. Use descriptive messages:

```bash
alembic revision --autogenerate -m "add_holidays_table"
alembic revision --autogenerate -m "add_meta_jsonb_to_doctors"
```

## RLS Policies

When adding a new tenant-scoped table:

1. Add the `org_id` column with a foreign key to `organizations`
2. Create the RLS policy in the same migration:

```python
def upgrade():
    # ... create table ...
    op.execute("ALTER TABLE new_table ENABLE ROW LEVEL SECURITY")
    op.execute("""
        CREATE POLICY new_table_org_isolation ON new_table
        USING (org_id::text = current_setting('app.current_org', true))
    """)

def downgrade():
    op.execute("DROP POLICY IF EXISTS new_table_org_isolation ON new_table")
    op.execute("ALTER TABLE new_table DISABLE ROW LEVEL SECURITY")
    # ... drop table ...
```

## Audit Log Table

The `audit_logs` table must never have DELETE permissions granted. Verify this in the migration that creates it. The table is append-only by design (KVKK compliance).

## Soft Deletes

Tables with soft deletes (`doctors`, `organizations`) use a `deleted_at` timestamp column. Queries should filter `WHERE deleted_at IS NULL` by default — enforce this in the model's default query options, not in every individual query.

## Testing Migrations

- After writing a migration: `alembic upgrade head` then `alembic downgrade -1` then `alembic upgrade head` — must succeed without errors
- Run the full migration suite from empty DB in CI to catch ordering issues
