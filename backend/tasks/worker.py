from tasks import celery_app
import tasks.schedule  # noqa: F401 — registers schedule tasks

# Celery worker module — import to register tasks
# Usage: celery -A tasks.worker worker --loglevel=info
