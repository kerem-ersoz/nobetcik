---
description: "Use when creating or modifying React components in the frontend. Covers shadcn/ui composition, responsive design, accessibility, and mobile-first patterns."
applyTo: "frontend/src/components/**"
---

# Component Guidelines

## shadcn/ui

- Use shadcn/ui primitives for all standard UI elements (Button, Input, Dialog, Select, Table, Card, etc.)
- Do not build custom versions of components that shadcn/ui provides
- Compose complex UI from shadcn/ui primitives — e.g., a schedule cell is a Card with Badge children
- Extend via Tailwind classes on the component, not by overriding CSS variables

## Responsive Design

- Mobile-first: default styles target 375px, scale up with breakpoints
- Breakpoints: `sm:` (640px), `md:` (768px), `lg:` (1024px)
- Schedule grid: single-column card list on mobile, full grid on `md:` and above
- Tables: use responsive patterns (horizontal scroll or card-based layout on mobile)
- Touch targets: minimum 44x44px for interactive elements on mobile
- No horizontal scroll on any viewport — test at 375px width

## Accessibility

- All interactive elements need accessible names: `<Button aria-label="...">` or visible text
- Use semantic HTML: `<button>` not `<div onClick>`, `<nav>` not `<div className="nav">`
- Form inputs always have associated `<label>` elements
- Keyboard navigation: Tab through all interactive elements, Enter/Space to activate
- Focus indicators: rely on shadcn/ui defaults (ring styles), do not remove them
- Color is never the only way to convey information — add icons or text labels

## Component Patterns

```tsx
// Feature component structure
export function ScheduleEditor({ scheduleId }: { scheduleId: string }) {
  // 1. Hooks at the top
  const { data, isLoading } = useSchedule(scheduleId)
  const { role } = useAuth()

  // 2. Early returns for loading/error states
  if (isLoading) return <Skeleton />
  if (!data) return <EmptyState />

  // 3. Render
  return (...)
}
```

- Props interfaces defined inline for simple components, extracted to `types/` for shared ones
- No `useEffect` for data fetching — use SWR or TanStack Query hooks
- No inline styles — Tailwind classes only
- Dev-only components (DevToolbar) must check `process.env.NEXT_PUBLIC_DEV_AUTH` and render null in production
