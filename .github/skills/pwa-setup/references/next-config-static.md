# Next.js Static Export Configuration

Settings for Capacitor-compatible static export.

## next.config.js

```javascript
/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static export — no Node.js server required
  output: "export",

  // Trailing slashes for Capacitor compatibility (file:// protocol)
  trailingSlash: true,

  // Disable image optimization (requires Node.js server)
  images: {
    unoptimized: true,
  },

  // Base path — empty for both web and Capacitor
  // Capacitor serves from the root of the webview
  basePath: "",

  // Asset prefix — empty for relative paths
  // This ensures assets load correctly in Capacitor's file:// context
  assetPrefix: "",

  // Environment variables (available client-side)
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_B2C_CLIENT_ID: process.env.NEXT_PUBLIC_B2C_CLIENT_ID,
    NEXT_PUBLIC_REDIRECT_URI: process.env.NEXT_PUBLIC_REDIRECT_URI,
    NEXT_PUBLIC_DEV_AUTH: process.env.NEXT_PUBLIC_DEV_AUTH,
  },
}

module.exports = nextConfig
```

## What Static Export Means

- `next build` generates a fully static site in `out/`
- No `getServerSideProps`, no API routes, no Next.js middleware
- All data fetching is client-side (SWR / TanStack Query)
- The `out/` folder can be:
  - Deployed to Azure Static Web Apps
  - Served by any static file server (nginx, CDN)
  - Wrapped in Capacitor for native app distribution

## Capacitor Setup (Future)

When ready for app stores:

```bash
# In frontend/
npm install @capacitor/core @capacitor/cli
npx cap init "Nobetcik" "com.nobetcik.app" --web-dir out

# After building
npm run build  # Generates out/
npx cap sync   # Copies out/ to native projects
npx cap open ios   # Opens Xcode
npx cap open android  # Opens Android Studio
```

## Do Not

- Do not use `getServerSideProps` or `getStaticProps` with `revalidate` — these require a Node.js server
- Do not use Next.js API routes (`app/api/`) — all API calls go to FastAPI backend
- Do not use Next.js middleware (`middleware.ts`) — it runs on the server, incompatible with static export
- Do not use absolute URLs for assets — use relative paths for Capacitor file:// compatibility
- Do not use `next/image` with default loader — set `unoptimized: true`
