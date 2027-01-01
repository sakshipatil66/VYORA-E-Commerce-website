# VYORA — Production Release Gates

**Production deployment remains `BLOCKED` until Gates A, B, C, and D are all `PASS` with recorded evidence AND the owner explicitly signs off Gate E.**

| Gate | Scope | Mandatory Evidence Required | Current Status | Blocker / Notes |
| --- | --- | --- | --- | --- |
| **GATE A** | **Local Application Verification** | `tsc --noEmit`, `vite build`, `npm audit` / `--omit=dev` (0 vulns), security/demo/returns/dashboard/unit test suites, SQLite preview integrity, local Playwright responsive QA, zero secrets in `dist/`, live-confirmed repo config & migration checksums | `PASS` *(historical local baseline from Phases 87–92 + Phase 100 config/checksum check)* | Preserved; re-run full local suites only if application code changes before launch. |
| **GATE B** | **External Staging Infrastructure** | Separate PG16 staging DB with SSL (`require`), Render staging deployed per `render.yaml`, Netlify staging deployed per `netlify.toml`, matching `VYORA_PROXY_SECRET`, strict `ALLOWED_ORIGINS`, `GET /api/health` → `200` (`provider: "postgres"`, `demoMode: true`) on both Render & Netlify | `BLOCKED` | No external dashboard access or env vars configured yet (`B1`, `B2`, `B4`). |
| **GATE C** | **Database, Payment, Email & Customer E2E** | `npm run db:health` (`ok: true`, 33 tables, 5 migrations matched, 0 orphans), `db:init` dry-run + approved staging `--confirm`, WhatsApp Click-to-Chat (`917507559161`, no Cloud API), Razorpay TEST success/fail/HMAC/`400`/`401` + `refund.created`/`processed`/`failed` webhooks, Brevo sender verified + order/status test emails received, 15-step staging journey PASS with zero console/network errors | `NOT VERIFIED` | Depends on Gate B (`B3`, `B5`, `B6`, `B7`, `B9`). |
| **GATE D** | **Backup, Restore & Security Verification** | Pre- and post-migration snapshots logged, restore verified on **isolated recovery DB** (`npm run db:health` → `ok: true`, 33 tables, 0 orphans), CSP/HSTS/security headers confirmed live on staging, unauth `/api/admin/*` → `401`, zero secrets in logs or bundle, full responsive/SEO/a11y/perf QA passed | `NOT VERIFIED` | Depends on Gate B & Gate C (`B8`). |
| **GATE E** | **Owner-Approved Production Release** | Gates A–D all `PASS`, rollback plan & production snapshot confirmed, **explicit written owner approval** specifying target release window, and confirmation of `VYORA_DEMO_MODE` & `RAZORPAY_MODE` policy (`"1"` and `"test"` kept until separately approved cutover) | `BLOCKED` | Hard safety lock (`B10`). No production migration, GitHub `main` push, or deploy permitted. |

---

## Gate E Sign-Off Record (Leave Blank Until Ready)

- **Gates A–D Verified `PASS`:** `Pending`
- **Owner Approval Received (Date/UTC):** `Pending`
- **Preserve 35 Live Products, Customers, Orders, Prices & Stock Confirmed:** `Pending`
- **Rollback Snapshot ID Ready:** `Pending`
- **Demo/Payment Mode Authorized:** `VYORA_DEMO_MODE="1"`, `RAZORPAY_MODE="test"` (default locked)
