import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.deps.auth import CurrentUser, RequireAdmin
from app.deps.db import get_session
from app.middleware.audit import record_audit
from app.models.consent import ConsentRecord
from app.models.doctor import Doctor
from app.schemas.compliance import ConsentCreate, ConsentRead
from app.services.compliance import anonymize_doctor, export_doctor_data

router = APIRouter(prefix="/api/v1", tags=["compliance"])


@router.post("/consent", response_model=ConsentRead)
async def record_consent(
    body: ConsentCreate,
    user: CurrentUser,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> ConsentRecord:
    result = await session.execute(
        select(Doctor).where(Doctor.user_id == user.sub)
    )
    doctor = result.scalar_one_or_none()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor profile not found")

    consent = ConsentRecord(
        doctor_id=doctor.id,
        consent_type=body.consent_type,
        consent_version=settings.current_consent_version,
        granted=True,
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent"),
    )
    session.add(consent)
    await session.commit()
    await session.refresh(consent)
    record_audit(request, "create", "consent_records", str(consent.id))
    return consent


@router.post("/doctors/{doctor_id}/forget", status_code=200)
async def forget_doctor(
    doctor_id: uuid.UUID,
    user: CurrentUser,
    _: RequireAdmin,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> dict:
    result = await anonymize_doctor(session, doctor_id)
    if "error" in result:
        raise HTTPException(status_code=404, detail="Doctor not found")
    record_audit(
        request,
        "anonymize",
        "doctors",
        str(doctor_id),
        old_values=result.get("old_values"),
        new_values={"name": result["anonymized_as"]},
    )
    return {"status": "anonymized", "anonymized_as": result["anonymized_as"]}


@router.get("/doctors/{doctor_id}/export")
async def export_data(
    doctor_id: uuid.UUID,
    user: CurrentUser,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> dict:
    # Doctors can only export own data
    if user.role == "doctor":
        result = await session.execute(
            select(Doctor).where(Doctor.user_id == user.sub)
        )
        doctor = result.scalar_one_or_none()
        if not doctor or doctor.id != doctor_id:
            raise HTTPException(status_code=403, detail="Can only export own data")

    data = await export_doctor_data(session, doctor_id)
    if "error" in data:
        raise HTTPException(status_code=404, detail="Doctor not found")

    record_audit(request, "export", "doctors", str(doctor_id))
    return data
