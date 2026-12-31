# VYORA order lifecycle setup

## Razorpay webhooks

Configure the Razorpay dashboard to post refund events to `/api/webhooks/razorpay`, including `refund.processed` and `refund.failed`. Set the webhook secret as `RAZORPAY_WEBHOOK_SECRET` in the deployment secret store or local `.env`; it is separate from `RAZORPAY_KEY_SECRET`. The endpoint validates the HMAC signature against the raw request body. Webhook handling is disabled in `VYORA_TEST_MODE`.

## Email integration (Resend HTTPS API / Brevo HTTPS API / SMTP over TLS) — Active

VYORA uses the existing **Resend Email** integration (with **Brevo HTTPS API** and SMTP over TLS/STARTTLS alternatives when configured) to send automatic `multipart/alternative` emails (plain-text + branded VYORA HTML) for customer registration welcome, password reset OTPs, order confirmation, order status / delivery updates, shipment tracking, concierge inquiry confirmation, returns, refunds, and administrator operational alerts.

Resend uses server environment variables (`RESEND_API_KEY`, `RESEND_FROM`, optional `EMAIL_PROVIDER`) — do not commit secrets to source control.

Brevo HTTPS API (port `443`, compatible with Render Free where outbound SMTP ports `25`/`465`/`587` are blocked) uses:
- `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`, `BREVO_FROM` (bare `email@domain` or `"Display Name <email@domain>"`).
- Free-tier notes: 300 emails/day (no rollover), mandatory verified sender/domain in Brevo (*Senders, Domains & Dedicated IPs*), free-tier "Sent with Brevo" badge, and free `@gmail.com` senders lack custom SPF/DKIM alignment so inbox filtering may be stricter than a verified custom domain. If Brevo returns HTTP `401`/`403` for an unrecognised IP, authorize the server IP or disable IP restriction in Brevo *Security → Authorised IPs*.

SMTP fallback supports:
- `SMTP_HOST`, `SMTP_PORT` (defaults to `465` implicit TLS; ports `587` and `2525` enforce mandatory `STARTTLS` regardless of `SMTP_SECURE=true|false`), `SMTP_SECURE` (`true` for implicit TLS on `465` or custom TLS ports; `starttls` for custom STARTTLS ports; unencrypted ports/modes such as `25` are rejected), `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` (bare `email@domain` or `"Display Name <email@domain>"`), optional `SMTP_HELO_NAME` (defaults to the `SMTP_FROM` sender domain), and optional `SMTP_CONNECT_TIMEOUT_MS`.

PostgreSQL connection pool sizing uses optional `DATABASE_POOL_MAX` (default `5`, clamped to range `1–20`).

Delivery status tracking, provider connectivity verification, and manual test sends are managed in **Admin Dashboard → Smart Alerts → Channel Settings** (`GET /api/admin/notification-settings`, `POST /api/admin/notification-test`, `GET /api/admin/notification-deliveries`, and `POST /api/admin/notification-deliveries/:deliveryId/retry`). Unconfigured providers fail transparently with `not_configured` and never report simulated success in production.

## WhatsApp integration (Click-to-Chat Active · Cloud API Inactive)

**Active setup (no Meta Developer setup required):**
- **Storefront Click-to-Chat (`wa.me`)**: Configured at build time via `VITE_WHATSAPP_BUSINESS_NUMBER` (international digits, e.g. `919876543210` without hardcoding). The floating WhatsApp button (`WhatsAppFloatButton.tsx`), footer link (`Footer.tsx`), and Contact page (`ContactPage.tsx`) open direct `wa.me` chat with VYORA concierge. When unset, storefront buttons open a safe fallback dialog pointing customers to the Contact page.
- **Automatic order & lifecycle notifications** are sent via **Resend Email** only. Automated **WhatsApp Cloud API** outbound delivery **defaults to disabled** (`whatsappEnabled: false`), and new automatic WhatsApp Cloud API delivery jobs are not queued or dispatched unless explicitly enabled on the server. Storefront Click-to-Chat (`wa.me`) operates independently of automated outbound WhatsApp delivery.
- No Meta Developer account, Business verification, access tokens, webhooks, or WhatsApp template approvals are required for normal operation.

**Legacy / inactive Cloud API reference (retained non-destructively for DB & test compatibility):**
- The dormant Meta WhatsApp Business Cloud API code (`src/lib/whatsapp-cloud.ts`) and PostgreSQL Migration `005_whatsapp_consent_and_webhook_index` remain intact in the repository so existing Neon schema history and checksums stay valid.
- If ever activated in the future, required server environment variables are (never commit values to source control):
- `WHATSAPP_ACCESS_TOKEN` (permanent System User token, secret)
- `WHATSAPP_PHONE_NUMBER_ID` (numeric Meta Phone Number ID, 6–24 digits)
- `WHATSAPP_API_VERSION` (strictly validated format like `v21.0`)
- `WHATSAPP_TEMPLATE_LANGUAGE` (Meta template language code, defaults to `en`)
- `WHATSAPP_DEFAULT_COUNTRY_CODE` (optional explicit 1–3 digit default, e.g. `91`; when unset, 10-digit local numbers without a country code are rejected instead of silently assuming a country code)
- `WHATSAPP_WEBHOOK_VERIFY_TOKEN` (secret verified with `timingSafeEqual` on `GET /api/webhooks/whatsapp`)
- `WHATSAPP_APP_SECRET` (secret used for raw-body `x-hub-signature-256` HMAC verification on `POST /api/webhooks/whatsapp`)

### Fixed WhatsApp template contracts (all 19 events, language: `WHATSAPP_TEMPLATE_LANGUAGE` default `en`)

`account_welcome` is email-only. All 19 WhatsApp events use fixed, deterministic body parameter counts defined in `src/lib/whatsapp-cloud.ts`:

| Event | Environment variable | Audience | Placeholders | Ordered parameters (`{{1}}..{{N}}`) | Recommended Meta Utility body |
|---|---|---|---|---|---|
| `order_confirmed` | `WHATSAPP_TEMPLATE_ORDER_CONFIRMED` | Customer | 3 | `order_id`, `order_total`, `status` | `Thank you for your VYORA order {{1}}. Total: {{2}}. Status: {{3}}.` |
| `order_status_updated` | `WHATSAPP_TEMPLATE_ORDER_STATUS_UPDATED` | Customer | 4 | `order_id`, `status`, `courier_name`, `tracking_number` | `Your VYORA order {{1}} status is now {{2}}. Courier: {{3}}. Tracking: {{4}}.` |
| `shipment_updated` | `WHATSAPP_TEMPLATE_SHIPMENT_UPDATED` | Customer | 5 | `order_id`, `courier_name`, `tracking_number`, `estimated_delivery`, `shipment_status` | `Shipment update for VYORA order {{1}}. Courier: {{2}}, Tracking: {{3}}, ETA: {{4}}, Status: {{5}}.` |
| `inquiry_received` | `WHATSAPP_TEMPLATE_INQUIRY_RECEIVED` | Customer | 4 | `inquiry_id`, `subject`, `patron_name`, `status` | `VYORA received inquiry {{1}} ({{2}}) from {{3}}. Status: {{4}}. Our concierge will respond shortly.` |
| `return_requested` | `WHATSAPP_TEMPLATE_RETURN_REQUESTED` | Customer | 4 | `order_id`, `return_id`, `refund_estimate`, `status` | `We received return request {{2}} for VYORA order {{1}}. Estimated refund: {{3}}. Status: {{4}}.` |
| `return_approved` | `WHATSAPP_TEMPLATE_RETURN_APPROVED` | Customer | 4 | `order_id`, `return_id`, `refund_estimate`, `status` | `Your return request {{2}} for VYORA order {{1}} is approved. Estimated refund: {{3}}. Status: {{4}}.` |
| `return_rejected` | `WHATSAPP_TEMPLATE_RETURN_REJECTED` | Customer | 3 | `order_id`, `return_id`, `status` | `Update on return request {{2}} for VYORA order {{1}}. Current status: {{3}}. Contact concierge for details.` |
| `return_received` | `WHATSAPP_TEMPLATE_RETURN_RECEIVED` | Customer | 3 | `order_id`, `return_id`, `status` | `We received your returned item for VYORA order {{1}} (return {{2}}). Status: {{3}}.` |
| `return_inspected` | `WHATSAPP_TEMPLATE_RETURN_INSPECTED` | Customer | 4 | `order_id`, `return_id`, `refund_estimate`, `status` | `Inspection is complete for return {{2}} (VYORA order {{1}}). Refund amount: {{3}}. Status: {{4}}.` |
| `refund_initiated` | `WHATSAPP_TEMPLATE_REFUND_INITIATED` | Customer | 4 | `order_id`, `refund_id`, `refund_amount`, `status` | `Refund {{2}} of {{3}} for VYORA order {{1}} has been initiated. Status: {{4}}.` |
| `refund_successful` | `WHATSAPP_TEMPLATE_REFUND_SUCCESSFUL` | Customer | 4 | `order_id`, `refund_id`, `refund_amount`, `status` | `Refund {{2}} of {{3}} for VYORA order {{1}} succeeded. Status: {{4}}.` |
| `refund_failed` | `WHATSAPP_TEMPLATE_REFUND_FAILED` | Customer | 4 | `order_id`, `refund_id`, `refund_amount`, `status` | `Refund {{2}} of {{3}} for VYORA order {{1}} could not be completed. Status: {{4}}. Our team is reviewing.` |
| `refund_delayed` | `WHATSAPP_TEMPLATE_REFUND_DELAYED` | Customer | 4 | `order_id`, `refund_id`, `refund_amount`, `status` | `Refund {{2}} of {{3}} for VYORA order {{1}} is delayed and under reconciliation. Status: {{4}}.` |
| `admin_new_order` | `WHATSAPP_TEMPLATE_ADMIN_NEW_ORDER` | Admin | 3 | `order_id`, `order_total`, `status` | `VYORA Admin: New order {{1}} placed for {{2}}. Status: {{3}}.` |
| `admin_new_inquiry` | `WHATSAPP_TEMPLATE_ADMIN_NEW_INQUIRY` | Admin | 4 | `inquiry_id`, `subject`, `patron_name`, `status` | `VYORA Admin: New inquiry {{1}} ({{2}}) from {{3}}. Status: {{4}}.` |
| `admin_new_return` | `WHATSAPP_TEMPLATE_ADMIN_NEW_RETURN` | Admin | 3 | `order_id`, `return_id`, `status` | `VYORA Admin: New return request {{2}} for order {{1}}. Status: {{3}}.` |
| `admin_inspection_completed` | `WHATSAPP_TEMPLATE_ADMIN_INSPECTION_COMPLETED` | Admin | 4 | `order_id`, `return_id`, `refund_estimate`, `status` | `VYORA Admin: Inspection completed for return {{2}} (order {{1}}). Amount: {{3}}. Status: {{4}}.` |
| `admin_refund_failed` | `WHATSAPP_TEMPLATE_ADMIN_REFUND_FAILED` | Admin | 4 | `order_id`, `refund_id`, `refund_amount`, `status` | `VYORA Admin Alert: Refund {{2}} of {{3}} for order {{1}} failed. Status: {{4}}.` |
| `admin_refund_reconciliation` | `WHATSAPP_TEMPLATE_ADMIN_REFUND_RECONCILIATION` | Admin | 4 | `order_id`, `refund_id`, `refund_amount`, `status` | `VYORA Admin Alert: Refund {{2}} of {{3}} for order {{1}} requires reconciliation. Status: {{4}}.` |

### Customer consent, opt-out & PostgreSQL Migration 005

- All existing and new customers default to `whatsapp_opt_in = 0` (**not opted in**). Consent checkboxes in Checkout and Account Profile are always unchecked by default.
- Consent must be explicitly granted by the customer via `PUT /api/auth/whatsapp-consent` (`{ optIn: boolean }`, customer accounts only—administrator accounts receive `HTTP 403`) or optional `whatsappOptIn: true` on `POST /api/orders`.
- Changing a customer's saved phone number via `PATCH /api/auth/profile` immediately resets `whatsapp_opt_in = 0`, `whatsapp_opt_in_at = NULL`, and `whatsapp_opt_out_at = NULL`, requiring fresh explicit opt-in for the new number. Name-only and unchanged-phone updates preserve existing consent.
- Profile opt-out (`PUT /api/auth/whatsapp-consent` with `{ optIn: false }`) and verified inbound webhook messages matching standalone opt-out keywords (`STOP`, `STOP ALL`, `STOPALL`, `UNSUBSCRIBE`, `CANCEL`, `END`, `QUIT`, `OPTOUT`, `OPT OUT`) immediately set `whatsapp_opt_in = 0`, record `whatsapp_opt_out_at`, and disable both **queued** and **retry-eligible failed** customer WhatsApp deliveries (`status = 'queued' OR (status = 'failed' AND retry_eligible = 1)` → `status = 'disabled'`, `retry_eligible = 0`, `next_retry_at = ''`). Re-enabling requires fresh explicit customer opt-in.
- Admin operational WhatsApp alerts are handled separately from customer consent (routed to active staff accounts with the required permission and a valid normalized phone number, independent of customer `whatsapp_opt_in`; Admin consent summary counts include `role = 'customer'` accounts only).
- Webhook status transitions preserve monotonicity: `read` and `failed` are terminal, `delivered` only advances to `read`, and `sent` advances to `delivered`, `read`, or `failed` without corrupting `last_error`.
- Migration `005_whatsapp_consent_and_webhook_index` SQL (additive and idempotent, preserving migrations `001`–`004` checksums):

```sql
ALTER TABLE users ADD COLUMN IF NOT EXISTS whatsapp_opt_in INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS whatsapp_opt_in_at TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS whatsapp_opt_out_at TEXT;
CREATE INDEX IF NOT EXISTS idx_notification_deliveries_provider_msg ON notification_deliveries (provider_message_id) WHERE provider_message_id <> '';
```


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
