import json
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from redis.asyncio import Redis as AsyncRedis
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.deps.auth import CurrentUser, RequireScheduler
from app.deps.db import get_session
from app.middleware.audit import record_audit
from app.models.holiday import Holiday
from app.models.schedule import Assignment, Schedule
from app.schemas.schedule import (
    AssignmentCreate,
    AssignmentRead,
    AssignmentUpdate,
    ScheduleGenerateRequest,
    ScheduleGenerateResponse,
    ScheduleRead,
    ScheduleReoptimizeRequest,
)
from app.services.fairness import update_fairness_history
from tasks.schedule import generate_schedule_task, reoptimize_schedule_task

router = APIRouter(prefix="/api/v1/schedules", tags=["schedules"])


async def _get_async_redis() -> AsyncRedis:
    return AsyncRedis.from_url(settings.redis_url, decode_responses=True)


@router.post("/generate", response_model=ScheduleGenerateResponse)
async def generate_schedule(
    body: ScheduleGenerateRequest,
    user: CurrentUser,
    _: RequireScheduler,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> dict:
    schedule = Schedule(
        org_id=uuid.UUID(user.org_id),
        month_start=body.month_start,
        status="generating",
    )
    session.add(schedule)
    await session.commit()
    await session.refresh(schedule)
    record_audit(request, "create", "schedules", str(schedule.id))

    generate_schedule_task.delay(str(schedule.id), user.org_id)

    return {
        "schedule": schedule,
        "progress_url": f"/api/v1/schedules/{schedule.id}/progress",
    }


@router.get("/{schedule_id}/progress")
async def schedule_progress(
    schedule_id: uuid.UUID,
    user: CurrentUser,
) -> StreamingResponse:
    """SSE endpoint that streams solver progress events."""
    redis = await _get_async_redis()

    async def event_generator():  # type: ignore[no-untyped-def]
        pubsub = redis.pubsub()
        channel = f"schedule_progress:{schedule_id}"
        await pubsub.subscribe(channel)

        try:
            yield f"data: {json.dumps({'stage': 'connected'})}\n\n"

            async for message in pubsub.listen():
                if message["type"] == "message":
                    data = message["data"]
                    if isinstance(data, bytes):
                        data = data.decode("utf-8")
                    yield f"data: {data}\n\n"

                    parsed = json.loads(data)
                    if parsed.get("stage") in ("complete", "failed"):
                        break
        finally:
            await pubsub.unsubscribe(channel)
            await pubsub.aclose()

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/{schedule_id}/re-optimize", response_model=ScheduleRead)
async def reoptimize_schedule(
    schedule_id: uuid.UUID,
    body: ScheduleReoptimizeRequest,
    user: CurrentUser,
    _: RequireScheduler,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> Schedule:
    schedule = await session.get(Schedule, schedule_id)
    if not schedule:
        raise HTTPException(status_code=404, detail="Schedule not found")
    if schedule.status != "draft":
        raise HTTPException(status_code=400, detail="Only draft schedules can be re-optimized")

    schedule.status = "generating"
    await session.commit()
    await session.refresh(schedule)
    record_audit(request, "update", "schedules", str(schedule.id), new_values={"action": "re-optimize"})

    reoptimize_schedule_task.delay(
        str(schedule.id),
        user.org_id,
        [str(a) for a in body.locked_assignments],
    )

    return schedule


@router.get("", response_model=list[ScheduleRead])
async def list_schedules(
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> list[Schedule]:
    result = await session.execute(select(Schedule))
    return list(result.scalars().all())


@router.get("/{schedule_id}", response_model=ScheduleRead)
async def get_schedule(
    schedule_id: uuid.UUID,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> Schedule:
    schedule = await session.get(Schedule, schedule_id)
    if not schedule:
        raise HTTPException(status_code=404, detail="Schedule not found")
    return schedule


@router.get("/{schedule_id}/assignments", response_model=list[AssignmentRead])
async def get_assignments(
    schedule_id: uuid.UUID,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> list[Assignment]:
    result = await session.execute(
        select(Assignment).where(Assignment.schedule_id == schedule_id)
    )
    return list(result.scalars().all())


@router.get("/{schedule_id}/diagnostics")
async def get_schedule_diagnostics(
    schedule_id: uuid.UUID,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Get infeasibility diagnostics for a failed schedule."""
    from datetime import timedelta
    from app.models.availability import Availability
    from app.models.doctor import Doctor
    from app.models.shift_template import ShiftTemplate
    from solver.engine import diagnose_infeasibility
    from solver.types import DoctorInfo, ShiftTypeInfo, SolverContext

    schedule = await session.get(Schedule, schedule_id)
    if not schedule:
        raise HTTPException(status_code=404, detail="Schedule not found")

    org_uuid = uuid.UUID(user.org_id)
    month_start = schedule.month_start
    num_days = 30  # approximate

    doctors = (await session.execute(
        select(Doctor).where(Doctor.org_id == org_uuid).where(Doctor.deleted_at.is_(None))
    )).scalars().all()
    templates = (await session.execute(
        select(ShiftTemplate).where(ShiftTemplate.org_id == org_uuid)
    )).scalars().all()

    month_end = month_start + timedelta(days=num_days - 1)
    avail_rows = (await session.execute(
        select(Availability)
        .where(Availability.org_id == org_uuid)
        .where(Availability.date >= month_start)
        .where(Availability.date <= month_end)
        .where(Availability.status == "blocked")
    )).scalars().all()

    avail_map: dict[tuple, bool] = {}
    for a in avail_rows:
        day_offset = (a.date - month_start).days
        avail_map[(a.doctor_id, day_offset)] = False

    solver_doctors = [DoctorInfo(id=d.id, tags=set(d.tags or []), seniority=d.seniority) for d in doctors]
    solver_shifts = [
        ShiftTypeInfo(
            id=t.id, name=t.name, is_night=t.is_night,
            required_count=t.required_count,
            required_tags=set(t.required_tags or []),
            min_seniority=(t.config or {}).get("min_seniority", 0),
        ) for t in templates
    ]

    context = SolverContext(
        doctors=solver_doctors,
        days=list(range(num_days)),
        shift_types=solver_shifts,
        availability=avail_map,
        month_start=month_start,
    )

    reasons = diagnose_infeasibility(context)
    return {"schedule_id": str(schedule_id), "status": schedule.status, "diagnostics": reasons}


@router.delete("/{schedule_id}", status_code=204)
async def delete_schedule(
    schedule_id: uuid.UUID,
    user: CurrentUser,
    _: RequireScheduler,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> None:
    schedule = await session.get(Schedule, schedule_id)
    if not schedule:
        raise HTTPException(status_code=404, detail="Schedule not found")
    from sqlalchemy import delete as sa_delete
    from app.models.schedule_history import ScheduleHistory
    await session.execute(sa_delete(Assignment).where(Assignment.schedule_id == schedule_id))
    await session.execute(sa_delete(ScheduleHistory).where(ScheduleHistory.schedule_id == schedule_id))
    try:
        await session.delete(schedule)
        await session.commit()
    except Exception:
        await session.rollback()
        raise HTTPException(status_code=409, detail="Çizelge silinemedi")
    record_audit(request, "delete", "schedules", str(schedule_id))


# ---------------------------------------------------------------------------
# Assignment CRUD (manual edits on draft schedules)
# ---------------------------------------------------------------------------


@router.post("/{schedule_id}/assignments", response_model=AssignmentRead)
async def create_assignment(
    schedule_id: uuid.UUID,
    body: AssignmentCreate,
    user: CurrentUser,
    _: RequireScheduler,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> Assignment:
    schedule = await session.get(Schedule, schedule_id)
    if not schedule:
        raise HTTPException(status_code=404, detail="Schedule not found")
    if schedule.status != "draft":
        raise HTTPException(status_code=400, detail="Sadece taslak çizelgelerde atama yapılabilir")
    assignment = Assignment(
        org_id=uuid.UUID(user.org_id),
        schedule_id=schedule_id,
        doctor_id=body.doctor_id,
        shift_template_id=body.shift_template_id,
        date=body.date,
        is_manual_override=True,
    )
    session.add(assignment)
    await session.commit()
    await session.refresh(assignment)
    record_audit(request, "create", "assignments", str(assignment.id))
    return assignment


@router.patch("/assignments/{assignment_id}", response_model=AssignmentRead)
async def update_assignment(
    assignment_id: uuid.UUID,
    body: AssignmentUpdate,
    user: CurrentUser,
    _: RequireScheduler,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> Assignment:
    assignment = await session.get(Assignment, assignment_id)
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")
    schedule = await session.get(Schedule, assignment.schedule_id)
    if schedule and schedule.status != "draft":
        raise HTTPException(status_code=400, detail="Sadece taslak çizelgelerde değişiklik yapılabilir")
    update_data = body.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(assignment, field, value)
    assignment.is_manual_override = True
    await session.commit()
    await session.refresh(assignment)
    record_audit(request, "update", "assignments", str(assignment_id))
    return assignment


@router.delete("/assignments/{assignment_id}", status_code=204)
async def delete_assignment(
    assignment_id: uuid.UUID,
    user: CurrentUser,
    _: RequireScheduler,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> None:
    assignment = await session.get(Assignment, assignment_id)
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")
    schedule = await session.get(Schedule, assignment.schedule_id)
    if schedule and schedule.status != "draft":
        raise HTTPException(status_code=400, detail="Sadece taslak çizelgelerde silme yapılabilir")
    await session.delete(assignment)
    await session.commit()
    record_audit(request, "delete", "assignments", str(assignment_id))


@router.patch("/{schedule_id}/publish", response_model=ScheduleRead)
async def publish_schedule(
    schedule_id: uuid.UUID,
    user: CurrentUser,
    _: RequireScheduler,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> Schedule:
    schedule = await session.get(Schedule, schedule_id)
    if not schedule:
        raise HTTPException(status_code=404, detail="Schedule not found")
    if schedule.status != "draft":
        raise HTTPException(status_code=400, detail="Only draft schedules can be published")

    # Load holidays for fairness calculation
    org_id = uuid.UUID(user.org_id)
    holiday_rows = await session.execute(
        select(Holiday).where(Holiday.org_id == org_id)
    )
    holidays = {h.date for h in holiday_rows.scalars().all()}

    # Update fairness history
    period = schedule.month_start.strftime("%Y-%m")
    await update_fairness_history(session, schedule.id, org_id, period, holidays)

    schedule.status = "published"
    await session.commit()
    await session.refresh(schedule)
    record_audit(request, "update", "schedules", str(schedule.id), new_values={"status": "published"})

    return schedule
