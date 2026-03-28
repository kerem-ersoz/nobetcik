"""Celery tasks for schedule generation and re-optimization."""

from __future__ import annotations

import json
import logging
import os
import uuid
from contextlib import contextmanager
from datetime import date, timedelta

import redis as redis_lib
from celery import shared_task
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.deps.db import get_sync_session
from app.models.availability import Availability
from app.models.doctor import Doctor
from app.models.holiday import Holiday
from app.models.organization import Organization  # noqa: F401 — needed for relationship resolution
from app.models.schedule import Assignment, Schedule
from app.models.schedule_history import ScheduleHistory
from app.models.shift_template import ShiftTemplate
from solver.engine import build_and_solve
from solver.types import DoctorInfo, LockedAssignment, ShiftTypeInfo, SolverContext

logger = logging.getLogger(__name__)

LOCK_TIMEOUT = 120
LOCK_PREFIX = "solve_lock:org:"


class SolveLockError(Exception):
    pass


@contextmanager
def org_solve_lock(redis_client: redis_lib.Redis, org_id: str):  # type: ignore[type-arg]
    """Distributed lock: at most 1 concurrent solve per org."""
    lock_key = f"{LOCK_PREFIX}{org_id}"
    lock = redis_client.lock(lock_key, timeout=LOCK_TIMEOUT, blocking_timeout=5)

    if not lock.acquire(blocking=True):
        raise SolveLockError(f"Another solve is already running for org {org_id}")
    try:
        yield lock
    finally:
        try:
            lock.release()
        except redis_lib.exceptions.LockNotOwnedError:
            pass


def _publish_progress(
    redis_client: redis_lib.Redis, schedule_id: str, data: dict  # type: ignore[type-arg]
) -> None:
    channel = f"schedule_progress:{schedule_id}"
    redis_client.publish(channel, json.dumps(data))


def _update_status(session: Session, schedule_id: str, status: str) -> None:
    session.execute(
        text("UPDATE schedules SET status = :status WHERE id = :id"),
        {"status": status, "id": schedule_id},
    )
    session.commit()


def _load_solver_context(
    session: Session,
    schedule_id: str,
    org_id: str,
    locked_assignment_ids: list[str] | None = None,
) -> SolverContext:
    """Load all data needed by the solver from the DB."""
    from app.config import settings

    org_uuid = uuid.UUID(org_id)

    # Load schedule
    schedule = session.execute(
        select(Schedule).where(Schedule.id == uuid.UUID(schedule_id))
    ).scalar_one()
    month_start: date = schedule.month_start

    # Calculate days in month
    if month_start.month == 12:
        next_month = month_start.replace(year=month_start.year + 1, month=1)
    else:
        next_month = month_start.replace(month=month_start.month + 1)
    num_days = (next_month - month_start).days
    days = list(range(num_days))

    # Load active doctors for the org
    doctors_rows = session.execute(
        select(Doctor)
        .where(Doctor.org_id == org_uuid)
        .where(Doctor.deleted_at.is_(None))
    ).scalars().all()

    doctors = [
        DoctorInfo(
            id=d.id,
            tags=set(d.tags) if d.tags else set(),
            seniority=d.seniority,
        )
        for d in doctors_rows
    ]
    doctor_ids = [d.id for d in doctors]

    # Load shift templates
    templates = session.execute(
        select(ShiftTemplate).where(ShiftTemplate.org_id == org_uuid)
    ).scalars().all()

    shift_types = [
        ShiftTypeInfo(
            id=t.id,
            name=t.name,
            is_night=t.is_night,
            required_count=t.required_count,
            required_tags=set(t.required_tags) if t.required_tags else set(),
            min_seniority=(t.config or {}).get("min_seniority", 0),
        )
        for t in templates
    ]

    # Load availability (blocked days)
    month_end = month_start + timedelta(days=num_days - 1)
    avail_rows = session.execute(
        select(Availability)
        .where(Availability.org_id == org_uuid)
        .where(Availability.doctor_id.in_(doctor_ids))
        .where(Availability.date >= month_start)
        .where(Availability.date <= month_end)
        .where(Availability.status == "blocked")
    ).scalars().all()

    availability: dict[tuple[uuid.UUID, int], bool] = {}
    for a in avail_rows:
        day_offset = (a.date - month_start).days
        availability[(a.doctor_id, day_offset)] = False

    # Load holidays
    holiday_rows = session.execute(
        select(Holiday)
        .where(Holiday.org_id == org_uuid)
        .where(Holiday.date >= month_start)
        .where(Holiday.date <= month_end)
    ).scalars().all()
    holidays = {h.date for h in holiday_rows}

    # Load fairness history
    fairness_weights = _load_fairness_weights_sync(session, org_uuid, doctor_ids)

    # Load locked assignments if re-optimizing
    locked = []
    if locked_assignment_ids:
        existing = session.execute(
            select(Assignment)
            .where(Assignment.id.in_([uuid.UUID(a) for a in locked_assignment_ids]))
            .where(Assignment.schedule_id == uuid.UUID(schedule_id))
        ).scalars().all()
        for a in existing:
            day_offset = (a.date - month_start).days
            locked.append(
                LockedAssignment(
                    doctor_id=a.doctor_id,
                    day=day_offset,
                    shift_type_id=a.shift_template_id,
                )
            )

    return SolverContext(
        doctors=doctors,
        days=days,
        shift_types=shift_types,
        availability=availability,
        month_start=month_start,
        holidays=holidays,
        locked_assignments=locked,
        fairness_weights=fairness_weights,
        max_shifts_per_week=5,
        max_solve_time_seconds=settings.solver_max_time_seconds,
        num_workers=settings.solver_num_workers,
        debug=settings.solver_debug,
    )


def _load_fairness_weights_sync(
    session: Session,
    org_id: uuid.UUID,
    doctor_ids: list[uuid.UUID],
) -> dict[uuid.UUID, dict[str, int]]:
    """Sync version of fairness weight loading for Celery tasks."""
    from sqlalchemy import func

    if not doctor_ids:
        return {}

    result = session.execute(
        select(
            ScheduleHistory.doctor_id,
            func.sum(ScheduleHistory.weekend_shifts).label("weekend"),
            func.sum(ScheduleHistory.night_shifts).label("night"),
            func.sum(ScheduleHistory.holiday_shifts).label("holiday"),
        )
        .where(ScheduleHistory.org_id == org_id)
        .where(ScheduleHistory.doctor_id.in_(doctor_ids))
        .group_by(ScheduleHistory.doctor_id)
    )

    weights: dict[uuid.UUID, dict[str, int]] = {}
    for row in result:
        weights[row.doctor_id] = {
            "weekend": row.weekend or 0,
            "night": row.night or 0,
            "holiday": row.holiday or 0,
        }

    for did in doctor_ids:
        if did not in weights:
            weights[did] = {"weekend": 0, "night": 0, "holiday": 0}

    return weights


def _save_assignments(
    session: Session,
    schedule_id: str,
    org_id: str,
    month_start: date,
    assignments: list[dict],
) -> None:
    """Save solver assignments to the DB."""
    schedule_uuid = uuid.UUID(schedule_id)
    org_uuid = uuid.UUID(org_id)

    # Clear existing assignments for re-optimization
    session.execute(
        text("DELETE FROM assignments WHERE schedule_id = :sid"),
        {"sid": schedule_id},
    )

    for a in assignments:
        actual_date = month_start + timedelta(days=a["day"])
        session.add(
            Assignment(
                org_id=org_uuid,
                schedule_id=schedule_uuid,
                doctor_id=a["doctor_id"],
                shift_template_id=a["shift_type_id"],
                date=actual_date,
                is_manual_override=False,
            )
        )
    session.commit()


@shared_task(bind=True, max_retries=1)
def generate_schedule_task(self, schedule_id: str, org_id: str) -> dict:  # type: ignore[no-untyped-def]
    """Celery task: generate a schedule using the CP-SAT solver."""
    redis_client = redis_lib.from_url(os.environ.get("REDIS_URL", "redis://localhost:6379/0"))

    try:
        with org_solve_lock(redis_client, org_id):
            session = get_sync_session()
            try:
                _update_status(session, schedule_id, "solving")
                _publish_progress(redis_client, schedule_id, {"stage": "solving"})

                context = _load_solver_context(session, schedule_id, org_id)
                _publish_progress(redis_client, schedule_id, {"stage": "model_built"})

                result = build_and_solve(context)
                _publish_progress(
                    redis_client,
                    schedule_id,
                    {
                        "stage": "solved",
                        "status": result.status,
                        "solve_time": result.solve_time_seconds,
                    },
                )

                if result.status in ("OPTIMAL", "FEASIBLE"):
                    _save_assignments(
                        session,
                        schedule_id,
                        org_id,
                        context.month_start,
                        result.assignments,
                    )
                    _update_status(session, schedule_id, "draft")
                    _publish_progress(redis_client, schedule_id, {"stage": "complete"})
                else:
                    _update_status(session, schedule_id, "failed")
                    _publish_progress(
                        redis_client,
                        schedule_id,
                        {"stage": "failed", "reason": result.status, "diagnostics": result.diagnostics},
                    )

                return {"status": result.status, "schedule_id": schedule_id, "diagnostics": result.diagnostics}
            finally:
                session.close()

    except SolveLockError:
        logger.warning("Solve lock contention for org %s, retrying", org_id)
        raise self.retry(countdown=10)


@shared_task(bind=True, max_retries=1)
def reoptimize_schedule_task(  # type: ignore[no-untyped-def]
    self,
    schedule_id: str,
    org_id: str,
    locked_assignment_ids: list[str],
) -> dict:
    """Celery task: re-optimize a schedule keeping locked assignments fixed."""
    redis_client = redis_lib.from_url(os.environ.get("REDIS_URL", "redis://localhost:6379/0"))

    try:
        with org_solve_lock(redis_client, org_id):
            session = get_sync_session()
            try:
                _update_status(session, schedule_id, "solving")
                _publish_progress(redis_client, schedule_id, {"stage": "solving"})

                context = _load_solver_context(
                    session, schedule_id, org_id, locked_assignment_ids
                )
                _publish_progress(redis_client, schedule_id, {"stage": "model_built"})

                result = build_and_solve(context)
                _publish_progress(
                    redis_client,
                    schedule_id,
                    {
                        "stage": "solved",
                        "status": result.status,
                        "solve_time": result.solve_time_seconds,
                    },
                )

                if result.status in ("OPTIMAL", "FEASIBLE"):
                    _save_assignments(
                        session,
                        schedule_id,
                        org_id,
                        context.month_start,
                        result.assignments,
                    )
                    _update_status(session, schedule_id, "draft")
                    _publish_progress(redis_client, schedule_id, {"stage": "complete"})
                else:
                    _update_status(session, schedule_id, "failed")
                    _publish_progress(
                        redis_client,
                        schedule_id,
                        {"stage": "failed", "reason": result.status, "diagnostics": result.diagnostics},
                    )

                return {"status": result.status, "schedule_id": schedule_id, "diagnostics": result.diagnostics}
            finally:
                session.close()

    except SolveLockError:
        logger.warning("Solve lock contention for org %s, retrying", org_id)
        raise self.retry(countdown=10)
