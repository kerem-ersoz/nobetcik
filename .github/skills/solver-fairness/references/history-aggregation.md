# History Aggregation

Updating cumulative fairness counters after a schedule is published.

## Schedule History Model

```python
class ScheduleHistory(Base, TimestampMixin):
    __tablename__ = "schedule_history"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    org_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("organizations.id"), index=True)
    doctor_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("doctors.id"), index=True)
    schedule_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("schedules.id"))
    period: Mapped[str] = mapped_column(String(7))  # "2026-03" (year-month)

    # Cumulative counters for this period
    total_shifts: Mapped[int] = mapped_column(default=0)
    weekend_shifts: Mapped[int] = mapped_column(default=0)
    night_shifts: Mapped[int] = mapped_column(default=0)
    holiday_shifts: Mapped[int] = mapped_column(default=0)
```

## Update on Publish

When a schedule transitions from `draft` to `published`:

```python
async def update_fairness_history(
    session: AsyncSession,
    schedule_id: uuid.UUID,
    org_id: uuid.UUID,
    period: str,
    holidays: set[date],
) -> None:
    """
    Aggregate assignment counts and upsert schedule_history records.
    Called when a schedule is published.
    """
    assignments = await session.execute(
        select(Assignment).where(Assignment.schedule_id == schedule_id)
    )

    # Count per doctor
    doctor_counts: dict[uuid.UUID, dict[str, int]] = defaultdict(
        lambda: {"total": 0, "weekend": 0, "night": 0, "holiday": 0}
    )

    for a in assignments.scalars():
        counts = doctor_counts[a.doctor_id]
        counts["total"] += 1

        if a.date.weekday() >= 5:
            counts["weekend"] += 1
        if a.shift_type.is_night:  # Assumes joined
            counts["night"] += 1
        if a.date in holidays:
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
            session.add(ScheduleHistory(
                org_id=org_id,
                doctor_id=doctor_id,
                schedule_id=schedule_id,
                period=period,
                total_shifts=counts["total"],
                weekend_shifts=counts["weekend"],
                night_shifts=counts["night"],
                holiday_shifts=counts["holiday"],
            ))

    await session.commit()
```

## Loading History for the Solver

```python
async def load_fairness_weights(
    session: AsyncSession,
    org_id: uuid.UUID,
    doctor_ids: list[uuid.UUID],
) -> dict:
    """
    Load cumulative fairness data for the solver.
    Sums across all historical periods.

    Returns: {doctor_id: {"weekend": N, "night": N, "holiday": N}}
    """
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

    weights = {}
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
```

## Note on Anonymization

When a doctor is anonymized (right-to-erasure), their `schedule_history` records are preserved with the `doctor_id` FK intact — but the doctor's PII is gone from the `doctors` table. The aggregate counts remain valid for historical reporting purposes.
