# Integration Readiness (Phase 99)

- **WhatsApp (`PARTIAL`):** Preserve `917507559161`, Click-to-Chat only (`https://wa.me/917507559161`). No Cloud API.
- **Razorpay TEST (`PARTIAL`):** `RAZORPAY_MODE="test"`, server-side HMAC verification, refund webhook events **`refund.created`**, **`refund.processed`**, **`refund.failed`** (`server.ts:593`). No live payments.
- **Brevo (`PARTIAL`):** Free-tier HTTPS API (`POST https://api.brevo.com/v3/smtp/email`), verified sender, redacted secrets. No unauthorized emails sent.
