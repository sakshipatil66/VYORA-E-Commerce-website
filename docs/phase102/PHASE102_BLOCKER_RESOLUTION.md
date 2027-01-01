# VYORA — Phase 102 Blocker Resolution Report

**Date:** 2027-01-01  
**Repository:** `sakshipatil66/VYORA-E-Commerce-website`  
**Live Backend:** `https://vyora-api-b2xc.onrender.com` (untouched)  
**Reported Live Commit:** `2b4547e`  
**Release Decision:** **`BLOCKED`** *(awaiting owner Render env changes, external integration evidence, and Git comparison)*

---

## Issue-by-Issue Resolution Summary

### 1. Mobile `390×844` / `375×812` Subtitle Truncation (`RESOLVED IN CODE`)
- **Original Issue:** `INDIAN LUXURY MARKETPLACE` truncated to `INDIAN LUXURY MARKET...` beside the `PORTAL ENTRY` pill in `LoginSelectionPage` at `390×844` and `375×812` (Phase 101 screenshot).
- **Root Cause:** `tracking-[0.2em]`, `text-[10px]`, `gap-4`, and `truncate` exceeded available mobile width beside the pill button.
- **Files Changed:** `src/components/auth/LoginSelectionPage.tsx` (lines 89–108).
- **Fix Applied:** Mobile-only tightening (`gap-2 sm:gap-4`, `text-[9px] sm:text-[11px]`, `tracking-[0.06em] sm:tracking-[0.2em]`, removed `truncate`, `whitespace-nowrap`, tightened mobile pill padding/tracking). Desktop (`sm:`+) layout preserved unchanged.
- **Test Performed:** Rebuilt (`vite build`), ran `tsc --noEmit`, restarted local dev server, and re-verified with genuine Playwright Chromium across `1440×900`, `1366×768`, `768×1024`, `390×844`, and `375×812`.
- **Test Result:** **`PASS`** — `subClipped: false`, `overlap: false`, `overflow: 0`, `brokenImgs: 0` across all 5 viewports (visually confirmed in `docs/phase102/screenshots/local-login-390x844.png` and `local-login-375x812.png`).
- **Remaining Owner Action:** Deploy only after approving the pending commit in your Git workflow (auto-deploy remains disabled).

### 2. Live `demoMode: true` (`INVESTIGATED — OWNER CONFIG ACTION`)
- **Original Issue:** Live `GET /api/health` returns `"demoMode": true` (`render.yaml:28` sets `VYORA_DEMO_MODE="1"`).
- **Root Cause & Exact Code Blast Radius (`server.ts`):**
  - `server.ts:317-318`: Hard-throws at startup if `VYORA_DEMO_MODE=1` AND `RAZORPAY_MODE=live`.
  - `server.ts:812-821`: Allows simulated Razorpay (`rzp_test_vyora_simulated`) in production when `RAZORPAY_KEY_ID`/`SECRET` are unset and `RAZORPAY_MODE=test`.
  - `server.ts:6517, 8820`: Enables `/api/payments/simulated/complete` and `/api/orders/:orderId/payment/simulate` when `demoModeEnabled` is true (blocked with `403` when off).
  - `server.ts:7975, 8967`: Allows/blocks `order_sim_`/`pay_sim_` settlements and marking simulated orders `Paid`.
  - `server.ts:7157, 7180, 7194, 7202`: Forgot-password OTP fallback **only for seeded demo accounts** when email provider is unconfigured.
  - `server.ts:13396`: Automatic admin bootstrap and demo seeding are **HARD-DISABLED** when `isProductionEnv && isPostgres` — live PG never auto-seeds or resets admin.
  - `server.ts:13458`: Double-lock requires `VYORA_AUTO_SEED_DEMO=1` AND empty DB (`render.yaml` keeps `"0"`).
  - `src/db/pg-qa-guard.ts:246`: PG16 QA tests refuse to run when `VYORA_DEMO_MODE=1`.
- **Files Changed:** None (live Render env untouched; `render.yaml` kept intact per strict rules).
- **Impact on 35 Live Products & Records:** Switching `VYORA_DEMO_MODE="0"` does **NOT** delete, alter, or migrate any product, price, order, customer, stock, or admin record.
- **Test Performed:** Verified full code blast radius + `npm run test:security` (`13/13 PASS`, including production fail-closed checks when demo mode is off).
- **Remaining Owner Action:** **Do NOT switch `VYORA_DEMO_MODE="0"` before setting real Razorpay TEST keys + Brevo creds** (otherwise missing keys intentionally fail closed with `HTTP 503`). After keys are set, change `VYORA_DEMO_MODE="0"` in Render Dashboard and keep `VYORA_AUTO_SEED_DEMO="0"`. Rollback: restore `VYORA_DEMO_MODE="1"` in Render Dashboard if needed.

### 3. Live Razorpay Webhook `HTTP 503` (`ROOT CAUSE CONFIRMED — OWNER ENV ACTION`)
- **Original Issue:** `POST https://vyora-api-b2xc.onrender.com/api/webhooks/razorpay` returned `HTTP 503` (`"Razorpay webhooks are unavailable."`).
- **Root Cause:** `server.ts:577-580` intentionally returns `503` when `RAZORPAY_WEBHOOK_SECRET` is missing/empty. Code itself is sound: captures exact raw bytes (`server.ts:566-568`), validates 64-char hex HMAC-SHA256 with `timingSafeEqual` (`server.ts:584-591`), handles **`refund.created`**, **`refund.processed`**, and **`refund.failed`** idempotently, reconciles `payment_rollback_refunds`, and persists unmatched refunds with `ON CONFLICT (event_key) DO NOTHING`. Webhook failures cannot mark unpaid orders paid.
- **Files Changed:** None (no bug in webhook handler).
- **Test Performed:** Verified handler code + `npm run test:returns` (`2/2 PASS`, refund lifecycle & rollback reconciliation).
- **Remaining Owner Action:** Generate and set `RAZORPAY_WEBHOOK_SECRET` + `RAZORPAY_KEY_ID` (`rzp_test_...`) + `RAZORPAY_KEY_SECRET` in Render Dashboard (`RAZORPAY_MODE=test`), subscribe Razorpay Test webhook to `refund.created`, `refund.processed`, `refund.failed`.

### 4. Dormant WhatsApp Cloud API Code (`PRESERVED DORMANT — NOT DEAD CODE`)
- **Original Issue:** Phase 101 flagged `src/lib/whatsapp-cloud.ts` and Graph API code in `server.ts` alongside Click-to-Chat.
- **Root Cause:** `src/lib/whatsapp-cloud.ts` is actively imported by both `server.ts:50` and `tests/whatsapp-integration.test.mjs:23`. Removing it blindly would break `server.ts` and the test suite.
- **Files Changed:** None.
- **Test Performed:** `node --test tests/whatsapp-integration.test.mjs` (`PASS`).
- **Remaining Owner Action:** Keep `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, and all Cloud API env vars unset so storefront operates strictly as Click-to-Chat (`917507559161`).

### 5. Brevo Email Verification (`CODE VERIFIED — OWNER TEST PENDING`)
- **Root Cause:** `src/lib/email-provider.ts` already implements HTTPS v3 API, strict `parseEmailFrom`, `scrubBrevoSecret`, UUID `idempotencyKey`, `408/425/429/503` transient retry classification, `400 duplicate_parameter` permanent skip, and actionable 401/403/IP/sender hints. Orders never fail/duplicate on email error.
- **Files Changed:** None.
- **Test Performed:** `node --test tests/notifications-orders-inquiries.integration.test.mjs` (`8/8 PASS`).
- **Remaining Owner Action:** Confirm `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`, and verified `BREVO_FROM` in Render Dashboard; run one authorized test-inbox delivery.

### 6. Git Diff vs `2b4547e` (`BLOCKED`)
- **Root Cause:** `.git` directory is absent in this container (`GIT_BLOCKED: .git directory absent`).
- **Remaining Owner Action:** Run `git status`, `git diff --check`, and `git diff --stat 2b4547e..HEAD` in your local clone.

### 7. PostgreSQL SQLite Fallback Guard Note (`DOCUMENTED`)
- Live production uses external PostgreSQL (`provider: "postgres"`, `34` tables, `35` live products). Note that `server.ts:326` logs a warning and falls back to local `data/vyora.sqlite` only if **both** `DATABASE_URL` and `DATABASE_PATH` are completely unset — keep `DATABASE_URL` always set in Render.
