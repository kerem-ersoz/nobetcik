---
description: "Use when writing or modifying Playwright E2E tests. Covers dev auth bypass, test structure, assertion patterns, and mobile viewport testing."
applyTo: "e2e/**"
---

# Playwright E2E Testing Patterns

## Dev Auth Bypass

All E2E tests run against the full stack (docker-compose) with `APP_ENV=development` and `NEXT_PUBLIC_DEV_AUTH=true`. Authentication uses the dev auth bypass — no real B2C interaction.

To switch identity in a test:

```typescript
// Set dev auth headers via page context
await page.setExtraHTTPHeaders({
  'X-Dev-Auth': JSON.stringify({
    sub: 'test-admin-1',
    org_id: 'org-test-1',
    role: 'admin',
    email: 'admin@test.com'
  })
})
```

## Test Structure

```
/e2e/
  smoke.spec.ts               → Login + navigate all pages, no crashes
  schedule-workflow.spec.ts    → Generate → swap → re-optimize → publish → doctor view
  rbac.spec.ts                 → Role-based access checks
  availability.spec.ts         → Doctor submits availability → admin generates → respected
  fairness.spec.ts             → Publish schedules → verify dashboard stats
  mobile.spec.ts               → Key flows at 375px viewport
  fixtures/                    → Shared page objects and helpers
```

## Assertion Patterns

- Assert visible UI state, not implementation details
- Use `await expect(page.getByRole('heading', { name: 'Schedule' })).toBeVisible()` — not CSS selectors
- Use role-based selectors (`getByRole`, `getByLabel`, `getByText`) over `data-testid` where possible
- For schedule grid assertions: count visible assignment cards, check doctor names, verify date headers

## Mobile Viewport Testing

For mobile tests, set viewport before navigation:

```typescript
await page.setViewportSize({ width: 375, height: 812 }) // iPhone viewport
```

Assert:
- No horizontal scrollbar: `await expect(page.locator('body')).toHaveCSS('overflow-x', 'hidden')` or check `scrollWidth <= clientWidth`
- Critical buttons/inputs are visible without scrolling
- Navigation is accessible (hamburger menu or bottom nav)

## Seed Data

Tests assume the seed script has been run (`make seed`). The seed provides:
- 2 orgs: `org-test-1` and `org-test-2`
- ~15 doctors per org with varied skills
- Shift templates, availability, holidays
- At least 1 historical published schedule

## Do Not

- Do not test against real B2C — always use dev auth bypass
- Do not depend on specific seed data IDs — query by visible text or role
- Do not use `page.waitForTimeout()` — use `expect` auto-waiting or `waitForResponse`
- Do not test backend logic in E2E — that's what pytest is for
