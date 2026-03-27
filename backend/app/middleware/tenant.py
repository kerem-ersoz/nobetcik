import logging

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import Response

from app.deps.auth import get_current_user

logger = logging.getLogger(__name__)

# Paths that skip tenant context (unauthenticated)
_SKIP_PATHS = frozenset({"/health", "/api/docs", "/openapi.json"})


class TenantContextMiddleware(BaseHTTPMiddleware):
    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        if request.url.path in _SKIP_PATHS or request.method == "OPTIONS":
            return await call_next(request)

        try:
            user = await get_current_user(request)
            request.state.user = user
            request.state.org_id = user.org_id
        except Exception:
            # Let the endpoint's own auth dependency handle the error
            pass

        return await call_next(request)
