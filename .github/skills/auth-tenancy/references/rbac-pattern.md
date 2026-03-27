# RBAC Dependency Pattern

Role-based access control via FastAPI dependencies.

## Implementation (`backend/app/deps/auth.py`)

```python
from functools import wraps
from typing import Annotated

from fastapi import Depends, HTTPException


def require_role(*allowed_roles: str):
    """
    FastAPI dependency that restricts endpoint access to specific roles.

    Usage:
        @router.post("/api/v1/schedules/generate")
        async def generate(
            user: CurrentUser,
            _: Annotated[None, Depends(require_role("admin", "scheduler"))],
        ):
            ...
    """
    async def _check_role(user: CurrentUser) -> None:
        if user.role not in allowed_roles:
            raise HTTPException(
                status_code=403,
                detail="Insufficient permissions",
            )
    return _check_role


# Pre-built dependencies for common patterns
RequireAdmin = Annotated[None, Depends(require_role("admin"))]
RequireScheduler = Annotated[None, Depends(require_role("admin", "scheduler"))]
RequireDoctor = Annotated[None, Depends(require_role("admin", "scheduler", "doctor"))]
```

## Role Hierarchy

| Role | Roster | Schedules | Org Settings | Invitations | Own Data |
|---|---|---|---|---|---|
| admin | full CRUD | generate/edit/publish | full | create/manage | yes |
| scheduler | read | generate/edit/publish | read | no | yes |
| doctor | read (names only) | read (own + published) | no | no | yes |

## Usage Examples

```python
# Admin-only endpoint
@router.post("/api/v1/invitations")
async def create_invitation(
    user: CurrentUser,
    _: RequireAdmin,
    body: InvitationCreate,
):
    ...

# Admin or scheduler
@router.post("/api/v1/schedules/generate")
async def generate_schedule(
    user: CurrentUser,
    _: RequireScheduler,
    body: ScheduleGenerateRequest,
):
    ...

# Any authenticated user
@router.get("/api/v1/doctors/me")
async def get_my_profile(user: CurrentUser):
    # No role check needed — any authenticated user can see their own profile
    ...
```

## Defense in Depth

RBAC and RLS are independent layers:
- RBAC restricts **what actions** a user can perform
- RLS restricts **what data** a user can see

Even if RBAC is bypassed (bug), RLS prevents cross-tenant data access at the database level.
