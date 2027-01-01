# Render Backend Staging Setup Guide

Matches `render.yaml` and `server.ts`.

1. **Select or create a staging Web Service:** Render Dashboard → select your **staging** Node service (separate from production `https://vyora-api-b2xc.onrender.com`).
2. **Verify service settings:**
   - Runtime: `Node` (`NODE_VERSION`: `22`)
   - Build Command: `npm install && npm run build`
   - Start Command: `npm run start` (`node --import tsx server.ts`)
   - Health Check Path: `/api/health`
3. **Configure Environment Variables (Dashboard → Environment, NEVER inside `render.yaml` for secrets):**
   - `NODE_ENV=production`
   - `NODE_VERSION=22`
   - `DATABASE_URL=<staging PostgreSQL 16 URI>`
   - `DATABASE_SSL_MODE=require`
   - `VYORA_DEMO_MODE=1` (**keep `"1"` during staging**)
   - `VYORA_AUTO_SEED_DEMO=0`
   - `SESSION_COOKIE_SAMESITE=lax`
   - `APP_URL=https://<render-staging-host>`
   - `ALLOWED_ORIGINS=https://<render-staging-host>,https://<netlify-staging-host>` (exact comma-separated origins, no `*`)
   - `VYORA_PROXY_SECRET=<random 32+ char secret matching Netlify>`
   - `ADMIN_EMAIL`, `ADMIN_INITIAL_PASSWORD`, `ADMIN_SETUP_TOKEN` (first-run admin bootstrap only, if empty DB)
   - `RAZORPAY_MODE=test`
   - `RAZORPAY_KEY_ID=<rzp_test_...>`
   - `RAZORPAY_KEY_SECRET=<test secret>`
   - `RAZORPAY_WEBHOOK_SECRET=<webhook signing secret>`
   - `EMAIL_PROVIDER=brevo`
   - `BREVO_API_KEY=<Brevo v3 API key>`
   - `BREVO_FROM=<verified sender email>`
   - Optional: `NOTIFICATION_WORKER_ENABLED=false` initially until Brevo live test passes.
4. **Deploy & verify:** Trigger deploy → confirm `GET https://<render-staging-host>/api/health` returns HTTP `200` with `status: "ok"`, `demoMode: true`, `database.provider: "postgres"`, `database.status: "connected"`, `tableCount: 33`.
5. Check Render logs to confirm zero secret values and zero startup/DB errors.
