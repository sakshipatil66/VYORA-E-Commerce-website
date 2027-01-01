# VYORA — Phase 102 Owner Actions (Required Before `READY`)

Keep **Auto-Deploy disabled** and preserve all `35` live products, orders, customers, stock, prices, and admin credentials.

1. **Git Verification (Local Clone):**
   - Run `git status`, `git diff --check`, and `git diff --stat 2b4547e..HEAD`.
   - Confirm whether `src/components/auth/LoginSelectionPage.tsx` (Phase 102 mobile subtitle fix) is the only pending change to review before any future release.
2. **Configure Razorpay TEST Credentials & Fix Webhook `503`:**
   - In Render Dashboard, confirm `RAZORPAY_MODE=test` and set `RAZORPAY_KEY_ID` (`rzp_test_...`), `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`.
   - In Razorpay Dashboard (**Test Mode → Webhooks**), point `https://vyora-api-b2xc.onrender.com/api/webhooks/razorpay` to **`refund.created`**, **`refund.processed`**, and **`refund.failed`**.
   - Verify unsigned POST returns `400` and invalid signature returns `401` (no longer `503`).
3. **Verify Brevo Free-Tier Email:**
   - Confirm `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`, and verified `BREVO_FROM` in Render Dashboard.
   - Send **1 authorized test email** to your own inbox and confirm delivery + zero key leaks in logs.
4. **Disable Demo Mode Safely (Only After Steps 2 & 3):**
   - Set `VYORA_DEMO_MODE="0"` (keep `VYORA_AUTO_SEED_DEMO="0"` and `RAZORPAY_MODE="test"`).
   - Confirm `GET /api/health` returns `200`, `provider: "postgres"`, `demoMode: false`, and `tableCount: 34`.
5. **Run Read-Only PostgreSQL Checksum Check:**
   - From your secure shell pointing at the PG database, run `npm run db:health` and confirm `ok: true`, `migrationsValid: true` (`001`–`005`), and `integrityValid: true`.
   - Verify automated backups / latest snapshot ID.
6. **Authenticated Storefront & Admin Walkthrough:**
   - Sign in with an authorized test customer account to verify hero carousel, `/shop`, PDP, cart, checkout, Razorpay TEST success/fail, order confirmation email, WhatsApp Click-to-Chat (`917507559161`), and contact inquiry.
   - Sign in to `/admin` to confirm products (`35`), orders, enquiries, and email status actions work properly without altering real records.
7. **WhatsApp Cloud API Decision:**
   - Keep all `WHATSAPP_*` Cloud API env vars unset so only Click-to-Chat (`917507559161`) is active.
