# VYORA — Final Blocker Register (Phase 94)

| ID | Blocker | Owner Action Required | Evidence to Return (No Secrets) |
| --- | --- | --- | --- |
| B-01 | PostgreSQL 16 staging DB | Create staging DB/branch, set `DATABASE_URL` in Render, run `npm run db:health` then `npm run db:init -- --confirm` | Non-secret `db:health` JSON output showing PG16 & Migrations `001`–`005` |
| B-02 | Render staging backend | Set env vars from `docs/phase93/RENDER_NETLIFY_SETUP_REPORT.md` (keep `VYORA_DEMO_MODE="1"`), deploy staging | Staging URL + `GET /api/health` JSON response |
| B-03 | Netlify staging frontend | Set `VYORA_API_URL`, matching `VYORA_PROXY_SECRET`, keep `VITE_WHATSAPP_BUSINESS_NUMBER=917507559161`, deploy staging | Staging URL + confirmation API & WhatsApp links work |
| B-04 | Razorpay TEST sandbox | Set `rzp_test_...` keys + webhook secret on Render, run 1 success + 1 failed sandbox payment | Non-secret order status & webhook `200` confirmation |
| B-05 | Brevo free-tier email | Set `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`, verified `BREVO_FROM` on Render, send 1 test email | Delivery confirmation timestamp (no API key) |
| B-06 | Backup & restore proof | Create staging DB snapshot/branch & verify restore works | Confirmation of snapshot timestamp/ID (no creds) |
