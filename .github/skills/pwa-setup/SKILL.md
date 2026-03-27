---
name: pwa-setup
description: "Progressive Web App configuration and Capacitor readiness. Use when setting up the PWA manifest, service worker, offline caching, next.config.js static export, Capacitor wrapper, or testing installability and mobile app behavior."
---

# PWA Setup Skill

## When to Use

- Configuring the PWA manifest (name, icons, theme, display mode)
- Setting up the service worker for offline caching
- Configuring next.config.js for static export (Capacitor compatibility)
- Wrapping the static export in Capacitor for app stores
- Testing PWA installability and Lighthouse scores
- Debugging offline behavior or caching issues

## Architecture

```
Next.js (static export) → PWA manifest + service worker → installable on mobile
                        → Capacitor wraps static export → native app shell → App Store / Play Store
```

## Reference Files

- [Manifest Template](./references/manifest-template.md) — PWA manifest.json configuration
- [Next.js Static Export](./references/next-config-static.md) — next.config.js for Capacitor-compatible static export
