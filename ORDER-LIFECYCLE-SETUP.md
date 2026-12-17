# VYORA order lifecycle setup

## Razorpay webhooks

Configure the Razorpay dashboard to post refund events to `/api/webhooks/razorpay`, including `refund.processed` and `refund.failed`. Set the webhook secret as `RAZORPAY_WEBHOOK_SECRET` in the deployment secret store or local `.env`; it is separate from `RAZORPAY_KEY_SECRET`. The endpoint validates the HMAC signature against the raw request body. Webhook handling is disabled in `VYORA_TEST_MODE`.

## Email integration (SMTP over implicit TLS)

VYORA includes an email delivery adapter in `server.ts` sending `multipart/alternative` messages with a plain-text part and a branded VYORA HTML part across customer registration welcome, password reset OTPs, order confirmation, order status / delivery updates, shipment tracking, concierge inquiry confirmation, returns, refunds, and administrator operational alerts.

Required server environment variables (configure in Render or local `.env`, never in source control):
- `SMTP_HOST`, `SMTP_PORT` (defaults to `465`), `SMTP_SECURE=true` (required in production unless port `465`), `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, and optional `SMTP_HELO_NAME`.

Delivery status tracking, provider connectivity verification, and manual test sends are managed in **Admin Dashboard → Smart Alerts → Channel Settings** (`GET /api/admin/notification-settings`, `POST /api/admin/notification-test`, `GET /api/admin/notification-deliveries`, and `POST /api/admin/notification-deliveries/:deliveryId/retry`). Unconfigured providers fail transparently with `not_configured` and never report simulated success in production.

## WhatsApp integration (Meta Business Cloud API)

VYORA integrates with Meta's WhatsApp Business Cloud API (`https://graph.facebook.com/<version>/<phone_number_id>/messages`) and receives delivery/read webhook updates at `GET/POST /api/webhooks/whatsapp` (verifying `WHATSAPP_WEBHOOK_VERIFY_TOKEN` for subscription and `x-hub-signature-256` HMAC using `WHATSAPP_APP_SECRET`).

Required server environment variables:
- `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_API_VERSION` (for example `v21.0`), `WHATSAPP_TEMPLATE_LANGUAGE` (defaults to `en`).
- `WHATSAPP_WEBHOOK_VERIFY_TOKEN` and `WHATSAPP_APP_SECRET` for webhook status updates (`sent` → `delivered` → `read` / `failed`).
- Approved Meta template name environment variables listed in `.env.example` (`WHATSAPP_TEMPLATE_ORDER_CONFIRMED`, `WHATSAPP_TEMPLATE_ORDER_STATUS_UPDATED`, `WHATSAPP_TEMPLATE_SHIPMENT_UPDATED`, `WHATSAPP_TEMPLATE_INQUIRY_RECEIVED`, `WHATSAPP_TEMPLATE_RETURN_*`, `WHATSAPP_TEMPLATE_REFUND_*`, and `WHATSAPP_TEMPLATE_ADMIN_*`).

## Receipts

Order receipts are downloadable as standalone branded HTML files from the order confirmation and My Orders screens.
