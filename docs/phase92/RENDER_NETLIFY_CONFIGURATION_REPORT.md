# VYORA — Render & Netlify Configuration Report (Phase 92)

**Dashboard Connection Status:** **`BLOCKED`** (no `RENDER_API_KEY`, `NETLIFY_AUTH_TOKEN`, or CLIs available).  
**Static Manifest Audit:** **`PASS`** (completed in Phases 89–91; files unchanged).

## Render (`render.yaml`)
- Runtime: `node` (`NODE_VERSION="22"`), `buildCommand: npm install && npm run build`, `startCommand: npm run start`, `healthCheckPath: /api/health`.
- Safe defaults preserved: `VYORA_DEMO_MODE="1"`, `VYORA_AUTO_SEED_DEMO="0"`, `RAZORPAY_MODE="test"`, `DATABASE_SSL_MODE="require"`, `SESSION_COOKIE_SAMESITE="lax"`.
- Build-time var present: `VITE_WHATSAPP_BUSINESS_NUMBER="917507559161"`.
- Server-only secrets marked `sync: false` / dashboard-managed: `DATABASE_URL`, `ALLOWED_ORIGINS`, `VYORA_PROXY_SECRET`, `ADMIN_*`, `RAZORPAY_*`, and Brevo (`EMAIL_PROVIDER`, `BREVO_API_KEY`, `BREVO_FROM`).

## Netlify (`netlify.toml` & `netlify/functions/api.mjs`)
- Build: `npm run build`, publish: `dist`, functions: `netlify/functions`.
- Build env: `VITE_WHATSAPP_BUSINESS_NUMBER="917507559161"`.
- API proxy `/api/*` → `/.netlify/functions/api/:splat` strips spoofable proxy headers, forwards `x-vyora-proxy-secret`, retries idempotent `GET`/`HEAD` once on `502/503/504`, 25s timeout.
- Security headers configured (`nosniff`, `SAMEORIGIN`, `strict-origin-when-cross-origin`, `Permissions-Policy`, `CSP`).
- No backend secrets use the `VITE_` prefix.
