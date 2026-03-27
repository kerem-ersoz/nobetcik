import uuid

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps.auth import CurrentUser, RequireAdmin
from app.deps.db import get_session
from app.middleware.audit import record_audit
from app.models.invitation import Invitation
from app.schemas.compliance import InvitationCreate, InvitationRead

router = APIRouter(prefix="/api/v1/invitations", tags=["invitations"])


@router.post("", response_model=InvitationRead)
async def create_invitation(
    body: InvitationCreate,
    user: CurrentUser,
    _: RequireAdmin,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> Invitation:
    if body.role not in ("admin", "scheduler", "doctor"):
        raise HTTPException(status_code=400, detail="Invalid role")

    invitation = Invitation(
        org_id=uuid.UUID(user.org_id),
        email=body.email,
        role=body.role,
        invited_by=user.sub,
    )
    session.add(invitation)
    await session.commit()
    await session.refresh(invitation)
    record_audit(request, "create", "invitations", str(invitation.id))

    # TODO: Call B2C Graph API to pre-create user, send invite email
    return invitation


@router.get("", response_model=list[InvitationRead])
async def list_invitations(
    user: CurrentUser,
    _: RequireAdmin,
    session: AsyncSession = Depends(get_session),
) -> list[Invitation]:
    result = await session.execute(
        select(Invitation).where(Invitation.org_id == uuid.UUID(user.org_id))
    )
    return list(result.scalars().all())
