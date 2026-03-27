from collections.abc import AsyncGenerator

from fastapi import Request
from sqlalchemy import create_engine, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import settings

engine = create_async_engine(settings.database_url, echo=settings.debug, pool_size=10)
async_session_factory = async_sessionmaker(engine, expire_on_commit=False)

# Sync engine for Celery workers
sync_engine = create_engine(settings.sync_database_url, pool_size=5)
sync_session_factory = sessionmaker(sync_engine, expire_on_commit=False)


async def get_session(request: Request) -> AsyncGenerator[AsyncSession, None]:
    async with async_session_factory() as session:
        org_id = getattr(request.state, "org_id", None)
        if org_id:
            await session.execute(
                text("SET app.current_org = :org_id"),
                {"org_id": str(org_id)},
            )
        yield session


def get_sync_session() -> Session:
    """Create a sync session for use in Celery tasks."""
    return sync_session_factory()


# Separate session for audit logs (no RLS context — audit is cross-org)
async def get_audit_session() -> AsyncGenerator[AsyncSession, None]:
    async with async_session_factory() as session:
        yield session
