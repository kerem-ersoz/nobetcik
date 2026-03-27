# Audit Log Middleware

Append-only audit log that captures all write operations for KVKK compliance.

## Model

```python
class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    actor_id: Mapped[str] = mapped_column(String(255), index=True)  # user sub from JWT
    actor_role: Mapped[str] = mapped_column(String(50))
    org_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, index=True)
    action: Mapped[str] = mapped_column(String(50))  # "create", "update", "delete", "anonymize"
    target_table: Mapped[str] = mapped_column(String(100))
    target_id: Mapped[str] = mapped_column(String(255))
    old_values: Mapped[dict | None] = mapped_column(JSON)  # Previous state (for updates/deletes)
    new_values: Mapped[dict | None] = mapped_column(JSON)  # New state (for creates/updates)
    ip_address: Mapped[str | None] = mapped_column(String(45))
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), index=True
    )
```

## Append-Only Enforcement (Migration)

```python
def upgrade():
    # Create the table...
    # Then revoke DELETE on audit_logs for the app role
    op.execute("REVOKE DELETE ON audit_logs FROM app_user")
    # Do NOT enable RLS on audit_logs — it's cross-org, access controlled by RBAC
```

## Middleware Implementation

```python
from starlette.middleware.base import BaseHTTPMiddleware

class AuditLogMiddleware(BaseHTTPMiddleware):
    """Captures audit events from request state after endpoint execution."""

    async def dispatch(self, request, call_next):
        response = await call_next(request)

        # Endpoints push audit events to request.state.audit_events
        audit_events = getattr(request.state, "audit_events", [])
        if audit_events:
            async with audit_session_factory() as session:
                for event in audit_events:
                    log = AuditLog(
                        actor_id=event["actor_id"],
                        actor_role=event["actor_role"],
                        org_id=event.get("org_id"),
                        action=event["action"],
                        target_table=event["target_table"],
                        target_id=event["target_id"],
                        old_values=event.get("old_values"),
                        new_values=event.get("new_values"),
                        ip_address=request.client.host if request.client else None,
                    )
                    session.add(log)
                await session.commit()

        return response
```

## Helper for Endpoints

```python
def record_audit(
    request: Request,
    action: str,
    target_table: str,
    target_id: str,
    old_values: dict | None = None,
    new_values: dict | None = None,
) -> None:
    """Push an audit event to be captured by middleware."""
    if not hasattr(request.state, "audit_events"):
        request.state.audit_events = []
    request.state.audit_events.append({
        "actor_id": request.state.user.sub,
        "actor_role": request.state.user.role,
        "org_id": request.state.user.org_id,
        "action": action,
        "target_table": target_table,
        "target_id": str(target_id),
        "old_values": old_values,
        "new_values": new_values,
    })
```

## Access Control

- Audit logs are only queryable by `admin` role
- No cross-org filtering via RLS (audit_logs is cross-org) — filter by `org_id` in the query
- Retention: subject to `data_retention_policies` per org
