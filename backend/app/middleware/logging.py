import json
import logging
from typing import Any

PII_FIELDS = frozenset({"name", "email", "phone", "address", "ip_address"})


class PIISanitizingFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        log_data: dict[str, Any] = {
            "timestamp": self.formatTime(record),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        if hasattr(record, "extra_data"):
            log_data["data"] = self._sanitize(record.extra_data)
        return json.dumps(log_data)

    def _sanitize(self, data: dict[str, Any]) -> dict[str, Any]:
        sanitized: dict[str, Any] = {}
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
