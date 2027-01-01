# VYORA — Final Blocker Register (Phase 95)

| ID | Blocker | Responsible Dashboard | Required Action | Required Non-Secret Proof | Status |
| --- | --- | --- | --- | --- | --- |
| B-01 | PostgreSQL 16 staging DB | Neon / Render PostgreSQL | Create separate PG16 staging DB/branch; run `npm run db:health` then `npm run db:init -- --confirm` (no `--seed-catalog` unless authorized) | `db:health` JSON showing PG16, staging identity, & Migrations `001`–`005` checksums | `BLOCKED` |
| B-02 | Render staging backend | Render | Set env vars (keep `VYORA_DEMO_MODE="1"`, `RAZORPAY_MODE="test"`) and deploy staging | Staging URL + `GET /api/health` HTTP `200` JSON | `BLOCKED` |
| B-03 | Netlify staging frontend | Netlify | Set `VYORA_API_URL`, matching `VYORA_PROXY_SECRET`, keep `VITE_WHATSAPP_BUSINESS_NUMBER=917507559161`, deploy staging | Staging URL + storefront load & WhatsApp link confirmation | `BLOCKED` |
| B-04 | Razorpay TEST sandbox | Razorpay (Test Mode) + Render | Add `rzp_test_...` keys & webhook secret; test 1 success + 1 failure + webhook | Non-secret order ID, TEST payment status, & webhook `200` | `PARTIAL` |
| B-05 | Brevo live email | Brevo + Render | Add `EMAIL_PROVIDER=brevo`, key, verified `BREVO_FROM`; send 1 test email | API status + inbox delivery timestamp (no key) | `PARTIAL` |
| B-06 | Deployed WhatsApp URL | Netlify staging | Click WhatsApp button on desktop & mobile | Confirmation it opens `https://wa.me/917507559161?text=...` | `PARTIAL` |
| B-07 | Staging backup & restore | Neon / Render PostgreSQL | Create snapshot/branch & verify restore drill | Snapshot ID/timestamp + restore status | `BLOCKED` |
| B-08 | Production cutover approval | Owner | Complete B-01 through B-07 first | Explicit written approval before any prod change | `BLOCKED` |
