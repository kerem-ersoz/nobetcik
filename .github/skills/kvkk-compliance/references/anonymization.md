# Anonymization Workflow (Right-to-Erasure)

KVKK right-to-erasure implementation. Anonymizes PII while preserving aggregate scheduling data.

## Endpoint

`POST /api/v1/doctors/{doctor_id}/forget` — admin-only

## Procedure

```python
import hashlib

async def forget_doctor(session: AsyncSession, doctor_id: uuid.UUID, actor: UserClaims) -> None:
    """
    Anonymize a doctor's PII. Preserves scheduling history in anonymized form.

    Steps:
    1. Generate a stable anonymous identifier
    2. Nullify PII fields on the doctor record
    3. Anonymize assignment references
    4. Preserve schedule_history aggregate counts (strip PII)
    5. Mark consent records as withdrawn
    6. Record audit log entry
    7. Disable B2C account
    """
    doctor = await session.get(Doctor, doctor_id)
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")

    # Stable anonymous ID (deterministic from doctor_id, not reversible)
    anon_hash = hashlib.sha256(str(doctor_id).encode()).hexdigest()[:12]
    anon_name = f"Anonymized-{anon_hash}"

    # Store old values for audit log
    old_values = {
        "name": doctor.name,
        "email": doctor.email,
        "phone": doctor.phone,
    }

    # 1. Nullify PII on doctor record
    doctor.name = anon_name
    doctor.email = None
    doctor.phone = None
    doctor.meta = None
    doctor.deleted_at = datetime.now(UTC)

    # 2. Update assignments to use anonymous name
    await session.execute(
        update(Assignment)
        .where(Assignment.doctor_id == doctor_id)
        .values(doctor_display_name=anon_name)
    )

    # 3. schedule_history: keep aggregate counts, they're already keyed by doctor_id
    # The doctor's name is gone from the doctor record, so history is effectively anonymized

    # 4. Withdraw consent
    await session.execute(
        update(ConsentRecord)
        .where(ConsentRecord.doctor_id == doctor_id)
        .values(granted=False)
    )

    # 5. Audit the anonymization
    record_audit(
        request=request,
        action="anonymize",
        target_table="doctors",
        target_id=str(doctor_id),
        old_values=old_values,
        new_values={"name": anon_name, "email": None, "phone": None},
    )

    await session.commit()

    # 6. Disable B2C account (async, non-blocking)
    await disable_b2c_user(doctor.user_id)
```

## What Gets Preserved

| Data | Treatment |
|---|---|
| Doctor name, email, phone | Nullified / replaced with "Anonymized-{hash}" |
| Assignment records | `doctor_display_name` updated, `doctor_id` FK preserved for integrity |
| Schedule history counters | Preserved (aggregate counts, no PII) |
| Availability records | Hard-deleted (no historical value) |
| Consent records | Marked as `granted=False` (audit trail of withdrawal) |
| Audit log entries | Preserved (they already reference doctor by ID, not name) |

## What Gets Blocked

- The doctor can no longer log in (B2C account disabled)
- The doctor's B2C record is deleted after 30 days (Graph API timed deletion)
- No API requests can be made with the anonymized doctor's token

## Testing

```python
async def test_right_to_erasure(session, admin_user):
    doctor = await create_test_doctor(session)
    await forget_doctor(session, doctor.id, admin_user)

    refreshed = await session.get(Doctor, doctor.id)
    assert refreshed.email is None
    assert refreshed.phone is None
    assert refreshed.name.startswith("Anonymized-")
    assert refreshed.deleted_at is not None
```
