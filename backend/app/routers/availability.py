import uuid

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps.auth import CurrentUser
from app.deps.db import get_session
from app.middleware.audit import record_audit
from app.models.availability import Availability
from app.models.doctor import Doctor
from app.schemas.availability import AvailabilityBulkCreate, AvailabilityRead

router = APIRouter(prefix="/api/v1/availability", tags=["availability"])


@router.post("", response_model=list[AvailabilityRead])
async def submit_availability(
    body: AvailabilityBulkCreate,
    user: CurrentUser,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> list[Availability]:
    # Find the doctor record for the current user
    result = await session.execute(
        select(Doctor).where(Doctor.user_id == user.sub)
    )
    doctor = result.scalar_one_or_none()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor profile not found")

    created = []
    for entry in body.entries:
        avail = Availability(
            org_id=uuid.UUID(user.org_id),
            doctor_id=doctor.id,
            date=entry.date,
            status=entry.status,
            reason=entry.reason,
        )
        session.add(avail)
        created.append(avail)

    await session.commit()
    for a in created:
        await session.refresh(a)
    record_audit(request, "create", "availability", str(doctor.id))
    return created


@router.get("/{doctor_id}", response_model=list[AvailabilityRead])
async def get_doctor_availability(
    doctor_id: uuid.UUID,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> list[Availability]:
    result = await session.execute(
        select(Availability).where(Availability.doctor_id == doctor_id)
    )
    return list(result.scalars().all())


@router.delete("/{availability_id}", status_code=204)
async def delete_availability(
    availability_id: uuid.UUID,
    user: CurrentUser,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> None:
    avail = await session.get(Availability, availability_id)
    if not avail:
        raise HTTPException(status_code=404, detail="Availability entry not found")
    # Doctors can only delete their own
    if user.role == "doctor":
        result = await session.execute(
            select(Doctor).where(Doctor.user_id == user.sub)
        )
        doctor = result.scalar_one_or_none()
        if not doctor or avail.doctor_id != doctor.id:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
    await session.delete(avail)
    await session.commit()
    record_audit(request, "delete", "availability", str(availability_id))
