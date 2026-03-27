import uuid

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps.auth import CurrentUser, RequireAdmin
from app.deps.db import get_session
from app.middleware.audit import record_audit
from app.models.shift_template import ShiftTemplate
from app.schemas.shift_template import ShiftTemplateCreate, ShiftTemplateRead, ShiftTemplateUpdate

router = APIRouter(prefix="/api/v1/shift-templates", tags=["shift-templates"])


@router.post("", response_model=ShiftTemplateRead)
async def create_shift_template(
    body: ShiftTemplateCreate,
    user: CurrentUser,
    _: RequireAdmin,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> ShiftTemplate:
    config = body.config or {}
    if body.min_seniority:
        config["min_seniority"] = body.min_seniority
    template = ShiftTemplate(
        org_id=uuid.UUID(user.org_id),
        name=body.name,
        description=body.description,
        is_night=body.is_night,
        required_count=body.required_count,
        required_tags=body.required_tags,
        config=config if config else None,
    )
    session.add(template)
    await session.commit()
    await session.refresh(template)
    record_audit(request, "create", "shift_templates", str(template.id))
    return template


@router.get("", response_model=list[ShiftTemplateRead])
async def list_shift_templates(
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> list[ShiftTemplate]:
    result = await session.execute(select(ShiftTemplate))
    return list(result.scalars().all())


@router.patch("/{template_id}", response_model=ShiftTemplateRead)
async def update_shift_template(
    template_id: uuid.UUID,
    body: ShiftTemplateUpdate,
    user: CurrentUser,
    _: RequireAdmin,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> ShiftTemplate:
    template = await session.get(ShiftTemplate, template_id)
    if not template:
        raise HTTPException(status_code=404, detail="Shift template not found")
    update_data = body.model_dump(exclude_unset=True)
    # Persist min_seniority into config JSONB
    if "min_seniority" in update_data:
        ms = update_data.pop("min_seniority")
        cfg = dict(template.config or {})
        cfg["min_seniority"] = ms
        update_data["config"] = cfg
    for field, value in update_data.items():
        setattr(template, field, value)
    await session.commit()
    await session.refresh(template)
    record_audit(request, "update", "shift_templates", str(template.id))
    return template


@router.delete("/{template_id}", status_code=204)
async def delete_shift_template(
    template_id: uuid.UUID,
    user: CurrentUser,
    _: RequireAdmin,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> None:
    template = await session.get(ShiftTemplate, template_id)
    if not template:
        raise HTTPException(status_code=404, detail="Shift template not found")
    try:
        await session.delete(template)
        await session.commit()
    except Exception:
        await session.rollback()
        raise HTTPException(
            status_code=409,
            detail="Bu nöbet tipi mevcut çizelgelerde kullanılıyor ve silinemez",
        )
    record_audit(request, "delete", "shift_templates", str(template_id))
