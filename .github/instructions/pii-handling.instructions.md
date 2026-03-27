---
description: "Use when writing backend code that handles, logs, or returns doctor data. Covers PII protection rules for KVKK compliance — logging, error messages, API responses."
applyTo: "backend/**"
---

# PII Handling Rules

KVKK (Turkish data protection law) requires careful handling of personally identifiable information. These rules apply to all backend code.

## PII Fields

The following fields are PII and must be protected: `name`, `email`, `phone`, `address`. Doctor `id` (UUID) is NOT PII.

## Logging

- **Never log PII fields.** Use doctor IDs only.
- Bad: `logger.info(f"Updated doctor {doctor.name} ({doctor.email})")`
- Good: `logger.info(f"Updated doctor {doctor.id}")`
- Error logs must not include PII — sanitize exception messages before logging if they might contain user data
- Use structured logging (JSON format) — field names make it easier to audit

## API Error Responses

- Never include PII in error response bodies
- Bad: `{"detail": "Doctor John Doe not found"}`
- Good: `{"detail": "Doctor not found"}` (the client already knows who they asked about)
- Stack traces in error responses must be disabled in production (`debug=False`)

## API Response Filtering

- **Doctor role**: sees own full profile + co-workers' names only (no emails/phones of others)
- **Admin/scheduler role**: sees full PII for own org only
- Use separate Pydantic response schemas per role: `DoctorPublicRead` (names only) vs `DoctorAdminRead` (full PII)

## Audit Log

- The audit log (`audit_logs` table) stores old/new values for change tracking — this will contain PII
- Audit log access is restricted to admin role only
- Audit log data is subject to KVKK retention policies and anonymized during right-to-erasure

## Test Data

- Seed scripts and test fixtures must use obviously fake PII (e.g., "Dr. Test User", "test@example.com")
- Never use real doctor names or emails in test data, even for local development
