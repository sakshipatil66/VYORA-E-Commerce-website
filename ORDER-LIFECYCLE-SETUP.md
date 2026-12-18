# VYORA order lifecycle setup

## Razorpay webhooks

Configure the Razorpay dashboard to post refund events to `/api/webhooks/razorpay`, including `refund.processed` and `refund.failed`. Set the webhook secret as `RAZORPAY_WEBHOOK_SECRET` in the deployment secret store or local `.env`; it is separate from `RAZORPAY_KEY_SECRET`. The endpoint validates the HMAC signature against the raw request body. Webhook handling is disabled in `VYORA_TEST_MODE`.

## Email integration (SMTP over TLS / STARTTLS)

VYORA includes an email delivery adapter in `server.ts` sending `multipart/alternative` messages with a plain-text part and a branded VYORA HTML part across customer registration welcome, password reset OTPs, order confirmation, order status / delivery updates, shipment tracking, concierge inquiry confirmation, returns, refunds, and administrator operational alerts.

Required server environment variables (configure in Render or local `.env`, never in source control):
- `SMTP_HOST`, `SMTP_PORT` (defaults to `465` implicit TLS; ports `587` and `2525` enforce mandatory `STARTTLS` regardless of `SMTP_SECURE=true|false`), `SMTP_SECURE` (`true` for implicit TLS on `465` or custom TLS ports; `starttls` for custom STARTTLS ports; unencrypted ports/modes such as `25` are rejected), `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` (bare `email@domain` or `"Display Name <email@domain>"`), and optional `SMTP_HELO_NAME` (defaults to the `SMTP_FROM` sender domain).

Delivery status tracking, provider connectivity verification, and manual test sends are managed in **Admin Dashboard → Smart Alerts → Channel Settings** (`GET /api/admin/notification-settings`, `POST /api/admin/notification-test`, `GET /api/admin/notification-deliveries`, and `POST /api/admin/notification-deliveries/:deliveryId/retry`). Unconfigured providers fail transparently with `not_configured` and never report simulated success in production.

## WhatsApp integration (Meta Business Cloud API)

VYORA integrates with Meta's WhatsApp Business Cloud API (`https://graph.facebook.com/<version>/<phone_number_id>/messages`) and receives delivery/read webhook updates at `GET/POST /api/webhooks/whatsapp` (verifying `WHATSAPP_WEBHOOK_VERIFY_TOKEN` for subscription and `x-hub-signature-256` HMAC using `WHATSAPP_APP_SECRET`).

Required server environment variables:
- `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_API_VERSION` (for example `v21.0`), `WHATSAPP_TEMPLATE_LANGUAGE` (defaults to `en`).
- `WHATSAPP_WEBHOOK_VERIFY_TOKEN` and `WHATSAPP_APP_SECRET` for webhook status updates (`sent` → `delivered` → `read` / `failed`).
- Approved Meta template name environment variables listed in `.env.example` (`WHATSAPP_TEMPLATE_ORDER_CONFIRMED`, `WHATSAPP_TEMPLATE_ORDER_STATUS_UPDATED`, `WHATSAPP_TEMPLATE_SHIPMENT_UPDATED`, `WHATSAPP_TEMPLATE_INQUIRY_RECEIVED`, `WHATSAPP_TEMPLATE_RETURN_*`, `WHATSAPP_TEMPLATE_REFUND_*`, and `WHATSAPP_TEMPLATE_ADMIN_*`).

## Persistent Notification Retry Worker (Phase 1B)

- **Atomic worker claiming & crash recovery:** `notification_deliveries` uses five additive tracking columns (`next_retry_at`, `retry_eligible`, `claim_token`, `claimed_until`, `dispatch_started`) with PostgreSQL `LIMIT ... FOR UPDATE OF notification_deliveries SKIP LOCKED` claims (and serialized SQLite `BEGIN IMMEDIATE` DB-only transactions queued on `txQueue` via `runSerializedNotificationWrite`) so concurrent instances or worker/HTTP writes never claim, lock-collide on, or duplicate the same delivery, and zero external network I/O runs inside database transactions. Initial queued claims enforce `next_retry_at` deadlines (`next_retry_at = '' OR next_retry_at <= now`) and match only `status = 'queued'`.
- **5-attempt maximum & backoff:** Transient SMTP pre-`DATA` rejections (`421`/`450`/`451`/`452`), pre-transmission network errors, and Meta WhatsApp `429` / proven pre-acceptance `503` / `is_transient` `408`/`425` errors schedule retries up to a hard cap of `5` total attempts using bounded exponential backoff + jitter (or clamped `Retry-After`).
- **Strict WhatsApp HTTP 2xx & `unconfirmed` safety:** HTTP `2xx` WhatsApp responses are marked `sent` **only** when a genuine non-empty `messages[0].id` is returned (no synthetic IDs). Empty/malformed `2xx` responses, `2xx` lacking `messages[0].id`, ambiguous `5xx`/`503` responses (even with `Retry-After`), post-transmission timeouts/socket drops, SMTP post-`DATA` uncertainty, and expired mid-dispatch leases become `unconfirmed` (`retry_eligible = 0`) and are never automatically retried.
- **Manual retries & shutdown:** `POST /api/admin/notification-deliveries/:deliveryId/retry` enforces Admin + `manage_notifications` RBAC, rejects active leases, `unconfirmed`, `not_configured`, `disabled`, and `attempt_count >= 5` rows with `HTTP 409`, executes delivery state reset + `audit_logs` insertion inside one database transaction before post-commit scheduling, and keeps manual retries of `retry_eligible = 0` rows as a single explicit attempt (preserving `retry_eligible = 0` even on transient provider errors). `SIGINT`/`SIGTERM` stops claiming new work and drains active deliveries cleanly before closing the database pool.

## Password Reset OTP Attempt Lockout (PostgreSQL Migration 004)

- **Durable 5-attempt per-token lockout:** `POST /api/auth/reset-password` enforces a hard maximum of `5` failed verification attempts per active reset token stored persistently in `password_reset_tokens.failed_attempts` and `password_reset_tokens.locked_at` (with uniform `HTTP 400` responses so account existence is never revealed, layered behind the IP-based auth rate limiter).
- **Exact Migration 004 SQL & deployment prerequisite:** `src/db/schema-postgres.ts` registers additive migration `004_password_reset_otp_lockout` without modifying migrations `001`–`003`. Ensure startup `ensurePostgresSchema` or `npm run db:init` applies these statements to an existing PostgreSQL/Neon database before deploying this code:

```sql
ALTER TABLE password_reset_tokens ADD COLUMN IF NOT EXISTS failed_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE password_reset_tokens ADD COLUMN IF NOT EXISTS locked_at TEXT;
```

## Receipts

Order receipts are downloadable as standalone branded HTML files from the order confirmation and My Orders screens.
