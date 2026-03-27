import logging

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import Response

from app.deps.db import async_session_factory
from app.models.audit_log import AuditLog

logger = logging.getLogger(__name__)


def record_audit(
    request: Request,
    action: str,
    target_table: str,
    target_id: str,
    old_values: dict | None = None,
    new_values: dict | None = None,
) -> None:
    if not hasattr(request.state, "audit_events"):
        request.state.audit_events = []
    user = getattr(request.state, "user", None)
    request.state.audit_events.append(
        {
            "actor_id": user.sub if user else "anonymous",
            "actor_role": user.role if user else "unknown",
            "org_id": user.org_id if user else None,
            "action": action,
            "target_table": target_table,
            "target_id": str(target_id),
            "old_values": old_values,
            "new_values": new_values,
        }
    )


class AuditLogMiddleware(BaseHTTPMiddleware):
    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        response = await call_next(request)

        audit_events = getattr(request.state, "audit_events", [])
        if audit_events:
            try:
                async with async_session_factory() as session:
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
            except Exception:
                logger.exception("Failed to write audit log")

        return response
