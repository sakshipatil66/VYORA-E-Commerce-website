# Razorpay TEST Validation (Phase 98)

**Status:** `PARTIAL` (code verified; live sandbox keys unset).

- Defaults to `test` mode; rejects `live` with `VYORA_TEST_MODE=1` or `VYORA_DEMO_MODE=1`.
- Synchronous payment verification validates HMAC-SHA256 (`timingSafeEqual`) over `${razorpayOrderId}|${razorpayPaymentId}`.
- Webhook `POST /api/webhooks/razorpay` (`server.ts:576-595`):
  - Missing secret → `503`. Missing signature → `400`. Invalid `x-razorpay-signature` → `401`.
  - Explicitly processes **`refund.created`**, **`refund.processed`**, and **`refund.failed`** idempotently.
  - All other event types return `200 { received: true, ignored: true }`.
- No live payments initiated; `RAZORPAY_MODE="test"` preserved.
