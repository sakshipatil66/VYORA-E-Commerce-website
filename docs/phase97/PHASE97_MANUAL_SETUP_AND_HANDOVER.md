# VYORA — Phase 97 Manual Infrastructure Setup & Staging Handover

**Date:** 2027-01-01  
**Current Status:** Local baseline **`PASS`** (historical, Phases 87–92). External staging **`NOT READY`** (`DATABASE`, `RENDER`, `NETLIFY`, `BACKUP/RESTORE` **`BLOCKED`**; `WHATSAPP`, `RAZORPAY TEST`, `BREVO`, `CUSTOMER E2E` **`PARTIAL`**). Production **`BLOCKED`**.

This handover contains **project-exact** manual dashboard instructions matching the actual repository (`render.yaml`, `netlify.toml`, `netlify/functions/api.mjs`, `package.json`, `scripts/db-init.ts`, `scripts/db-health.ts`, `src/db/schema-postgres.ts`, `src/lib/whatsapp.ts`, `src/lib/email-provider.ts`, and `server.ts`).

## Read & Follow in Order
1. `docs/phase97/POSTGRESQL16_SETUP_GUIDE.md` — Create separate PG16 staging DB, verify `npm run db:health`, apply Migrations `001`–`005`
2. `docs/phase97/RENDER_SETUP_GUIDE.md` — Configure staging backend (`VYORA_DEMO_MODE="1"`, `RAZORPAY_MODE="test"`)
3. `docs/phase97/NETLIFY_SETUP_GUIDE.md` — Configure staging frontend (`VITE_WHATSAPP_BUSINESS_NUMBER="917507559161"`)
4. `docs/phase97/RAZORPAY_TEST_SETUP_GUIDE.md` — Test Mode keys + exact webhook events (`refund.created`, `refund.processed`, `refund.failed`)
5. `docs/phase97/BREVO_SETUP_GUIDE.md` — Free-tier HTTPS API key & verified sender
6. `docs/phase97/WHATSAPP_VERIFICATION_GUIDE.md` — Desktop & mobile Click-to-Chat verification (`https://wa.me/917507559161`)
7. `docs/phase97/STAGING_VALIDATION_CHECKLIST.md` — 15-step end-to-end validation sequence
8. `docs/phase97/STAGING_EVIDENCE_TEMPLATE.md` — Copy-paste, **non-secret** evidence template to return for final verification

## Safety Rules (Always Keep Active)
- Preserve `VYORA_DEMO_MODE="1"` and `RAZORPAY_MODE="test"` throughout staging.
- Never run migrations, test orders, or resets against the production database holding the 35 live products.
- Never paste passwords, API keys, tokens, webhook secrets, or complete `DATABASE_URL` URIs into Git, reports, or chat.
