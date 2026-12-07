# VYORA order lifecycle setup

## Razorpay webhooks

Configure the Razorpay dashboard to post refund events to `/api/webhooks/razorpay`, including `refund.processed` and `refund.failed`. Set the webhook secret as `RAZORPAY_WEBHOOK_SECRET` in the deployment secret store or local `.env`; it is separate from `RAZORPAY_KEY_SECRET`. The endpoint validates the HMAC signature against the raw request body. Webhook handling is disabled in `VYORA_TEST_MODE`.

## Email and WhatsApp

This repository currently has no email or WhatsApp delivery adapter and no corresponding provider settings. Do not set made-up credentials or report delivery as successful. Choose and integrate a provider before enabling order-event messages. For example, a Resend adapter would require `RESEND_API_KEY` and a verified `EMAIL_FROM`; a Meta WhatsApp Cloud API adapter would require `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, and `WHATSAPP_API_VERSION`. Store these only in `.env` locally or the deployment secret manager, never in source control. Add durable per-event delivery records, retry/idempotency handling, and test-mode suppression as part of that provider integration.

Receipts are downloadable as standalone HTML files from the order confirmation and My Orders screens. Email attachment or secure-link delivery is not available until an email provider is integrated.
