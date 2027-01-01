# VYORA — Phase 104 Exact Remaining Owner Actions

Keep **Auto-Deploy disabled**. Never paste secrets into chat or Git.

1. **Local Git Clone:** Run `git status`, `git diff --stat 2b4547e..HEAD`, and inspect `src/components/auth/LoginSelectionPage.tsx`. Confirm exact commit intended for release.
2. **Render — Razorpay TEST:** Set `RAZORPAY_MODE=test`, `RAZORPAY_KEY_ID` (`rzp_test_...`), `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`. Subscribe Razorpay Test Mode webhook `https://vyora-api-b2xc.onrender.com/api/webhooks/razorpay` to `refund.created`, `refund.processed`, `refund.failed`. Manual redeploy and confirm unsigned POST → `400`, bad signature → `401` (no longer `503`), plus idempotent test refund webhook (`200`).
3. **Render — Brevo Free Tier:** Set `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`, and verified `BREVO_FROM`. Trigger **1** test email to your own explicitly authorized inbox and confirm delivery timestamp + zero key leaks in logs.
4. **PostgreSQL Read-Only Health:** Run `npm run db:health` against the production `DATABASE_URL` in your secure shell and confirm `ok: true`, `dialect: "postgres"`, `migrationsValid: true`, `integrityValid: true`, `blockedWriteAttempts: 0`.
5. **Flip `VYORA_DEMO_MODE=0` (ONLY AFTER Steps 2 & 3 pass):** Keep `VYORA_AUTO_SEED_DEMO=0` and `RAZORPAY_MODE=test`. Manual redeploy and verify `GET /api/health` returns `demoMode: false` and `GET /api/products` returns `35`. *(Rollback: set `VYORA_DEMO_MODE=1` and redeploy.)*
6. **Authenticated QA:** Using authorized test customer and existing admin sessions, verify browsing, PDP, cart, checkout, `/admin`, orders, enquiries, notifications, WhatsApp (`917507559161`), and logout (`401`).
7. **Return Non-Secret Results:** Paste only redacted pass/fail outputs + UTC timestamps so the final release gate can move from `BLOCKED` to `READY FOR OWNER APPROVAL`.
