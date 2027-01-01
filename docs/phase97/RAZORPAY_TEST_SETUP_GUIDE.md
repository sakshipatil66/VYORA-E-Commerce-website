# Razorpay TEST Mode Setup Guide

Matches the exact implementation in `server.ts`.

> **Never** switch to Live Mode or enter `rzp_live_...` keys during staging.

1. **Switch to Test Mode:** Razorpay Dashboard → toggle top bar to **Test Mode**.
2. **Generate Test API Keys:** **Account & Settings → API Keys → Generate Test Key**. Store securely in Render staging env only:
   - `RAZORPAY_MODE=test`
   - `RAZORPAY_KEY_ID=rzp_test_...`
   - `RAZORPAY_KEY_SECRET=<test secret>`
3. **Configure Test Webhook (matches `server.ts:576-595` exactly):**
   - **Account & Settings → Webhooks → Add New Webhook**
   - Webhook URL: `https://<render-staging-host>/api/webhooks/razorpay`
   - Secret: generate a strong random secret and save it in Render staging env as `RAZORPAY_WEBHOOK_SECRET`.
   - **Exact events processed by `server.ts:593`:**
     - `refund.created`
     - `refund.processed`
     - `refund.failed`
   - *(Note: Order payment confirmation is verified synchronously via server-side HMAC-SHA256 over `${razorpayOrderId}|${razorpayPaymentId}`. Other webhook event types safely return `200 { received: true, ignored: true }`.)*
4. **Verification steps on staging:**
   - Complete 1 **successful** Razorpay TEST checkout using Razorpay test card/UPI details → confirm order & payment status persist in PostgreSQL.
   - Attempt 1 **failed** TEST payment → confirm order is not falsely marked paid.
   - Send an unsigned `POST https://<render-staging-host>/api/webhooks/razorpay` → confirm HTTP `400` (`Missing webhook signature.`).
   - Send a bad hex signature via `x-razorpay-signature` → confirm HTTP `401` (`Invalid webhook signature.`).
   - Trigger 1 refund event in Razorpay Test Mode → confirm HTTP `200` and idempotent status update.
