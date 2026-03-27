# RLS Context Middleware

FastAPI middleware that sets the PostgreSQL RLS context from authenticated JWT claims.

## Implementation (`backend/app/middleware/tenant.py`)

```python
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import Response
from sqlalchemy import text

from app.deps.auth import get_current_user
from app.deps.db import get_session


class TenantContextMiddleware(BaseHTTPMiddleware):
    """
    Sets PostgreSQL session variable for RLS after authentication.

    On every request:
    1. Extracts org_id from the authenticated user's JWT claims
    2. Sets `app.current_org` on the DB session
    3. All subsequent queries are filtered by RLS policies
    """

    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        # Skip for unauthenticated endpoints (health check, etc.)
        if request.url.path in ("/health", "/api/v1/auth/callback"):
            return await call_next(request)

        try:
            user = await get_current_user(request)
        except Exception:
            # Let the auth dependency handle the error in the endpoint
            return await call_next(request)

        # Store user claims on request state for access in endpoints
        request.state.user = user

        # The DB session dependency will set RLS context using this value
        request.state.org_id = user.org_id

        return await call_next(request)
```

## DB Session with RLS Context (`backend/app/deps/db.py`)

```python
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

async def get_session(request: Request) -> AsyncGenerator[AsyncSession, None]:
    async with async_session_factory() as session:
        org_id = getattr(request.state, "org_id", None)
        if org_id:
            # Set RLS context — this makes all queries tenant-scoped
            await session.execute(
                text("SET app.current_org = :org_id"),
                {"org_id": str(org_id)},
            )
        yield session
```

## Important Notes

- The `org_id` is parameterized (`:org_id`) to prevent SQL injection
- If `org_id` is not set (unauthenticated request), `current_setting('app.current_org', true)` returns NULL, and RLS policies return no rows — safe default
- This middleware runs BEFORE endpoint handlers, so the RLS context is always set by the time a query executes
