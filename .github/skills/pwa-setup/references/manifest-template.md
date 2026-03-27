# PWA Manifest Template

## manifest.json (`frontend/public/manifest.json`)

```json
{
  "name": "Nobetçik — On-Call Scheduler",
  "short_name": "Nobetçik",
  "description": "Fair, automated hospital on-call scheduling",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#ffffff",
  "theme_color": "#0f172a",
  "orientation": "portrait-primary",
  "icons": [
    {
      "src": "/icons/icon-192.png",
      "sizes": "192x192",
      "type": "image/png"
    },
    {
      "src": "/icons/icon-512.png",
      "sizes": "512x512",
      "type": "image/png"
    },
    {
      "src": "/icons/icon-512-maskable.png",
      "sizes": "512x512",
      "type": "image/png",
      "purpose": "maskable"
    }
  ]
}
```

## HTML Head Tags (`frontend/src/app/layout.tsx`)

```html
<link rel="manifest" href="/manifest.json" />
<meta name="theme-color" content="#0f172a" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-status-bar-style" content="default" />
<meta name="apple-mobile-web-app-title" content="Nobetçik" />
<link rel="apple-touch-icon" href="/icons/icon-192.png" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
```

## Service Worker Strategy

Use `next-pwa` or `workbox` for service worker generation:

- **Cache-first** for static assets (JS, CSS, images, fonts)
- **Network-first** for API calls (always try live data, fall back to cache)
- **Stale-while-revalidate** for published schedules (show cached, fetch fresh in background)
- **Cache published schedules** for offline viewing (doctors can check their shifts without connectivity)

## Installability Checklist

1. `manifest.json` with `name`, `icons` (192px + 512px), `start_url`, `display: standalone`
2. Service worker registered and active
3. Served over HTTPS (or localhost for dev)
4. No `X-Frame-Options: DENY` that blocks install prompts
5. Test: Chrome DevTools → Application → Manifest → "Installability" shows no errors

## Lighthouse PWA Audit

Target: score ≥ 90. Run via:
```bash
npx lighthouse http://localhost:3000 --preset=desktop --only-categories=pwa
```
