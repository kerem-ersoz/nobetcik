import asyncio
from logging.config import fileConfig

from alembic import context
from sqlalchemy import pool
from sqlalchemy.ext.asyncio import async_engine_from_config

from app.config import settings

# Import all models so Alembic sees them
from app.models.base import Base
from app.models.organization import Organization  # noqa: F401
from app.models.doctor import Doctor  # noqa: F401
from app.models.shift_template import ShiftTemplate  # noqa: F401
from app.models.availability import Availability  # noqa: F401
from app.models.holiday import Holiday  # noqa: F401
from app.models.schedule import Schedule, Assignment  # noqa: F401
from app.models.schedule_history import ScheduleHistory  # noqa: F401
from app.models.invitation import Invitation  # noqa: F401
from app.models.consent import ConsentRecord  # noqa: F401
from app.models.audit_log import AuditLog  # noqa: F401
from app.models.retention import DataRetentionPolicy  # noqa: F401

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    url = settings.database_url
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection) -> None:
    context.configure(connection=connection, target_metadata=target_metadata)
    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations() -> None:
    configuration = config.get_section(config.config_ini_section, {})
    configuration["sqlalchemy.url"] = settings.database_url
    connectable = async_engine_from_config(
        configuration,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)
    await connectable.dispose()


def run_migrations_online() -> None:
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
