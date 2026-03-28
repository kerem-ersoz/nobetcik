"""
Seed script — populates the database with realistic test data.

Usage: python -m scripts.seed
Or via docker: docker compose exec backend python -m scripts.seed
Or via make: make seed
"""

import asyncio
import uuid
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.config import settings
from app.models.base import Base
from app.models.availability import Availability
from app.models.consent import ConsentRecord
from app.models.doctor import Doctor
from app.models.holiday import Holiday
from app.models.invitation import Invitation
from app.models.organization import Organization
from app.models.schedule import Assignment, Schedule
from app.models.schedule_history import ScheduleHistory
from app.models.shift_template import ShiftTemplate

# Fixed UUIDs for predictable dev auth
ORG_A_ID = uuid.UUID("00000000-0000-0000-0000-000000000a01")
ORG_B_ID = uuid.UUID("00000000-0000-0000-0000-000000000b01")

TAGS_POOL = ["ICU-certified", "senior", "ER-trained", "pediatrics", "surgery", "cardiology"]

DOCTOR_NAMES_A = [
    "Dr. Ayşe Yılmaz", "Dr. Mehmet Kaya", "Dr. Zeynep Demir", "Dr. Ali Çelik",
    "Dr. Fatma Şahin", "Dr. Mustafa Öztürk", "Dr. Elif Arslan", "Dr. Hasan Doğan",
    "Dr. Merve Aydın", "Dr. İbrahim Koç", "Dr. Seda Yıldız", "Dr. Emre Karaca",
    "Dr. Büşra Polat", "Dr. Oğuz Aksoy", "Dr. Deniz Taş",
]
DOCTOR_NAMES_B = [
    "Dr. Canan Güneş", "Dr. Burak Acar", "Dr. Pınar Korkmaz", "Dr. Serkan Bulut",
    "Dr. Gülşen Ünal", "Dr. Volkan Eren", "Dr. Serap Yalçın", "Dr. Kaan Özkan",
    "Dr. Neslihan Kurt", "Dr. Murat Şimşek", "Dr. Sibel Çetin", "Dr. Baran Tekin",
    "Dr. Didem Ateş", "Dr. Cem Kaplan", "Dr. Hande Koçak",
]


def _make_doctors(names: list[str], org_id: uuid.UUID) -> list[Doctor]:
    doctors = []
    for i, name in enumerate(names):
        tags: list[str] = []
        # ~half the doctors are ICU-certified (needed for ICU shift coverage)
        if i % 2 == 0:
            tags.append("ICU-certified")
        if i % 3 == 0:
            tags.append("senior")
        # Add specialty tags
        specialty = TAGS_POOL[2 + (i % 4)]  # ER-trained, pediatrics, surgery, cardiology
        tags.append(specialty)
        doctors.append(
            Doctor(
                id=uuid.uuid5(org_id, name),
                org_id=org_id,
                user_id=f"dev-{org_id.hex[-4:]}-{i}",
                name=name,
                email=f"{name.lower().replace(' ', '.').replace('dr.', '').strip('.')}@test.example.com",
                phone=f"+90555{hash(name) % 10000000:07d}",
                seniority=i % 5 + 1,
                tags=tags,
            )
        )
    return doctors


def _make_shift_templates(org_id: uuid.UUID) -> list[ShiftTemplate]:
    return [
        ShiftTemplate(
            org_id=org_id,
            name="Nöbet",
            description="24 saat nöbet",
            is_night=False,
            required_count=1,
            required_tags=None,
        ),
        ShiftTemplate(
            org_id=org_id,
            name="Yoğun Bakım Nöbeti",
            description="24 saat yoğun bakım nöbeti",
            is_night=False,
            required_count=1,
            required_tags=["ICU-certified"],
        ),
    ]


def _make_availability(doctors: list[Doctor], org_id: uuid.UUID) -> list[Availability]:
    entries = []
    base_date = date(2026, 4, 1)
    for i, doc in enumerate(doctors):
        # Each doctor blocks 3-5 random-ish days
        for offset in range(i % 3 + 2, 28, 7 + (i % 3)):
            entries.append(
                Availability(
                    org_id=org_id,
                    doctor_id=doc.id,
                    date=base_date + timedelta(days=offset),
                    status="blocked",
                    reason="Personal leave" if i % 2 == 0 else "Conference",
                )
            )
    return entries


def _make_holidays(org_id: uuid.UUID) -> list[Holiday]:
    return [
        Holiday(org_id=org_id, date=date(2026, 4, 23), name="Ulusal Egemenlik ve Çocuk Bayramı"),
        Holiday(org_id=org_id, date=date(2026, 5, 1), name="Emek ve Dayanışma Günü"),
        Holiday(org_id=org_id, date=date(2026, 5, 19), name="Atatürk'ü Anma, Gençlik ve Spor Bayramı"),
    ]


def _make_consents(doctors: list[Doctor]) -> list[ConsentRecord]:
    return [
        ConsentRecord(
            doctor_id=doc.id,
            consent_type="data_processing",
            consent_version="1.0",
            granted=True,
            ip_address="127.0.0.1",
        )
        for doc in doctors
    ]


async def seed() -> None:
    engine = create_async_engine(settings.database_url)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, expire_on_commit=False)
    async with session_factory() as session:
        # Check if already seeded
        result = await session.execute(text("SELECT count(*) FROM organizations"))
        count = result.scalar()
        if count and count > 0:
            print("Database already seeded. Skipping.")
            return

        # Organizations
        org_a = Organization(id=ORG_A_ID, name="Ankara Üniversitesi Hastanesi", slug="ankara-uni")
        org_b = Organization(id=ORG_B_ID, name="İstanbul Tıp Merkezi", slug="istanbul-tip")
        session.add_all([org_a, org_b])

        # Doctors
        docs_a = _make_doctors(DOCTOR_NAMES_A, ORG_A_ID)
        docs_b = _make_doctors(DOCTOR_NAMES_B, ORG_B_ID)
        session.add_all(docs_a + docs_b)
        await session.flush()

        # Shift templates
        templates_a = _make_shift_templates(ORG_A_ID)
        templates_b = _make_shift_templates(ORG_B_ID)
        session.add_all(templates_a + templates_b)

        # Availability
        avail_a = _make_availability(docs_a, ORG_A_ID)
        avail_b = _make_availability(docs_b, ORG_B_ID)
        session.add_all(avail_a + avail_b)

        # Holidays
        holidays = _make_holidays(ORG_A_ID) + _make_holidays(ORG_B_ID)
        session.add_all(holidays)

        # Consent records
        consents = _make_consents(docs_a) + _make_consents(docs_b)
        session.add_all(consents)

        await session.commit()

    print(f"Seeded: 2 orgs, {len(docs_a)} + {len(docs_b)} doctors, "
          f"{len(templates_a)} + {len(templates_b)} shift templates, "
          f"{len(avail_a)} + {len(avail_b)} availability entries, "
          f"{len(holidays)} holidays, {len(consents)} consent records")

    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(seed())
