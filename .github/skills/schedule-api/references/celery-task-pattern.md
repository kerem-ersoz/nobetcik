# Celery Task Pattern

Async schedule generation with per-org distributed locking.

## Task (`backend/tasks/schedule.py`)

```python
import redis
from celery import shared_task
from contextlib import contextmanager

from solver.engine import build_and_solve
from solver.types import SolverContext


LOCK_TIMEOUT = 120  # seconds — max time a solve can hold the lock
LOCK_PREFIX = "solve_lock:org:"


@contextmanager
def org_solve_lock(redis_client: redis.Redis, org_id: str):
    """
    Distributed lock: at most 1 concurrent solve per org.
    Other orgs can solve independently.
    """
    lock_key = f"{LOCK_PREFIX}{org_id}"
    lock = redis_client.lock(lock_key, timeout=LOCK_TIMEOUT, blocking_timeout=5)

    if not lock.acquire(blocking=True):
        raise SolveLockError(f"Another solve is already running for org {org_id}")

    try:
        yield lock
    finally:
        try:
            lock.release()
        except redis.exceptions.LockNotOwnedError:
            pass  # Lock expired, already released


class SolveLockError(Exception):
    pass


@shared_task(bind=True, max_retries=0)
def generate_schedule_task(self, schedule_id: str, org_id: str) -> dict:
    """
    Celery task that:
    1. Acquires per-org lock (prevents concurrent solves for same org)
    2. Loads context from DB (doctors, availability, templates, fairness history)
    3. Runs the CP-SAT solver
    4. Saves assignments to DB
    5. Updates schedule status
    6. Publishes progress events to Redis (for SSE endpoint)
    """
    redis_client = redis.from_url(os.environ["REDIS_URL"])

    try:
        with org_solve_lock(redis_client, org_id):
            # Update status
            _update_schedule_status(schedule_id, "solving")
            _publish_progress(redis_client, schedule_id, {"stage": "solving"})

            # Load context
            context = _load_solver_context(schedule_id, org_id)
            _publish_progress(redis_client, schedule_id, {"stage": "model_built"})

            # Solve
            result = build_and_solve(context)
            _publish_progress(redis_client, schedule_id, {
                "stage": "solved",
                "status": result.status,
                "solve_time": result.solve_time_seconds,
            })

            if result.status in ("OPTIMAL", "FEASIBLE"):
                _save_assignments(schedule_id, result.assignments)
                _update_schedule_status(schedule_id, "draft")
                _publish_progress(redis_client, schedule_id, {"stage": "complete"})
            else:
                _update_schedule_status(schedule_id, "failed")
                _publish_progress(redis_client, schedule_id, {
                    "stage": "failed",
                    "reason": result.status,
                })

            return {"status": result.status, "schedule_id": schedule_id}

    except SolveLockError:
        _update_schedule_status(schedule_id, "queued")
        raise self.retry(countdown=10)  # Retry after 10s
```

## Re-Optimization with Locks

```python
@shared_task(bind=True, max_retries=0)
def reoptimize_schedule_task(
    self, schedule_id: str, org_id: str, locked_assignments: list[dict]
) -> dict:
    """Same as generate, but locked_assignments become hard constraints."""
    redis_client = redis.from_url(os.environ["REDIS_URL"])

    with org_solve_lock(redis_client, org_id):
        context = _load_solver_context(schedule_id, org_id)

        # Locked assignments are treated as hard constraints
        context.locked_assignments = [
            LockedAssignment(**la) for la in locked_assignments
        ]

        result = build_and_solve(context)
        # ... save and update status ...
```

## Progress Events (published to Redis Pub/Sub)

```python
def _publish_progress(redis_client, schedule_id: str, data: dict):
    """Publish progress event for SSE consumers."""
    channel = f"schedule_progress:{schedule_id}"
    redis_client.publish(channel, json.dumps(data))
```
