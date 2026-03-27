# Frontend Guidelines

Next.js App Router SPA with static export, TypeScript strict mode, Tailwind CSS, and shadcn/ui components.

## Code Style

- **Language**: TypeScript with `strict: true` in tsconfig
- **Linter**: ESLint with Next.js config
- **Formatter**: Prettier
- **No `any` types** — use `unknown` and narrow, or define proper interfaces

## Next.js Conventions

- App Router (`/src/app/`) with file-based routing
- **Static export only** (`output: 'export'` in next.config.js) — no `getServerSideProps`, no API routes, no middleware
- All data fetching is client-side via SWR or TanStack Query
- API calls go to the FastAPI backend (`NEXT_PUBLIC_API_URL` env var), never to Next.js API routes
- Pages are thin wrappers that compose components and manage client-side data fetching
- Use `"use client"` directive on all interactive components (which is most of them in a static export SPA)

## Component Structure

```
/frontend/src/
  app/                → Pages (routing)
  components/
    ui/               → shadcn/ui primitives (Button, Input, Dialog, etc.)
    [feature]/        → Feature-specific components (schedule/, roster/, fairness/)
    dev/              → Dev-only components (DevToolbar) — tree-shaken in prod
  hooks/              → Custom React hooks (useAuth, useSchedule, etc.)
  lib/                → Utilities (api client, msal config, formatters)
  types/              → TypeScript interfaces/types shared across features
```

## Styling

- Tailwind CSS utility classes — no CSS modules, no styled-components, no inline `style` props
- shadcn/ui for all UI primitives — do not build custom buttons, inputs, dialogs, etc.
- Responsive-first: design for mobile (375px), then scale up
- Use Tailwind breakpoints: `sm:` (640px), `md:` (768px), `lg:` (1024px)
- Color tokens via CSS variables (shadcn/ui theme) — do not hardcode colors

## Data Fetching

- SWR or TanStack Query for all server state — no `useEffect` + `fetch` patterns
- API client in `lib/api.ts` — wraps `fetch` with auth headers, base URL, error handling
- In dev mode (`NEXT_PUBLIC_DEV_AUTH=true`), API client sends `X-Dev-Auth` header instead of Bearer token
- In prod mode, MSAL.js acquires tokens silently and attaches as `Authorization: Bearer <token>`
- Optimistic updates for mutations where appropriate (availability submission, manual schedule swaps)

## Auth (MSAL.js)

- MSAL configuration in `lib/msal.ts`
- `useAuth` hook provides: `login()`, `logout()`, `user` (claims), `isAuthenticated`, `role`, `orgId`
- Token stored in memory (MSAL default) — never in localStorage
- When `NEXT_PUBLIC_DEV_AUTH=true`, MSAL is bypassed entirely — the dev toolbar controls identity
- Protected routes redirect to login if not authenticated

## PWA & Capacitor

- `manifest.json` with app name, icons, theme color, `display: "standalone"`
- Service worker for offline caching of published schedules (read-only offline)
- All asset paths must be relative (not absolute) for Capacitor compatibility
- No Node.js runtime dependencies — everything must work as a static bundle
- Test installability via Chrome DevTools > Application > Manifest

## Accessibility

- All interactive elements must have accessible names (aria-label or visible label)
- Use semantic HTML (`button`, `nav`, `main`, `form`) — not `div` with `onClick`
- Keyboard navigation must work for all critical flows (schedule editor, availability calendar)
- Color contrast must meet WCAG 2.1 AA (shadcn/ui defaults handle this)

## Testing

- Vitest for unit tests
- React Testing Library for component tests — test behavior, not implementation
- Test files co-located: `Component.test.tsx` next to `Component.tsx`
- Playwright for E2E (see `/e2e/` directory)
