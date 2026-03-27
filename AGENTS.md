# Nobetçik — Project Guidelines

Multi-tenant PWA for automated, fair hospital on-call scheduling with constraint-based optimization (OR-Tools CP-SAT). Capacitor-ready for app store distribution.

## Tech Stack

- **Frontend**: Next.js (App Router, static export), TypeScript strict, Tailwind CSS, shadcn/ui, SWR/TanStack Query
- **Backend**: Python 3.12+, FastAPI, SQLAlchemy (async), Pydantic v2, Celery
- **Database**: PostgreSQL with Row-Level Security (RLS) for tenant isolation
- **Solver**: Google OR-Tools CP-SAT
- **Queue**: Celery + Redis (Azure Managed Redis in prod)
- **Auth**: Azure AD B2C (JWT), MSAL.js on frontend
- **Infra**: Azure (Container Apps, Static Web Apps, PostgreSQL Flexible Server, Azure Managed Redis)

## Monorepo Structure

```
/frontend/          → Next.js SPA (static export, PWA, Capacitor-ready)
/backend/           → FastAPI app + Celery worker + solver
/e2e/               → Playwright E2E tests
/docs/              → Human-readable documentation
/.github/           → Workflows, skills, instructions
docker-compose.yml  → Local dev (postgres, redis, backend, worker, frontend)
Makefile            → Dev commands (dev, seed, test, e2e, lint, solver-debug)
```

## Architecture Conventions

### Multi-Tenancy

Every table with tenant-scoped data has an `org_id` column. Tenant isolation is enforced structurally via PostgreSQL Row-Level Security — not application logic. The RLS context middleware extracts `org_id` from the authenticated JWT and sets `SET app.current_org` on the DB session. Even if application-level checks are bypassed, RLS prevents cross-tenant data access.

### API Versioning

All API endpoints use the `/api/v1/` prefix. Breaking changes go in `/api/v2/`.

### JSONB Meta Columns

Extensible tables (`doctors`, `shift_templates`, `organizations`) include a `meta JSONB` column. New experimental fields go here first. Promote to real columns once they stabilize. This avoids a migration for every prototype iteration.

### Soft Deletes

`doctors` and `organizations` use soft deletes (`deleted_at` timestamp). Medical scheduling history must not be hard-deleted. A separate right-to-erasure flow handles KVKK anonymization.

### Auth — Azure AD B2C

Authentication is delegated to Azure AD B2C. The app never stores passwords. JWT claims include `sub` (user ID), `extension_org_id` (tenant), `extension_role` (admin/scheduler/doctor), and `email`. In dev mode (`APP_ENV=development`), a `X-Dev-Auth` header bypass replaces real JWT validation — this is hard-blocked in production.

### Roles

- **admin**: full org management, scheduling, invitations, erasure
- **scheduler**: generate/edit/publish schedules, view roster + fairness
- **doctor**: view own schedule, submit availability, export own data

### KVKK Compliance

Turkish data protection law (KVKK) applies. All write operations are captured in an append-only `audit_logs` table. PII (name, email, phone) is never logged — use doctor IDs only. Consent is tracked at signup. Right-to-erasure anonymizes PII while preserving aggregate fairness stats.

## Build & Dev Commands

```bash
make dev             # Start docker-compose (postgres, redis, backend, worker, frontend)
make seed            # Populate DB with realistic test data (2 orgs, ~15 doctors each)
make test            # Run all unit + compliance tests (pytest + vitest)
make e2e             # Run Playwright E2E suite against local docker-compose
make lint            # ruff + mypy + eslint + tsc
make solver-debug    # Run sample schedule generation with debug output
```

## Key Decisions

- CP-SAT solver handles 60 doctors × 31 days in seconds — no need for greedy heuristics
- PWA-first with Capacitor wrapper for app stores (not React Native)
- No SSR — static export for Capacitor compatibility, all data fetching client-side
- Constraint registry pattern — each solver constraint is a pluggable function
- Azure West Europe region — KVKK cross-border transfer via Microsoft DPA
