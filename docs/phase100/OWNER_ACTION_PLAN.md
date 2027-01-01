# VYORA — Owner Action Plan

Execute these steps **in order** directly inside your provider dashboards and staging shell. **Never paste secret values into chat, docs, or Git.**

---

### Step 1 — Provision PostgreSQL 16 Staging Database
1. Create a **separate** PG16 staging DB (e.g., Neon branch `vyora-staging` or Render PG16 `vyora-staging-db`). Confirm it is **not** your production DB (do not touch the 35 live products).
2. Enable automated backups or take a manual **pre-migration snapshot** and save the snapshot ID + UTC timestamp.
3. Copy the staging `postgresql://...` URI privately for Step 2 & Step 4 (`DATABASE_SSL_MODE=require`).

### Step 2 — Configure Render Staging Web Service
1. Open Render Dashboard → select your **staging** Web Service (separate from production `vyora-api-b2xc.onrender.com`; do not duplicate if one exists).
2. Match `render.yaml`: Node `22`, root `.`, build `npm install && npm run build`, start `npm run start`, health check `/api/health`.
3. Set env vars in Render **Environment** (keep `VYORA_DEMO_MODE="1"`, `VYORA_AUTO_SEED_DEMO="0"`, `RAZORPAY_MODE="test"`, `DATABASE_SSL_MODE="require"`, `SESSION_COOKIE_SAMESITE="lax"`, `VITE_WHATSAPP_BUSINESS_NUMBER="917507559161"`).
4. Generate a random 32+ char `VYORA_PROXY_SECRET` and save it in both Render staging and Netlify staging.
5. Set `ALLOWED_ORIGINS` to exact comma-separated HTTPS origins (your Netlify staging URL and Render staging URL; no `*`).

### Step 3 — Configure Netlify Staging Site
1. Confirm `netlify.toml` settings: build `npm run build`, publish `dist`, functions `netlify/functions`.
2. Set `VITE_WHATSAPP_BUSINESS_NUMBER=917507559161` (build-time).
3. Set matching `VYORA_PROXY_SECRET` (runtime) and point the proxy upstream URL to the **staging** Render service (not production).
4. Leave all WhatsApp Cloud API (`WHATSAPP_*`) variables **unset** (Click-to-Chat only).

### Step 4 — Verify DB Health & Run Staging Migration
Run locally or in a secure shell pointing **only** at the staging `DATABASE_URL`:
1. `npm run db:health` (read-only baseline check).
2. `npm run db:init` (dry-run; confirms `mutationsPerformed: false` and lists planned migrations).
3. Verify planned versions match `001`–`005` in `MASTER_RELEASE_CHECKLIST.md` and target DB is staging.
4. `npm run db:init -- --confirm` (add `--seed-catalog` only if you want default staging catalog data).
5. `npm run db:health` (confirm `ok: true`, `dialect: "postgres"`, `tableCount: 33`, `migrationsValid: true`, `integrityValid: true`).
6. Take a **post-migration snapshot**.

### Step 5 — Configure Razorpay TEST & Brevo (Staging Only)
1. **Razorpay Test Mode:** Generate `rzp_test_...` keys → set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` in Render staging (`RAZORPAY_MODE=test`). Add webhook `https://<render-staging-host>/api/webhooks/razorpay` subscribed to **`refund.created`**, **`refund.processed`**, and **`refund.failed`**.
2. **Brevo:** Verify sender identity → create v3 API key → set `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`, `BREVO_FROM` in Render staging. Keep `NOTIFICATION_WORKER_ENABLED=false` during manual test sends.

### Step 6 — Deploy Staging, Run E2E, Backup Restore & Return Evidence
1. Deploy Render staging & trigger Netlify staging rebuild.
2. Confirm both `GET https://<render-staging-host>/api/health` and `GET https://<netlify-staging-site>.netlify.app/api/health` return HTTP `200`.
3. Run the 15-step staging journey, Razorpay TEST success/fail/refund checks, Brevo test emails (your own inbox only), and WhatsApp desktop/mobile Click-to-Chat checks.
4. Restore your staging snapshot into an **isolated recovery DB** and run `npm run db:health` on it.
5. Share **only redacted, non-secret outputs** matching `STAGING_EVIDENCE_REQUIREMENTS.md` so Gates B–D can be verified.
