import uuid

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps.auth import CurrentUser, RequireAdmin
from app.deps.db import get_session
from app.middleware.audit import record_audit
from app.models.doctor import Doctor
from app.schemas.doctor import DoctorCreate, DoctorPublicRead, DoctorRead, DoctorUpdate

router = APIRouter(prefix="/api/v1/doctors", tags=["doctors"])


@router.get("", response_model=list[DoctorRead])
async def list_doctors(
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> list[Doctor]:
    result = await session.execute(
        select(Doctor).where(Doctor.deleted_at.is_(None))
    )
    doctors = list(result.scalars().all())
    # PII filtering: doctors only see public data of co-workers
    if user.role == "doctor":
        return [DoctorPublicRead.model_validate(d) for d in doctors]  # type: ignore[return-value]
    return doctors


@router.get("/me", response_model=DoctorRead)
async def get_my_profile(
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> Doctor:
    result = await session.execute(
        select(Doctor).where(Doctor.user_id == user.sub)
    )
    doctor = result.scalar_one_or_none()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor profile not found")
    return doctor


@router.post("", response_model=DoctorRead)
async def create_doctor(
    body: DoctorCreate,
    user: CurrentUser,
    _: RequireAdmin,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> Doctor:
    doctor = Doctor(
        org_id=uuid.UUID(user.org_id),
        user_id=f"manual-{uuid.uuid4()}",
        name=body.name,
        email=body.email,
        phone=body.phone,
        seniority=body.seniority,
        tags=body.tags,
    )
    session.add(doctor)
    await session.commit()
    await session.refresh(doctor)
    record_audit(request, "create", "doctors", str(doctor.id))
    return doctor


@router.get("/{doctor_id}", response_model=DoctorRead)
async def get_doctor(
    doctor_id: uuid.UUID,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> Doctor:
    doctor = await session.get(Doctor, doctor_id)
    if not doctor or doctor.is_deleted:
        raise HTTPException(status_code=404, detail="Doctor not found")
    if user.role == "doctor" and doctor.user_id != user.sub:
        return DoctorPublicRead.model_validate(doctor)  # type: ignore[return-value]
    return doctor


@router.patch("/{doctor_id}", response_model=DoctorRead)
async def update_doctor(
    doctor_id: uuid.UUID,
    body: DoctorUpdate,
    user: CurrentUser,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> Doctor:
    doctor = await session.get(Doctor, doctor_id)
    if not doctor or doctor.is_deleted:
        raise HTTPException(status_code=404, detail="Doctor not found")

    # Doctors can only update their own meta; admin/scheduler can update anything
    if user.role == "doctor" and doctor.user_id != user.sub:
        raise HTTPException(status_code=403, detail="Insufficient permissions")

    update_data = body.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(doctor, field, value)

    await session.commit()
    await session.refresh(doctor)
    record_audit(request, "update", "doctors", str(doctor.id))
    return doctor
