# Render Configuration Audit (Phase 98)

**Dashboard Verification:** `BLOCKED` (no `RENDER_API_KEY`, CLI, or dashboard access).  
**Blueprint File Audited (`render.yaml`):**
- Service name: `vyora-api`
- Service type / runtime: `web` / `node` (`plan: free`)
- Runtime version: `NODE_VERSION: "22"`
- Root directory: repository root (`.` — default)
- Build command: `npm install && npm run build`
- Start command: `npm run start` (`node --import tsx server.ts`)
- Health-check path: `/api/health`
- Default `APP_URL`: `https://vyora-api-b2xc.onrender.com`
- Safe defaults: `NODE_ENV: production`, `VYORA_DEMO_MODE: "1"`, `VYORA_AUTO_SEED_DEMO: "0"`, `RAZORPAY_MODE: test`, `DATABASE_SSL_MODE: require`, `SESSION_COOKIE_SAMESITE: lax`
- Build-time var: `VITE_WHATSAPP_BUSINESS_NUMBER: "917507559161"`
- Secret vars (`sync: false` or dashboard-managed): `DATABASE_URL`, `ALLOWED_ORIGINS`, `VYORA_PROXY_SECRET`, `FRAME_ANCESTORS`, `ADMIN_EMAIL`, `ADMIN_INITIAL_PASSWORD`, `DEMO_CUSTOMER_PASSWORD`, `ADMIN_SETUP_TOKEN`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and Brevo (`EMAIL_PROVIDER`, `BREVO_API_KEY`, `BREVO_FROM`).

**Manual owner step:** Open Render Dashboard → verify existing service matches the settings above (do **not** create a duplicate service if one already exists for staging), then populate dashboard-only secrets against your **staging** PostgreSQL 16 DB.
