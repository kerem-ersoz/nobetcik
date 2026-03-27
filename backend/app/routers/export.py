import io
import uuid
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps.auth import CurrentUser
from app.deps.db import get_session
from app.models.doctor import Doctor
from app.models.schedule import Assignment, Schedule
from app.models.shift_template import ShiftTemplate

router = APIRouter(prefix="/api/v1/export", tags=["export"])


@router.get("/schedules/{schedule_id}/csv")
async def export_schedule_csv(
    schedule_id: uuid.UUID,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> StreamingResponse:
    """Export schedule as CSV."""
    schedule = await session.get(Schedule, schedule_id)
    if not schedule:
        raise HTTPException(status_code=404, detail="Schedule not found")

    assignments = (
        await session.execute(
            select(Assignment).where(Assignment.schedule_id == schedule_id).order_by(Assignment.date)
        )
    ).scalars().all()

    doctor_ids = {a.doctor_id for a in assignments}
    template_ids = {a.shift_template_id for a in assignments}

    doctors = {
        d.id: d
        for d in (
            await session.execute(select(Doctor).where(Doctor.id.in_(doctor_ids)))
        ).scalars().all()
    }
    templates = {
        t.id: t
        for t in (
            await session.execute(select(ShiftTemplate).where(ShiftTemplate.id.in_(template_ids)))
        ).scalars().all()
    }

    buf = io.StringIO()
    buf.write("Tarih,Doktor,Nöbet Tipi,Gece,Manuel Değişiklik\n")
    for a in assignments:
        doc = doctors.get(a.doctor_id)
        tmpl = templates.get(a.shift_template_id)
        buf.write(
            f"{a.date},{doc.name if doc else a.doctor_id},"
            f"{tmpl.name if tmpl else a.shift_template_id},"
            f"{'Evet' if tmpl and tmpl.is_night else 'Hayır'},"
            f"{'Evet' if a.is_manual_override else 'Hayır'}\n"
        )

    buf.seek(0)
    period = schedule.month_start.strftime("%Y-%m")
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="nobet_{period}.csv"'},
    )


@router.get("/doctors/{doctor_id}/ical")
async def export_doctor_ical(
    doctor_id: uuid.UUID,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> StreamingResponse:
    """Export a doctor's on-call assignments as iCalendar (.ics) file."""
    # Doctors can only export their own; admins/schedulers can export any
    doctor = await session.get(Doctor, doctor_id)
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")

    if user.role == "doctor" and user.sub != str(getattr(doctor, "user_id", None)):
        raise HTTPException(status_code=403, detail="Can only export own schedule")

    # Get all assignments for this doctor from published schedules
    result = await session.execute(
        select(Assignment, Schedule, ShiftTemplate)
        .join(Schedule, Assignment.schedule_id == Schedule.id)
        .join(ShiftTemplate, Assignment.shift_template_id == ShiftTemplate.id)
        .where(Assignment.doctor_id == doctor_id)
        .where(Schedule.status == "published")
        .order_by(Assignment.date)
    )
    rows = result.all()

    cal_lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Nobetcik//OnCall//TR",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        f"X-WR-CALNAME:Nöbet - {doctor.name}",
    ]

    for assignment, schedule, template in rows:
        dt_start = datetime.combine(assignment.date, datetime.min.time())
        if template.is_night:
            dt_start = dt_start.replace(hour=17)
            dt_end = dt_start + timedelta(hours=16)
        else:
            dt_start = dt_start.replace(hour=8)
            dt_end = dt_start + timedelta(hours=9)

        uid = f"{assignment.id}@nobetcik.com"
        cal_lines.extend([
            "BEGIN:VEVENT",
            f"UID:{uid}",
            f"DTSTART:{dt_start.strftime('%Y%m%dT%H%M%S')}",
            f"DTEND:{dt_end.strftime('%Y%m%dT%H%M%S')}",
            f"SUMMARY:Nöbet - {template.name}",
            f"DESCRIPTION:Nöbet tipi: {template.name}",
            "STATUS:CONFIRMED",
            "END:VEVENT",
        ])

    cal_lines.append("END:VCALENDAR")
    content = "\r\n".join(cal_lines) + "\r\n"

    return StreamingResponse(
        iter([content]),
        media_type="text/calendar",
        headers={"Content-Disposition": f'attachment; filename="nobet_{doctor.name}.ics"'},
    )
