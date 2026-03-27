# PII Sanitization

Structured logging with field-level PII redaction.

## Logger Setup (`backend/app/middleware/logging.py`)

```python
import json
import logging
from typing import Any

PII_FIELDS = {"name", "email", "phone", "address", "ip_address"}


class PIISanitizingFormatter(logging.Formatter):
    """JSON log formatter that redacts PII fields."""

    def format(self, record: logging.LogRecord) -> str:
        log_data = {
            "timestamp": self.formatTime(record),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }

        # Sanitize any extra fields
        if hasattr(record, "extra_data"):
            log_data["data"] = self._sanitize(record.extra_data)

        return json.dumps(log_data)

    def _sanitize(self, data: dict[str, Any]) -> dict[str, Any]:
        sanitized = {}
        for key, value in data.items():
            if key.lower() in PII_FIELDS:
                sanitized[key] = "[REDACTED]"
            elif isinstance(value, dict):
                sanitized[key] = self._sanitize(value)
            else:
                sanitized[key] = value
        return sanitized


def setup_logging() -> None:
    handler = logging.StreamHandler()
    handler.setFormatter(PIISanitizingFormatter())
    logging.root.handlers = [handler]
    logging.root.setLevel(logging.INFO)
```

## Usage Patterns

```python
import logging

logger = logging.getLogger(__name__)

# GOOD: Log doctor ID only
logger.info("Updated doctor %s", doctor.id)

# BAD: Logs PII
logger.info("Updated doctor %s (%s)", doctor.name, doctor.email)

# For structured data, use extra_data:
logger.info(
    "Doctor updated",
    extra={"extra_data": {"doctor_id": str(doctor.id), "action": "update"}},
)
```

## Error Response Sanitization

Exception handlers must strip PII before returning error details:

```python
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    # Log the full error internally (with doctor ID, not PII)
    logger.error("Unhandled error: %s", str(exc))
    # Return generic message to client
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error"},
    )
```

## Test: PII Scrubbing Verification

```python
def test_pii_not_in_logs(caplog):
    """Trigger an error involving a doctor with PII, verify logs are clean."""
    with caplog.at_level(logging.INFO):
        # ... trigger operation involving doctor with name="John Doe", email="john@example.com"
        ...
    for record in caplog.records:
        assert "John Doe" not in record.getMessage()
        assert "john@example.com" not in record.getMessage()
```
