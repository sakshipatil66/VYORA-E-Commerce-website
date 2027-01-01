# VYORA — Backup, Rollback & Recovery Plan (Phase 90)

## 1. Pre-Cutover Backup Requirements
- **PostgreSQL 16:** Take a verified snapshot/branch (e.g., Neon branch or `pg_dump` backup) **before** applying any migration to staging or production. Confirm restore test succeeds on a separate branch/database.
- **Deployment metadata:** Record the exact GitHub repository commit SHA for both Netlify (frontend) and Render (backend) deployments (note: `.git` is absent inside this container workspace).
- **Environment snapshot:** Export a list of non-secret env var names & values (never commit secrets) so any config change can be reverted immediately.

## 2. Database Migration Safety & Recovery
- All 5 PostgreSQL migrations (`001`–`005`) are **strictly additive / idempotent** (`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`).
- `applyPostgresMigrations` runs inside a transaction and checks SHA-256 checksums in `public.schema_migrations`; any checksum mismatch aborts safely without overwriting history.
- **Rollback strategy:** Because migrations are additive, rolling back application code to the previous release normally remains compatible. For full schema rollback, restore the pre-cutover PostgreSQL snapshot/branch and repoint `DATABASE_URL`.

## 3. Application Rollback (Render & Netlify)
- **Render (Backend):** Use Render Dashboard → *Deploys* → **Rollback** to the previously healthy deploy SHA. Keep `VYORA_DEMO_MODE="1"` during staging checks and revert `VYORA_DEMO_MODE` / `RAZORPAY_MODE` to `test` immediately if any payment or email anomaly occurs.
- **Netlify (Frontend):** Use Netlify Dashboard → *Deploys* → **Publish deploy** on the previous verified build.
- **Webhooks:** Leaving `RAZORPAY_WEBHOOK_SECRET` unset or disabling the webhook fails closed (`503`) safely without corrupting orders.

## 4. Post-Deployment Smoke Test Checklist
1. `GET https://<render-host>/api/health` returns `200`, `database.provider: "postgres"`, `database.status: "connected"`, `tableCount: 33`.
2. Unauthenticated `GET /api/admin/overview`, `/api/orders`, `/api/auth/me` return `401`.
3. Unsigned `POST /api/webhooks/razorpay` returns `400`/`401` (or `503` if secret intentionally unset).
4. Homepage loads on desktop & mobile with zero console/network errors and zero broken images.
5. Floating WhatsApp button links to `https://wa.me/917507559161?text=...`.
6. Customer login, catalogue search, PDP, cart subtotal calculation, and Razorpay **TEST** checkout succeed cleanly.
7. Admin login and Overview/Orders/Customers load without errors; `audit_logs` records actions accurately.
8. One controlled Brevo order confirmation email arrives in the test inbox.
