# Non-Secret Staging Evidence Template (Copy & Paste Back)

> **Never** include passwords, API keys, tokens, webhook secrets, or full `DATABASE_URL` connection strings.

```text
1. Render Staging URL: https://...
2. Redacted GET /api/health JSON (HTTP status + body):
   HTTP ___
   { "status": "...", "demoMode": ___, "database": { "provider": "...", "status": "...", "tableCount": ___ } }

3. Netlify Staging URL: https://...
   Storefront loads cleanly (yes/no): ___
   Proxied /api/health returns 200 (yes/no): ___
   WhatsApp button opens https://wa.me/917507559161 (desktop/mobile): ___

4. PostgreSQL Staging (NO full DATABASE_URL):
   Confirmed staging (NOT production): yes/no
   PostgreSQL version: 16.___
   Redacted npm run db:health summary: ___
   Migration status:
   - 001_initial_vyora_schema: ___
   - 002_newsletter_subscribers: ___
   - 003_notification_retry_worker: ___
   - 004_password_reset_otp_lockout: ___
   - 005_whatsapp_consent_and_webhook_index: ___

5. Razorpay TEST Mode (NO keys/secrets):
   Successful TEST order/payment status: ___
   Failed TEST payment rejected cleanly (yes/no): ___
   Webhook test (400 unsigned / 401 invalid / 200 refund event): ___

6. Brevo Email (NO API key):
   Test email HTTP/send status: ___
   Inbox delivery timestamp (UTC): ___

7. Backup & Restore:
   Snapshot ID / name: ___
   Snapshot timestamp (UTC): ___
   Restore verification status: ___
```
