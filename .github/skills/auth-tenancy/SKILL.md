---
name: auth-tenancy
description: "Azure AD B2C authentication, tenant isolation, RBAC, and middleware setup. Use when configuring B2C user flows, MSAL.js, JWT validation, RLS context middleware, role-based access control, invitation flow, or dev auth bypass."
---

# Auth & Tenancy Skill

## When to Use

- Setting up or modifying Azure AD B2C configuration
- Configuring MSAL.js on the frontend
- Writing or modifying the JWT validation FastAPI dependency
- Setting up or modifying the RLS tenant context middleware
- Implementing role-based access control on endpoints
- Building or modifying the invitation flow (Graph API)
- Configuring the dev auth bypass for local development

## Architecture Overview

```
Azure AD B2C Tenant (nobetcikauth.onmicrosoft.com)
  ├── User Flows: signup, signin, password-reset
  ├── Custom Attributes: extension_org_id, extension_role
  └── App Registrations: nobetcik-spa, nobetcik-api

Frontend (MSAL.js) → acquires JWT → sends Authorization: Bearer <token>
  ↓
Backend (FastAPI) → validates JWT → extracts claims → sets RLS context
  ↓
PostgreSQL → RLS policy filters rows by org_id
```

## Reference Files

- [B2C Custom Attributes](./references/b2c-setup.md) — B2C tenant configuration and custom attribute setup
- [MSAL.js Configuration](./references/msal-config.md) — Frontend auth provider setup
- [JWT Validation Dependency](./references/jwt-validation.md) — FastAPI dependency for B2C JWT validation
- [RLS Context Middleware](./references/rls-middleware.md) — Tenant context setter
- [RBAC Dependency](./references/rbac-pattern.md) — Role-based access control pattern
- [Invitation Flow](./references/invitation-flow.md) — Graph API invitation pattern

## Procedure: Adding a New Protected Endpoint

1. Add the router function in `backend/app/routers/`
2. Add auth dependency: `current_user: Annotated[UserClaims, Depends(get_current_user)]`
3. Add role restriction if needed: `_: Annotated[None, Depends(require_role("admin"))]`
4. RLS context is set automatically by middleware — no per-endpoint action needed
5. Test with dev auth bypass: set `X-Dev-Auth` header with desired role/org
