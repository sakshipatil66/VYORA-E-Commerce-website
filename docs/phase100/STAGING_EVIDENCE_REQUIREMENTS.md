# VYORA — Staging Evidence Requirements (Non-Secret Only)

Submit **redacted, non-secret** evidence below after completing `OWNER_ACTION_PLAN.md`. **Never include** `DATABASE_URL`, passwords, API keys, webhook secrets, or customer PII.

---

## 1. Render Staging
- [ ] Staging service URL (must differ from production if isolated): `__________`
- [ ] Deployment status & timestamp (UTC): `__________`
- [ ] `GET /api/health` HTTP status + sanitized JSON body (`status`, `demoMode`, `database.provider`, `database.status`, `tableCount`):
  ```json
  { "status": "", "demoMode": null, "database": { "provider": "", "status": "", "tableCount": null } }
  ```

## 2. Netlify Staging & Proxy
- [ ] Staging website URL: `__________`
- [ ] Build timestamp (UTC) & confirmation `VITE_WHATSAPP_BUSINESS_NUMBER=917507559161` was set at build time: `Yes / No`
- [ ] `GET https://<netlify-staging-site>.netlify.app/api/health` HTTP status: `___`
- [ ] Confirmation `ALLOWED_ORIGINS` uses exact HTTPS origins (no `*`) & `VYORA_PROXY_SECRET` matches Render (do not paste secret): `Yes / No`

## 3. PostgreSQL 16 Staging & Migrations
- [ ] Provider & PG major version (e.g., PG 16.x): `__________`
- [ ] SSL mode confirmed (`require`): `Yes / No`
- [ ] Pre-migration snapshot ID & UTC timestamp: `__________`
- [ ] `npm run db:init` dry-run output (`mode`, `plannedMigrations`, `mismatchedMigrations`, `mutationsPerformed: false`)
- [ ] `npm run db:init -- --confirm` applied/skipped versions (`001`–`005`)
- [ ] Post-migration `npm run db:health` output (`ok`, `dialect`, `tableCount: 33`, `migrationsValid`, `integrityValid`, `integrityIssues: []`)

## 4. Backup & Isolated Restore
- [ ] Post-migration snapshot ID & UTC timestamp: `__________`
- [ ] Isolated recovery DB identifier (non-staging, non-prod): `__________`
- [ ] `npm run db:health` result on recovery DB (`ok`, `tableCount`, `integrityIssues`)

## 5. Razorpay TEST Mode
- [ ] Confirm `RAZORPAY_MODE=test` and `rzp_test_` prefix only (no full key): `Yes / No`
- [ ] Successful TEST payment reference ID (`pay_...`) & PG16 order status: `__________`
- [ ] Failed TEST payment confirmed NOT marked paid: `Yes / No`
- [ ] Unsigned webhook POST HTTP status (expect `400`): `___`
- [ ] Invalid `x-razorpay-signature` POST HTTP status (expect `401`): `___`
- [ ] Refund webhook test results (`refund.created`, `refund.processed`, `refund.failed` → HTTP `200`, idempotent status): `__________`

## 6. Brevo Email
- [ ] Verified sender domain/address confirmation (redacted if desired): `Yes / No`
- [ ] Order confirmation test email received timestamp (UTC) & sender/subject check: `__________`
- [ ] Order status update test email received timestamp (UTC): `__________`
- [ ] Confirmation Render logs contain zero exposed API keys: `Yes / No`

## 7. WhatsApp Click-to-Chat
- [ ] Desktop (`1440×900`) floating button / Footer / Contact link verified → `https://wa.me/917507559161?text=...`: `Yes / No`
- [ ] Mobile (`390×844` / real device) verified with no overlap: `Yes / No`
- [ ] Confirm zero Cloud API tokens configured: `Yes / No`

## 8. 15-Step Customer Journey & Live QA
- [ ] Steps 1–15 result summary (PASS/FAIL per step, any staging test order ID): `__________`
- [ ] Browser console errors count: `___` | Unexpected network 4xx/5xx count: `___`
- [ ] Responsive viewports checked (`390`, `768`, `1024`, `1280`, `1440`): `Yes / No`
