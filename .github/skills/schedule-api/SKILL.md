---
name: schedule-api
description: "Schedule generation and re-optimization API. Use when building the async schedule generation endpoint, Celery task with per-org locking, SSE progress streaming, re-optimization with locked assignments, or the draft/publish workflow."
---

# Schedule API Skill

## When to Use

- Building or modifying the schedule generation endpoint
- Implementing the Celery task for async solving
- Setting up per-org distributed locking (prevent concurrent solves)
- Implementing SSE (Server-Sent Events) for solve progress
- Building the re-optimization flow (lock assignments, re-solve)
- Implementing the draft → publish workflow

## Architecture

```
POST /api/v1/schedules/generate
  → Creates schedule record (status: generating)
  → Enqueues Celery task with schedule_id
  → Returns schedule_id + SSE endpoint URL

GET /api/v1/schedules/{id}/progress (SSE)
  → Streams solver progress events until complete

POST /api/v1/schedules/{id}/re-optimize
  → Accepts locked assignments
  → Enqueues re-solve task with locks as hard constraints

PATCH /api/v1/schedules/{id}/publish
  → Transitions status: draft → published
  → Updates fairness history
```

## Reference Files

- [Celery Task Pattern](./references/celery-task-pattern.md) — Async task with per-org locking
- [SSE Endpoint](./references/sse-endpoint.md) — Server-Sent Events for solve progress
