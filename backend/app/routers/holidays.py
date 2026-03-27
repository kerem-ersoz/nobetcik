import uuid

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps.auth import CurrentUser, RequireAdmin
from app.deps.db import get_session
from app.middleware.audit import record_audit
from app.models.holiday import Holiday
from app.schemas.availability import HolidayCreate, HolidayRead

router = APIRouter(prefix="/api/v1/holidays", tags=["holidays"])


@router.post("", response_model=HolidayRead)
async def create_holiday(
    body: HolidayCreate,
    user: CurrentUser,
    _: RequireAdmin,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> Holiday:
    holiday = Holiday(
        org_id=uuid.UUID(user.org_id),
        date=body.date,
        name=body.name,
        description=body.description,
    )
    session.add(holiday)
    await session.commit()
    await session.refresh(holiday)
    record_audit(request, "create", "holidays", str(holiday.id))
    return holiday


@router.get("", response_model=list[HolidayRead])
async def list_holidays(
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> list[Holiday]:
    result = await session.execute(select(Holiday))
    return list(result.scalars().all())


@router.delete("/{holiday_id}", status_code=204)
async def delete_holiday(
    holiday_id: uuid.UUID,
    user: CurrentUser,
    _: RequireAdmin,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> None:
    holiday = await session.get(Holiday, holiday_id)
    if not holiday:
        raise HTTPException(status_code=404, detail="Holiday not found")
    await session.delete(holiday)
    await session.commit()
    record_audit(request, "delete", "holidays", str(holiday_id))
