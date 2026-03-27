"""Fairness history service — DB operations for loading and updating schedule_history."""

from __future__ import annotations

import uuid
from collections import defaultdict
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.schedule import Assignment
from app.models.schedule_history import ScheduleHistory
from app.models.shift_template import ShiftTemplate


async def load_fairness_weights(
    session: AsyncSession,
    org_id: uuid.UUID,
    doctor_ids: list[uuid.UUID],
) -> dict[uuid.UUID, dict[str, int]]:
    """Load cumulative fairness data for the solver.

    Sums across all historical periods.
    Returns: {doctor_id: {"weekend": N, "night": N, "holiday": N}}
    """
    if not doctor_ids:
        return {}

    result = await session.execute(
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

    # Doctors with no history get zeros
    for did in doctor_ids:
        if did not in weights:
            weights[did] = {"weekend": 0, "night": 0, "holiday": 0}

    return weights


async def update_fairness_history(
    session: AsyncSession,
    schedule_id: uuid.UUID,
    org_id: uuid.UUID,
    period: str,
    holidays: set[date],
) -> None:
    """Aggregate assignment counts and upsert schedule_history records.

    Called when a schedule is published.
    """
    # Load assignments with their shift templates
    stmt = (
        select(Assignment, ShiftTemplate.is_night)
        .join(ShiftTemplate, Assignment.shift_template_id == ShiftTemplate.id)
        .where(Assignment.schedule_id == schedule_id)
    )
    result = await session.execute(stmt)

    doctor_counts: dict[uuid.UUID, dict[str, int]] = defaultdict(
        lambda: {"total": 0, "weekend": 0, "night": 0, "holiday": 0}
    )

    for assignment, is_night in result:
        counts = doctor_counts[assignment.doctor_id]
        counts["total"] += 1
        if assignment.date.weekday() >= 5:
            counts["weekend"] += 1
        if is_night:
            counts["night"] += 1
        if assignment.date in holidays:
            counts["holiday"] += 1

    # Upsert history records
    for doctor_id, counts in doctor_counts.items():
        existing = await session.execute(
            select(ScheduleHistory)
            .where(ScheduleHistory.doctor_id == doctor_id)
            .where(ScheduleHistory.schedule_id == schedule_id)
        )
        record = existing.scalar_one_or_none()

        if record:
            record.total_shifts = counts["total"]
            record.weekend_shifts = counts["weekend"]
            record.night_shifts = counts["night"]
            record.holiday_shifts = counts["holiday"]
        else:
            session.add(
                ScheduleHistory(
                    org_id=org_id,
                    doctor_id=doctor_id,
                    schedule_id=schedule_id,
                    period=period,
                    total_shifts=counts["total"],
                    weekend_shifts=counts["weekend"],
                    night_shifts=counts["night"],
                    holiday_shifts=counts["holiday"],
                )
            )

    await session.flush()
