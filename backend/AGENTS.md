# Backend Guidelines

Python 3.12+ FastAPI backend with SQLAlchemy async ORM, Pydantic v2 schemas, and Celery task queue.

## Code Style

- **Formatter**: ruff format
- **Linter**: ruff check (replaces flake8, isort, pyupgrade)
- **Type checker**: mypy (strict mode)
- **Import order**: stdlib → third-party → local, enforced by ruff

## FastAPI Conventions

- Routers live in `app/routers/`, one file per resource (e.g., `doctors.py`, `schedules.py`)
- Use dependency injection for auth, DB sessions, and tenant context — never access these directly
- Request/response schemas are Pydantic v2 models in `app/schemas/`
- Use `Annotated[Type, Depends(...)]` syntax for dependencies, not default parameter values
- Return Pydantic models from endpoints, not dicts
- All endpoints under `/api/v1/` prefix
- Use `HTTPException` for error responses with appropriate status codes
- Background tasks via Celery, not FastAPI's `BackgroundTasks` (Celery supports distributed locking)

## SQLAlchemy Conventions

- Async engine and sessions (`create_async_engine`, `AsyncSession`)
- Models in `app/models/`, one file per table or closely related group
- Use `Mapped[]` and `mapped_column()` for column definitions (SQLAlchemy 2.0 style)
- Every tenant-scoped model includes `org_id: Mapped[uuid.UUID]` column
- Relationships use `relationship()` with explicit `back_populates`
- No raw SQL in application code — use the ORM. Exception: RLS `SET` commands in middleware

## Pydantic v2 Conventions

- Use `model_config = ConfigDict(from_attributes=True)` for ORM compatibility
- Separate schemas for create, update, and read operations (e.g., `DoctorCreate`, `DoctorUpdate`, `DoctorRead`)
- Use `Field()` for validation constraints, not custom validators when avoidable
- JSONB `meta` fields typed as `dict[str, Any] | None`

## Database & Migrations

- Alembic for all schema changes — never modify the DB manually
- One migration per concern (don't mix unrelated changes)
- All migrations must be reversible (`downgrade` must work)
- Soft deletes on `doctors` and `organizations` via `deleted_at: Mapped[datetime | None]`
- RLS policies enforced at DB level — see the `db-schema` skill for templates

## Error Handling

- Let FastAPI's exception handlers manage HTTP errors
- Use `HTTPException` with specific status codes (400, 401, 403, 404, 409, 422)
- Never expose internal error details to the client
- Never log PII (name, email, phone) — log doctor IDs only
- Structured logging via Python's `logging` module with JSON formatter

## Testing

- pytest with `pytest-asyncio` for async test support
- Use factory functions or fixtures for test data, not raw SQL inserts
- Each test gets an isolated DB transaction that rolls back
- Compliance tests (audit log, PII scrubbing, consent, erasure) are part of the main pytest suite
- Test files mirror the source structure: `tests/routers/test_doctors.py`, `tests/solver/test_engine.py`

## Typing

- All function signatures fully typed (parameters and return types)
- Use `collections.abc` types (`Sequence`, `Mapping`) over `typing` equivalents
- Use `X | Y` union syntax, not `Union[X, Y]` or `Optional[X]`
- Use `uuid.UUID` for IDs, not strings
