import uuid

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps.auth import CurrentUser, RequireAdmin
from app.deps.db import get_session
from app.middleware.audit import record_audit
from app.models.organization import Organization
from app.schemas.organization import OrgCreate, OrgRead, OrgUpdate

router = APIRouter(prefix="/api/v1/organizations", tags=["organizations"])


@router.post("", response_model=OrgRead)
async def create_organization(
    body: OrgCreate,
    user: CurrentUser,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> Organization:
    org = Organization(name=body.name, slug=body.slug)
    session.add(org)
    await session.commit()
    await session.refresh(org)
    record_audit(request, "create", "organizations", str(org.id), new_values={"name": org.name})
    return org


@router.get("", response_model=list[OrgRead])
async def list_organizations(
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> list[Organization]:
    result = await session.execute(
        select(Organization).where(Organization.deleted_at.is_(None))
    )
    return list(result.scalars().all())


@router.get("/{org_id}", response_model=OrgRead)
async def get_organization(
    org_id: uuid.UUID,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> Organization:
    org = await session.get(Organization, org_id)
    if not org or org.is_deleted:
        raise HTTPException(status_code=404, detail="Organization not found")
    return org


@router.patch("/{org_id}", response_model=OrgRead)
async def update_organization(
    org_id: uuid.UUID,
    body: OrgUpdate,
    user: CurrentUser,
    _: RequireAdmin,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> Organization:
    org = await session.get(Organization, org_id)
    if not org or org.is_deleted:
        raise HTTPException(status_code=404, detail="Organization not found")
    old_values = {"name": org.name}
    if body.name is not None:
        org.name = body.name
    if body.settings is not None:
        org.settings = body.settings
    await session.commit()
    await session.refresh(org)
    record_audit(
        request, "update", "organizations", str(org.id),
        old_values=old_values, new_values={"name": org.name},
    )
    return org
