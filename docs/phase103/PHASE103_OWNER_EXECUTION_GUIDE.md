# VYORA — Phase 103 Owner Execution Guide

**Date:** 2027-01-01  
**Repository:** `sakshipatil66/VYORA-E-Commerce-website`  
**Live Backend:** `https://vyora-api-b2xc.onrender.com`  
**Reported Live Commit:** `2b4547e`  
**Safety Lock:** Keep **Auto-Deploy disabled** in Render. Never paste secret values into chat, docs, or Git. Never touch production records, prices, stock, customers, or admin credentials.

---

## 1. Local Git Comparison Against Deployed Commit `2b4547e`

Run these read-only commands in your local repository clone:

```bash
git status
git log -n 5 --oneline
git diff --check
git diff --stat 2b4547e..HEAD
git diff 2b4547e..HEAD -- src/components/auth/LoginSelectionPage.tsx
```

- Confirm the Phase 102 mobile subtitle fix (`src/components/auth/LoginSelectionPage.tsx`) is the only intended UI change.
- Do **not** push to `main` or enable Auto-Deploy until all gates below are approved.

---

## 2. Exact Render Environment Checklist (Keep Auto-Deploy Disabled)

Apply manually in **Render Dashboard → `vyora-api` → Environment** (never commit values):

| Order | Variable | Target Setting | Dependency / Check |
| ---: | --- | --- | --- |
| 1 | `RAZORPAY_MODE` | `test` | **Must stay `test`** (never `live` in this release) |
| 2 | `RAZORPAY_KEY_ID` | `rzp_test_...` *(Test Mode key)* | Generate under Razorpay Dashboard → **Test Mode → API Keys** |
| 3 | `RAZORPAY_KEY_SECRET` | *(Test Mode secret)* | Server-side only; used for HMAC-SHA256 payment verification |
| 4 | `RAZORPAY_WEBHOOK_SECRET` | *(Strong random secret)* | Fixes live `HTTP 503` on `POST /api/webhooks/razorpay` |
| 5 | `EMAIL_PROVIDER` | `brevo` | Preserves free-tier Brevo HTTPS v3 API (`300/day`) |
| 6 | `BREVO_API_KEY` | *(Brevo v3 API key)* | Server-side only (never `VITE_`) |
| 7 | `BREVO_FROM` | *(Verified sender email)* | Must be verified under Brevo → **Senders, Domains & Dedicated IPs** |
| 8 | `VYORA_DEMO_MODE` | **`0` *(ONLY AFTER Steps 1–7 pass)*** | Do **NOT** flip before Razorpay TEST + Brevo are confirmed; keep `VYORA_AUTO_SEED_DEMO=0` |

> Leave `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, and other Cloud API keys **unset** so storefront stays Click-to-Chat (`917507559161`) only.

---

## 3. Razorpay TEST Webhook & Refund Verification (No Real Transactions)

1. In **Razorpay Dashboard → Test Mode → Webhooks → Add New Webhook**:
   - URL: `https://vyora-api-b2xc.onrender.com/api/webhooks/razorpay`
   - Secret: same value set in Render `RAZORPAY_WEBHOOK_SECRET`
   - Active events (exact events handled by `server.ts`):
     - `refund.created`
     - `refund.processed`
     - `refund.failed`
2. Trigger a manual redeploy in Render (Auto-Deploy remains disabled) after setting Steps 1–4.
3. Verify fail-closed responses (safe, read-only signature checks):
   ```bash
   # Expect HTTP 400 ("Missing webhook signature.") — NO LONGER 503
   curl -i -X POST -H "Content-Type: application/json" -d '{}' \
     https://vyora-api-b2xc.onrender.com/api/webhooks/razorpay

   # Expect HTTP 401 ("Invalid webhook signature.")
   curl -i -X POST -H "Content-Type: application/json" \
     -H "x-razorpay-signature: 0000000000000000000000000000000000000000000000000000000000000000" \
     -d '{}' https://vyora-api-b2xc.onrender.com/api/webhooks/razorpay
   ```
4. In **Test Mode**, verify 1 sandbox test checkout (success) and 1 declined test attempt — confirm declined payment never marks an order `Paid`, and replaying the same test refund webhook returns `HTTP 200` idempotently.

---

## 4. Brevo Configuration & Single Authorized Test-Email Procedure

1. Confirm `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`, and verified `BREVO_FROM` are saved in Render (and `NOTIFICATION_WORKER_ENABLED` remains unset/`false` until ready).
2. Confirm Render logs contain zero API key fragments (`scrubBrevoSecret` redacts keys).
3. Using **your own authorized test inbox only** (never a real customer), trigger **1** controlled email test via Admin notification diagnostics or a single test order placed with your authorized test email.
4. Confirm inbox delivery, UTC timestamp, sender display name, subject, and VYORA branding. Record **only** non-secret pass/fail + UTC timestamp.

---

## 5. Safe Read-Only PostgreSQL Health Check

From your secure shell with read-only access to the production `DATABASE_URL` (never print or log `DATABASE_URL`):

```bash
npm run db:health
```

Confirm redacted JSON output shows:
- `"ok": true`
- `"dialect": "postgres"`
- `"tableCount": 34` (or `>= 33` core tables)
- `"migrationsValid": true` (all 5 migrations `001`–`005` matched)
- `"integrityValid": true` and `"integrityIssues": []`
- `"blockedWriteAttempts": 0`

**Do NOT run** `npm run db:init -- --confirm`, seeds, resets, or destructive SQL on production.

---

## 6. Flip `VYORA_DEMO_MODE=0` (Only After Sections 3 & 4 Pass)

1. Confirm Razorpay TEST keys + webhook (`400`/`401` verified) **and** Brevo sender + test email are confirmed.
2. In Render Dashboard, set `VYORA_DEMO_MODE` to `0` (keep `VYORA_AUTO_SEED_DEMO=0` and `RAZORPAY_MODE=test`).
3. Manually redeploy Render.
4. Confirm `GET https://vyora-api-b2xc.onrender.com/api/health` returns `HTTP 200` with `"demoMode": false`, `"provider": "postgres"`, `"status": "connected"`, and `"tableCount": 34`.
5. Confirm all `35` live products remain intact (`GET /api/products` returns `35` items).

---

## 7. Authenticated Storefront & Admin Browser QA

Using **authorized test customer** and **existing Admin** sessions (never share passwords; never modify real customer orders, products, prices, or stock):
- **Customer session:** Verify Home hero slider & animations, `/shop` grid/search/filters/sort, PDP images & pricing, Cart add/update/remove, Checkout Razorpay TEST initialization, Contact enquiry page, and WhatsApp Click-to-Chat (`https://wa.me/917507559161?text=...`) on desktop (`1440×900`) and mobile (`390×844`).
- **Admin session (`/admin`):** Verify dashboard loads cleanly, `35` products visible, orders & customer enquiries lists render, notification channel status reflects Brevo + Click-to-Chat, and logout invalidates the session (`/api/auth/me` returns `401` after logout).

---

## 8. Rollback Steps for Every Environment Change

| Variable Changed | Immediate Rollback | Effect & Safety Note |
| --- | --- | --- |
| `VYORA_DEMO_MODE` (`1` → `0`) | Set back to `1` & manual redeploy | Restores simulated test checkout/OTP fallback; zero DB records touched |
| `RAZORPAY_WEBHOOK_SECRET` | Remove or revert to prior secret & manual redeploy | Returns to safe `503` fail-closed (or prior secret); unpaid orders never marked paid |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Revert to prior Test keys & manual redeploy | Keeps `RAZORPAY_MODE=test`; never switch to `live` |
| `RAZORPAY_MODE` | Keep `test` *(never changed in Phase 103)* | No rollback needed |
| `EMAIL_PROVIDER` / `BREVO_API_KEY` / `BREVO_FROM` | Revert to prior values (or unset) & manual redeploy | Orders remain unaffected on email failure |
| Code deploy (`LoginSelectionPage.tsx`) | Roll back Render deploy to commit `2b4547e` | Restores prior UI with zero DB impact |
