# Nobetçik — Developer Guide

## Quick Start

```bash
# Start the full stack (postgres, redis, backend, worker, frontend)
make dev

# In another terminal — run database migrations
make migrate

# Populate with test data
make seed
```

The backend runs at **http://localhost:8000** (API docs at `/api/docs`).
The frontend runs at **http://localhost:3000**.

---

## Dev Auth Bypass

In development (`APP_ENV=development`), you don't need Azure AD B2C. Instead, the backend accepts a `X-Dev-Auth` JSON header that simulates a JWT.

### Manual API Testing

```bash
# As admin of Org A
curl http://localhost:8000/api/v1/doctors \
  -H 'X-Dev-Auth: {"sub":"dev-admin-1","org_id":"00000000-0000-0000-0000-000000000a01","role":"admin","email":"admin@test.com"}'

# As a doctor
curl http://localhost:8000/api/v1/doctors/me \
  -H 'X-Dev-Auth: {"sub":"dev-00000000-0","org_id":"00000000-0000-0000-0000-000000000a01","role":"doctor","email":"doc@test.com"}'
```

### Frontend Dev Mode

When `NEXT_PUBLIC_DEV_AUTH=true` (set in docker-compose), the frontend skips MSAL entirely and sends `X-Dev-Auth` headers with the configured identity.

### Security

The dev auth bypass is **hard-blocked in production**. If `APP_ENV=production` and a request includes `X-Dev-Auth`, the server returns `403 Forbidden`.

---

## Seed Data

The seed script (`make seed`) creates:

| Entity | Org A (Ankara Üniversitesi) | Org B (İstanbul Tıp) |
|---|---|---|
| Doctors | 15 | 15 |
| Shift templates | 3 (Day, Night, Weekend Day) | 3 |
| Availability | ~30-40 blocked dates | ~30-40 |
| Holidays | 3 (Turkish national holidays) | 3 |
| Consent records | 15 | 15 |

### Fixed Org IDs (for dev auth)

- **Org A**: `00000000-0000-0000-0000-000000000a01`
- **Org B**: `00000000-0000-0000-0000-000000000b01`

### Doctor User IDs

Pattern: `dev-{org_hex}-{index}`. For example, `dev-00000000-0` is the first doctor in Org A.

---

## Makefile Commands

| Command | What it does |
|---|---|
| `make dev` | Start docker-compose (postgres, redis, backend, worker, frontend) |
| `make dev-down` | Stop all containers |
| `make migrate` | Run Alembic migrations against the running DB |
| `make seed` | Populate the DB with test data (2 orgs, ~15 doctors each) |
| `make test` | Run pytest (backend) + typecheck (frontend) |
| `make e2e` | Run Playwright E2E tests |
| `make lint` | Run ruff + eslint + typecheck |
| `make solver-debug` | Run a sample schedule generation with solver debug output |
| `make format` | Auto-format backend code with ruff |

---

## Solver Debug Mode

Set `SOLVER_DEBUG=true` (or use `make solver-debug`) to get detailed solver output:

- Every constraint added (name, parameter count)
- Solution metrics: objective value, solve time, conflicts, branches, optimality gap
- Model export as `.txt` (CP-SAT proto format)
- Per-doctor fairness breakdown in the response

---

## Dev Toolbar (Frontend)

When `NEXT_PUBLIC_DEV_AUTH=true`, a floating dev toolbar appears in the bottom-right corner. It provides:

- **Role switcher**: toggle between admin / scheduler / doctor
- **Org switcher**: switch between seeded test orgs
- **User switcher**: pick from seeded doctors

The toolbar is tree-shaken from production builds.

---

## Project Structure

```
/frontend/              Next.js SPA (static export, PWA, Capacitor-ready)
  src/app/              Pages (App Router)
  src/components/       React components (ui/, feature/, dev/)
  src/hooks/            Custom hooks (useAuth, etc.)
  src/lib/              Utilities (api client, msal config)
  public/               Static assets, PWA manifest

/backend/               FastAPI app + Celery worker
  app/
    config.py           Settings (env vars)
    main.py             FastAPI app entry point
    deps/               Dependencies (auth, db session)
    middleware/          Tenant RLS, audit log, PII logging
    models/             SQLAlchemy models
    schemas/            Pydantic request/response schemas
    routers/            API endpoints
    services/           Business logic (compliance, etc.)
  solver/               OR-Tools CP-SAT (Phase 2)
  tasks/                Celery tasks
  scripts/              Seed script, debug scripts
  alembic/              Database migrations
  tests/                pytest test suite

/e2e/                   Playwright E2E tests
/docs/                  Documentation (you are here)
```

---

## API Endpoints

All endpoints require authentication (dev auth bypass or B2C JWT).

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/health` | none | Health check |
| POST | `/api/v1/organizations` | any | Create org |
| GET | `/api/v1/organizations` | any | List orgs |
| GET | `/api/v1/doctors` | any | List doctors (PII filtered by role) |
| GET | `/api/v1/doctors/me` | any | Own profile |
| POST | `/api/v1/doctors` | admin | Create doctor |
| PATCH | `/api/v1/doctors/{id}` | admin/self | Update doctor |
| POST | `/api/v1/invitations` | admin | Invite a doctor |
| GET | `/api/v1/invitations` | admin | List invitations |
| POST | `/api/v1/shift-templates` | admin | Create shift template |
| GET | `/api/v1/shift-templates` | any | List shift templates |
| POST | `/api/v1/availability` | any | Submit availability (bulk) |
| GET | `/api/v1/availability/{doctor_id}` | any | Get doctor's availability |
| POST | `/api/v1/holidays` | admin | Create holiday |
| GET | `/api/v1/holidays` | any | List holidays |
| POST | `/api/v1/schedules/generate` | admin/scheduler | Generate schedule |
| GET | `/api/v1/schedules` | any | List schedules |
| GET | `/api/v1/schedules/{id}/assignments` | any | Get schedule assignments |
| PATCH | `/api/v1/schedules/{id}/publish` | admin/scheduler | Publish draft schedule |
| POST | `/api/v1/consent` | any | Record KVKK consent |
| POST | `/api/v1/doctors/{id}/forget` | admin | Right-to-erasure (anonymize) |
| GET | `/api/v1/doctors/{id}/export` | admin/self | Export doctor's data (KVKK) |

---

## Roles

| Role | Roster | Schedules | Org Settings | Invitations | Own Data |
|---|---|---|---|---|---|
| admin | full CRUD | generate/edit/publish | full | create/manage | yes |
| scheduler | read | generate/edit/publish | read | no | yes |
| doctor | read (names only) | read (own + published) | no | no | yes |
