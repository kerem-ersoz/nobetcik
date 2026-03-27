# Consent Record Schema

Tracks explicit KVKK consent from doctors at signup.

## Model

```python
class ConsentRecord(Base, TimestampMixin):
    __tablename__ = "consent_records"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    doctor_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("doctors.id"), index=True)
    consent_type: Mapped[str] = mapped_column(String(100))  # "data_processing", "scheduling"
    consent_version: Mapped[str] = mapped_column(String(50))  # "1.0", "1.1" — bumped when privacy notice changes
    granted: Mapped[bool] = mapped_column(default=True)
    ip_address: Mapped[str | None] = mapped_column(String(45))  # IPv4 or IPv6
    user_agent: Mapped[str | None] = mapped_column(String(500))
```

## Consent Flow

1. Doctor clicks invitation link → B2C signup page
2. After setting password, redirected to app
3. On first login, app shows privacy notice + consent form (versioned)
4. Doctor accepts → `POST /api/v1/consent` creates `ConsentRecord`
5. Backend checks for valid consent before allowing any further API calls

## Enforcement

```python
async def require_consent(user: CurrentUser, session: AsyncSession) -> None:
    """Block API access if doctor hasn't consented to current version."""
    result = await session.execute(
        select(ConsentRecord)
        .where(ConsentRecord.doctor_id == user.sub)
        .where(ConsentRecord.consent_type == "data_processing")
        .where(ConsentRecord.consent_version == CURRENT_CONSENT_VERSION)
        .where(ConsentRecord.granted == True)
    )
    if result.scalar_one_or_none() is None:
        raise HTTPException(status_code=403, detail="Consent required")
```

## Version Bumping

When the privacy notice changes:
1. Update `CURRENT_CONSENT_VERSION` constant
2. All doctors see the consent form again on next login
3. Old consent records are preserved (audit trail) — new records created for new version
