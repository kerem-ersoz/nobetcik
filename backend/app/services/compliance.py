import hashlib
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.availability import Availability
from app.models.consent import ConsentRecord
from app.models.doctor import Doctor
from app.models.schedule import Assignment
from app.models.schedule_history import ScheduleHistory


async def anonymize_doctor(session: AsyncSession, doctor_id: uuid.UUID) -> dict[str, Any]:
    doctor = await session.get(Doctor, doctor_id)
    if not doctor:
        return {"error": "not_found"}

    anon_hash = hashlib.sha256(str(doctor_id).encode()).hexdigest()[:12]
    anon_name = f"Anonymized-{anon_hash}"

    old_values = {"name": doctor.name, "email": doctor.email, "phone": doctor.phone}

    # Nullify PII
    doctor.name = anon_name
    doctor.email = None
    doctor.phone = None
    doctor.meta = None
    doctor.deleted_at = datetime.now(UTC)

    # Update assignment display names
    await session.execute(
        update(Assignment)
        .where(Assignment.doctor_id == doctor_id)
        .values(doctor_display_name=anon_name)
    )

    # Withdraw all consent
    await session.execute(
        update(ConsentRecord)
        .where(ConsentRecord.doctor_id == doctor_id)
        .values(granted=False)
    )

    # Delete availability (no historical value)
    await session.execute(
        Availability.__table__.delete().where(Availability.doctor_id == doctor_id)
    )

    await session.commit()
    return {"anonymized_as": anon_name, "old_values": old_values}


async def export_doctor_data(session: AsyncSession, doctor_id: uuid.UUID) -> dict[str, Any]:
    doctor = await session.get(Doctor, doctor_id)
    if not doctor:
        return {"error": "not_found"}

    # Availability
    avail_result = await session.execute(
        select(Availability).where(Availability.doctor_id == doctor_id)
    )
    availability = [
        {"date": str(a.date), "status": a.status, "reason": a.reason}
        for a in avail_result.scalars()
    ]

    # Assignments
    assign_result = await session.execute(
        select(Assignment).where(Assignment.doctor_id == doctor_id)
    )
    assignments = [
        {
            "schedule_id": str(a.schedule_id),
            "date": str(a.date),
            "shift_template_id": str(a.shift_template_id),
            "is_manual_override": a.is_manual_override,
        }
        for a in assign_result.scalars()
    ]

    # Consent records
    consent_result = await session.execute(
        select(ConsentRecord).where(ConsentRecord.doctor_id == doctor_id)
    )
    consents = [
        {
            "consent_type": c.consent_type,
            "version": c.consent_version,
            "granted": c.granted,
            "timestamp": c.created_at.isoformat(),
        }
        for c in consent_result.scalars()
    ]

    # Fairness stats
    history_result = await session.execute(
        select(
            func.sum(ScheduleHistory.total_shifts).label("total"),
            func.sum(ScheduleHistory.weekend_shifts).label("weekend"),
            func.sum(ScheduleHistory.night_shifts).label("night"),
            func.sum(ScheduleHistory.holiday_shifts).label("holiday"),
        ).where(ScheduleHistory.doctor_id == doctor_id)
    )
    row = history_result.one_or_none()
    fairness = {
        "total_shifts": row.total or 0 if row else 0,
        "weekend_shifts": row.weekend or 0 if row else 0,
        "night_shifts": row.night or 0 if row else 0,
        "holiday_shifts": row.holiday or 0 if row else 0,
    }

    return {
        "export_date": datetime.now(UTC).isoformat(),
        "doctor": {
            "id": str(doctor.id),
            "name": doctor.name,
            "email": doctor.email,
            "phone": doctor.phone,
            "seniority": doctor.seniority,
            "tags": doctor.tags,
        },
        "availability": availability,
        "assignments": assignments,
        "consent_records": consents,
        "fairness_stats": fairness,
    }
