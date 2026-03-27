# RLS Policy Template

PostgreSQL Row-Level Security policy for tenant isolation. Every tenant-scoped table gets this treatment.

## Enable RLS + Create Policy (in Alembic migration)

```python
from alembic import op

def upgrade():
    # After creating the table...
    op.execute("ALTER TABLE <table_name> ENABLE ROW LEVEL SECURITY")
    op.execute("""
        CREATE POLICY <table_name>_org_isolation ON <table_name>
        USING (org_id::text = current_setting('app.current_org', true))
    """)
    # Force RLS even for table owners (important for superuser connections)
    op.execute("ALTER TABLE <table_name> FORCE ROW LEVEL SECURITY")

def downgrade():
    op.execute("DROP POLICY IF EXISTS <table_name>_org_isolation ON <table_name>")
    op.execute("ALTER TABLE <table_name> DISABLE ROW LEVEL SECURITY")
```

## How It Works

- `current_setting('app.current_org', true)` reads the session variable set by the tenant middleware
- The `true` parameter means it returns NULL (not an error) if the setting is unset — this means unset sessions see NO rows, which is the safe default
- `FORCE ROW LEVEL SECURITY` ensures RLS applies even to the table owner role — prevents accidental bypass

## Middleware Sets the Context

The tenant middleware (`backend/app/middleware/tenant.py`) runs on every request:

```python
# Extracts org_id from JWT claims and sets it on the DB session
await session.execute(text(f"SET app.current_org = '{org_id}'"))
```

## Tables That Do NOT Get RLS

- `organizations` — queried by ID directly, not org-scoped
- `audit_logs` — cross-org append-only table, access restricted by application-level RBAC

## Testing RLS

```python
# Test that org A cannot see org B's data
async def test_rls_isolation(db_session):
    # Set context to org A
    await db_session.execute(text("SET app.current_org = 'org-a-id'"))
    # Insert a doctor for org A
    # ...
    # Set context to org B
    await db_session.execute(text("SET app.current_org = 'org-b-id'"))
    # Query all doctors — should return empty, not org A's doctor
    result = await db_session.execute(select(Doctor))
    assert len(result.all()) == 0
```
