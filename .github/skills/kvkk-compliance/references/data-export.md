# Data Export Endpoint

KVKK right of access / data portability. Doctors can download all their own data.

## Endpoint

`GET /api/v1/doctors/{doctor_id}/export` — doctor can export own data, admin can export any doctor in their org

## Response Format

```json
{
  "export_date": "2026-03-27T10:00:00Z",
  "doctor": {
    "id": "uuid",
    "name": "Dr. Example",
    "email": "doctor@example.com",
    "phone": "+90...",
    "seniority": 5,
    "tags": ["ICU-certified", "senior"],
    "created_at": "2025-01-01T00:00:00Z"
  },
  "availability": [
    {
      "date": "2026-04-01",
      "status": "blocked",
      "reason": "vacation"
    }
  ],
  "assignments": [
    {
      "schedule_id": "uuid",
      "date": "2026-03-15",
      "shift_type": "night",
      "is_manual_override": false
    }
  ],
  "consent_records": [
    {
      "consent_type": "data_processing",
      "version": "1.0",
      "granted": true,
      "timestamp": "2025-01-01T00:00:00Z"
    }
  ],
  "fairness_stats": {
    "total_shifts": 45,
    "weekend_shifts": 12,
    "night_shifts": 15,
    "holiday_shifts": 3
  }
}
```

## Implementation

```python
@router.get("/api/v1/doctors/{doctor_id}/export")
async def export_doctor_data(
    doctor_id: uuid.UUID,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
):
    # Authorization: doctor can only export own data, admin can export any in org
    if user.role == "doctor" and str(doctor_id) != user.sub:
        raise HTTPException(status_code=403, detail="Can only export own data")

    doctor = await session.get(Doctor, doctor_id)
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")

    # Gather all related data
    availability = await session.execute(
        select(Availability).where(Availability.doctor_id == doctor_id)
    )
    assignments = await session.execute(
        select(Assignment).where(Assignment.doctor_id == doctor_id)
    )
    consents = await session.execute(
        select(ConsentRecord).where(ConsentRecord.doctor_id == doctor_id)
    )
    history = await session.execute(
        select(ScheduleHistory).where(ScheduleHistory.doctor_id == doctor_id)
    )

    return {
        "export_date": datetime.now(UTC).isoformat(),
        "doctor": DoctorExportSchema.model_validate(doctor),
        "availability": [AvailabilitySchema.model_validate(a) for a in availability.scalars()],
        "assignments": [AssignmentSchema.model_validate(a) for a in assignments.scalars()],
        "consent_records": [ConsentSchema.model_validate(c) for c in consents.scalars()],
        "fairness_stats": _aggregate_fairness(history.scalars().all()),
    }
```

## Security

- RLS ensures the query only returns data from the user's org
- Doctor role can only export their own data (explicit check on `doctor_id == user.sub`)
- Admin can export any doctor's data within their org
- Response must NOT contain other doctors' data — verify in tests
- Audit log records the export action
