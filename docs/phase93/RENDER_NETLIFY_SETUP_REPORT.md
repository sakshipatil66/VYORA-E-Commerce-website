# VYORA — Render & Netlify Manual Setup Report (Phase 93)

**Status:** **`BLOCKED`** (no dashboard tokens or CLIs available here).

## 1. Render Staging Backend Setup
Open your **Render staging Web Service** → **Environment** and set:
- `NODE_ENV=production`
- `NODE_VERSION=22`
- `VYORA_DEMO_MODE=1` (**keep enabled**)
- `VYORA_AUTO_SEED_DEMO=0`
- `DATABASE_URL=<staging PostgreSQL 16 URI>`
- `DATABASE_SSL_MODE=require`
- `ALLOWED_ORIGINS=https://<render-staging-host>,https://<netlify-staging-host>`
- `APP_URL=https://<render-staging-host>`
- `VYORA_PROXY_SECRET=<generate random 32+ char secret>`
- `SESSION_COOKIE_SAMESITE=lax`
- `RAZORPAY_MODE=test`
- `RAZORPAY_KEY_ID=<rzp_test_...>`
- `RAZORPAY_KEY_SECRET=<test secret>`
- `RAZORPAY_WEBHOOK_SECRET=<webhook secret>`
- `EMAIL_PROVIDER=brevo`
- `BREVO_API_KEY=<Brevo v3 API key>`
- `BREVO_FROM=<verified sender email>`

Confirm service settings match `render.yaml`:
- Build Command: `npm install && npm run build`
- Start Command: `npm run start`
- Health Check Path: `/api/health`

## 2. Netlify Staging Frontend Setup
Open your **Netlify staging site** → **Site configuration → Environment variables** and set:
- `VITE_WHATSAPP_BUSINESS_NUMBER=917507559161` (**Build-time**, already defaulted in `netlify.toml`)
- `VYORA_API_URL=https://<render-staging-host>` (**Functions runtime**, origin only — no trailing path)
- `VYORA_PROXY_SECRET=<exact same secret as Render>` (**Functions runtime**)

Confirm build settings match `netlify.toml`:
- Build command: `npm run build`
- Publish directory: `dist`
- Functions directory: `netlify/functions`

Never add `DATABASE_URL`, `RAZORPAY_KEY_SECRET`, `BREVO_API_KEY`, or `VYORA_PROXY_SECRET` with a `VITE_` prefix.
