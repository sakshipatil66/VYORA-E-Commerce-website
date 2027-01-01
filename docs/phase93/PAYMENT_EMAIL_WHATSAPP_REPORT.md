# VYORA — Payment, Email & WhatsApp Setup Report (Phase 93)

## 1. Razorpay TEST Mode — **`PARTIAL`** (blocked on keys)
1. In Razorpay Dashboard, switch the toggle to **Test Mode** (never Live Mode).
2. Generate Test API Key ID (`rzp_test_...`) and Secret; add them to Render staging env.
3. Add a Test Webhook pointing to `https://<render-staging-host>/api/webhooks/razorpay` with events `payment.captured`, `payment.failed`, `order.paid`; copy its signing secret into `RAZORPAY_WEBHOOK_SECRET`.
4. Verify in staging: create test order, complete/fail sandbox payment, confirm server signature verification and order sync, verify invalid webhook signature is rejected.

## 2. Brevo Free-Tier Email — **`PARTIAL`** (blocked on credentials)
1. In Brevo Dashboard, verify your sender email/domain (free tier supports 300 emails/day).
2. Create a v3 API key and set `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`, and `BREVO_FROM` in Render staging env.
3. Send one controlled order confirmation and one status update email to an authorized test inbox; confirm delivery and verify logs redact the API key.

## 3. WhatsApp Click-to-Chat — **`PARTIAL`** (pending deployed URL check)
1. Confirm `VITE_WHATSAPP_BUSINESS_NUMBER=917507559161` is set during the Netlify staging build.
2. On the deployed staging site (desktop + mobile), click the floating WhatsApp button, footer link, and Contact page link and verify they open `https://wa.me/917507559161?text=...`.
3. Keep Click-to-Chat only — no Cloud API or automated messaging.
