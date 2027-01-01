# VYORA — Phase 103 Final Release Gate

**Date:** 2027-01-01  
**Current Release Decision:** **`BLOCKED`** *(all engineering/local work complete; awaiting owner-executed dashboard verification)*  
**Auto-Deploy:** Keep **DISABLED**

---

## Completed vs. Pending Owner Actions

### Completed (Verified in Phases 87–102 — Do Not Repeat)
- [x] `VYORA_DEMO_MODE` blast radius mapped line-by-line in `server.ts` (safe to disable only after Razorpay TEST + Brevo keys are active).
- [x] Razorpay webhook `HTTP 503` root cause confirmed (`RAZORPAY_WEBHOOK_SECRET` missing; code verified raw-body HMAC-SHA256 + idempotent `refund.created`/`processed`/`failed`).
- [x] Brevo HTTPS v3 API code, redaction, retry classification, and idempotency verified (`8/8` notifications tests).
- [x] WhatsApp Click-to-Chat (`917507559161`) verified in code, manifests, live JS bundle, and unit tests (Cloud API code kept dormant).
- [x] Mobile subtitle truncation fixed in `src/components/auth/LoginSelectionPage.tsx` and verified with 5 genuine Playwright screenshots (`0` overflow, `0` clipping, `0` overlap at `390×844` & `375×812`).
- [x] `tsc --noEmit`, `vite build`, `npm audit --omit=dev` (`0` vulns), `test:security` (`13/13`), `test:returns` (`2/2`) all `PASS`.
- [x] Live read-only baseline verified: Render `/api/health` `HTTP 200`, PG connected (`34` tables), `35` live products intact, `12` categories, strong security headers, `401` auth guards.

### Pending Owner Actions (Required Before Marking `READY`)
- [ ] **Git comparison:** Run `git status`, `git diff --check`, and `git diff --stat 2b4547e..HEAD` in local clone.
- [ ] **Razorpay TEST keys & webhook:** Set `RAZORPAY_MODE=test`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` in Render; subscribe `refund.created`, `refund.processed`, `refund.failed`; verify unsigned `400` and bad-sig `401` (resolves `503`).
- [ ] **Brevo verification:** Confirm `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`, verified `BREVO_FROM`; confirm **1** authorized test-inbox delivery (UTC timestamp, zero secret leaks).
- [ ] **PostgreSQL read-only health:** Run `npm run db:health` against PG16 (`ok: true`, `migrationsValid: true`, `integrityValid: true`, `blockedWriteAttempts: 0`).
- [ ] **Demo mode cutover (after Razorpay + Brevo pass):** Set `VYORA_DEMO_MODE=0` (keep `VYORA_AUTO_SEED_DEMO=0` and `RAZORPAY_MODE=test`); confirm live `/api/health` shows `demoMode: false` and `GET /api/products` still returns `35` items.
- [ ] **Authenticated live browser QA:** Verify post-login storefront (hero, `/shop`, PDP, cart, checkout, contact, WhatsApp click-to-chat) and `/admin` console (read-only on real records) + session logout (`401`).
- [ ] **Explicit owner release approval** (record date/UTC before any Git push or manual deploy).

---

## Gate Summary Table

| Gate | Status | Notes |
| --- | :---: | --- |
| Code, Build, Security & Mobile Fix | `PASS` | Completed in Phase 102 |
| Local Git Diff vs `2b4547e` | `PENDING` | Owner local clone |
| Razorpay TEST & Webhook (`400`/`401`/refunds) | `PENDING` | Owner Render + Razorpay dashboards |
| Brevo Free-Tier & Test Email | `PENDING` | Owner Render + Brevo dashboards |
| Live PG16 `npm run db:health` Checksums | `PENDING` | Owner secure shell |
| `VYORA_DEMO_MODE=0` Cutover | `PENDING` | **Locked until Razorpay + Brevo pass** |
| Authenticated Storefront & Admin QA | `PENDING` | Owner-controlled sessions |
| **Final Release Decision** | **`BLOCKED`** | Awaiting all pending items above |
