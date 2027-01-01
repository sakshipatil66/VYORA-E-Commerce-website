# VYORA — Remaining Blockers Register

Only active, unresolved blockers remain here. Historical local passes are not listed as blockers.

| ID | Blocker | Severity | Owner | Reason Blocked | Unblock Condition |
| --- | --- | --- | --- | --- | --- |
| **B1** | Render staging dashboard & env vars | High | Owner | No Render dashboard access or `RENDER_API_KEY` in container | Staging Web Service configured per `render.yaml`, env vars set, `GET /api/health` returns `200` |
| **B2** | Separate PostgreSQL 16 staging DB | High | Owner | `DATABASE_URL` unset; no PG16 host/CLI in container | Staging PG16 DB created with SSL (`require`), separate from prod, pre-migration snapshot taken |
| **B3** | Staging PG16 schema migration & health | High | Owner | Depends on B2 | `npm run db:health`, dry-run `npm run db:init`, approved `npm run db:init -- --confirm`, post-run `db:health` all return `ok: true` with 33 tables & 5 checksums matched |
| **B4** | Netlify staging proxy parity | High | Owner | No Netlify dashboard access or `NETLIFY_AUTH_TOKEN` | Staging Netlify site deployed with `VITE_WHATSAPP_BUSINESS_NUMBER=917507559161`, matching `VYORA_PROXY_SECRET`, `ALLOWED_ORIGINS` updated on Render, `/api/health` returns `200` via Netlify |
| **B5** | Razorpay TEST sandbox & refund webhooks | High | Owner | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` unset | 1 successful + 1 failed TEST payment, HMAC check, unsigned `400`/invalid `401`, and `refund.created`/`refund.processed`/`refund.failed` webhook evidence |
| **B6** | Brevo sender verification & test delivery | Medium | Owner | `EMAIL_PROVIDER`, `BREVO_API_KEY`, `BREVO_FROM` unset | Verified sender in Brevo + received order confirmation & status update test emails with zero secret leaks |
| **B7** | Deployed WhatsApp Click-to-Chat QA | Low | Owner | Live Netlify staging URL not yet deployed | Desktop + mobile click check confirms `https://wa.me/917507559161?text=...` opens cleanly |
| **B8** | Backup & isolated restore test | High | Owner | Depends on B2 & B3 | Backup restored into isolated recovery DB; `npm run db:health` reports `ok: true`, 33 tables, 0 orphan rows |
| **B9** | Full 15-step staging E2E & final live QA | High | Owner + Verification | Depends on B1–B7 | Staging walkthrough completed with zero console/network errors |
| **B10** | Production release authorization | Critical | Owner | Mandatory safety lock | Gates A–D all `PASS` **and** explicit written owner approval (Gate E) |

*Note:* The `npm run test:pg16` loopback preflight failure in local container is expected (no local PG16 binary or `VYORA_TEST_POSTGRES=1`) and is not an application bug.
