import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps.auth import CurrentUser, RequireScheduler
from app.deps.db import get_session
from app.models.doctor import Doctor
from app.models.schedule import Assignment, Schedule
from app.services.notifications import notify_schedule_published

router = APIRouter(prefix="/api/v1/notifications", tags=["notifications"])


@router.post("/schedules/{schedule_id}/notify")
async def send_publish_notifications(
    schedule_id: uuid.UUID,
    user: CurrentUser,
    _: RequireScheduler,
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Send email notifications to all doctors on a published schedule."""
    schedule = await session.get(Schedule, schedule_id)
    if not schedule:
        raise HTTPException(status_code=404, detail="Schedule not found")
    if schedule.status != "published":
        raise HTTPException(status_code=400, detail="Only published schedules can trigger notifications")

    # Get all doctors assigned to this schedule
    assignments = (
        await session.execute(
            select(Assignment.doctor_id).where(Assignment.schedule_id == schedule_id).distinct()
        )
    ).scalars().all()

    doctors = (
        await session.execute(
            select(Doctor).where(Doctor.id.in_(assignments)).where(Doctor.deleted_at.is_(None))
        )
    ).scalars().all()

    period = schedule.month_start.strftime("%Y-%m")
    doctor_list = [{"email": d.email, "name": d.name} for d in doctors if d.email]

    # TODO: resolve org name from schedule.org_id
    sent = await notify_schedule_published("Kurum", period, doctor_list)

    return {"sent": sent, "total": len(doctor_list)}
