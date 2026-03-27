---
name: kvkk-compliance
description: "KVKK (Turkish data protection) compliance patterns. Use when implementing consent tracking, audit logging, PII sanitization, data retention policies, right-to-erasure, data export, or reviewing code for PII leaks."
---

# KVKK Compliance Skill

## When to Use

- Adding or modifying consent tracking logic
- Working on the audit log system (middleware, queries, retention)
- Implementing PII sanitization in logging or error responses
- Building or modifying the right-to-erasure (forget doctor) workflow
- Building or modifying the data export endpoint
- Reviewing code for accidental PII exposure
- Configuring data retention policies

## KVKK Requirements for This App

We store doctor PII (names, emails, phones) — not patient data. KVKK requires:
1. **Lawful basis + consent** — explicit consent recorded at signup
2. **Audit trail** — all data changes tracked in append-only log
3. **PII protection** — no PII in application logs, minimal PII in API responses
4. **Right to erasure** — doctors can request data deletion (anonymization)
5. **Data portability** — doctors can export their own data
6. **Retention limits** — data auto-anonymized after configurable period post-departure

## Reference Files

- [Consent Record Schema](./references/consent-schema.md) — Consent tracking model and logic
- [Audit Log Middleware](./references/audit-middleware.md) — Append-only audit logging
- [PII Sanitization](./references/pii-sanitization.md) — Structured logger with field-level redaction
- [Anonymization Workflow](./references/anonymization.md) — Right-to-erasure implementation
- [Data Export Endpoint](./references/data-export.md) — KVKK data portability

## Procedure: KVKK Compliance Review Checklist

When reviewing any backend code change:

1. **Logging**: Does the code log any PII (name, email, phone)? → Replace with doctor ID
2. **Error responses**: Could an error message include PII? → Sanitize before returning
3. **API responses**: Does a doctor-role response include other doctors' PII? → Use role-specific schemas
4. **New table**: Does it need an audit trail? → Ensure audit middleware covers it
5. **Data deletion**: Is it a hard delete of user data? → Use soft delete or anonymization instead
6. **New field**: Is it PII? → Add to the PII field list, ensure it's covered by erasure and export
