# VYORA — Staging Evidence Register (Phase 95)

> **DO NOT** paste passwords, API keys, tokens, full `DATABASE_URL` connection strings, or webhook secrets into this register.

## A. Render (Staging Backend)
- **Staging service URL (`https://...`):** _pending_
- **`GET /api/health` HTTP status:** _pending (expected `200`)_
- **`GET /api/health` JSON (non-secret):** _pending (expected `status: "ok"`, `demoMode: true`, `database.provider: "postgres"`, `tableCount: 33`)_
- **`demoMode` confirmed `true`:** _pending_
- **Evidence Type:** _User-Provided / Independently Verified_

## B. Netlify (Staging Frontend)
- **Staging website URL (`https://...`):** _pending_
- **Storefront loads cleanly (`200`, no console/network errors):** _pending_
- **WhatsApp floating/footer/contact button opens `https://wa.me/917507559161?text=...`:** _pending_
- **Evidence Type:** _User-Provided / Independently Verified_

## C. PostgreSQL 16 (Staging Database)
- **PostgreSQL version:** _pending (expected `16.x`)_
- **Confirmed staging DB (NOT production):** _pending_
- **`npm run db:health` JSON result (redacted/non-secret):** _pending_
- **Migration `001`–`005` status & checksum match:**
  - `001_initial_vyora_schema`: _pending_ (`349b46b7be489f02572db2b951de2ccd2b4c0b35e0220b954dcfcf7434b3d885`)
  - `002_newsletter_subscribers`: _pending_ (`033d3ad9c09fdb992cdccf401908ef6f896492baecaf0a88e640cb969602f751`)
  - `003_notification_retry_worker`: _pending_ (`fb9d353d95ae99d30e8398ddd82c825017b7893b804a9855f5862191ad7c1568`)
  - `004_password_reset_otp_lockout`: _pending_ (`7a402f25f99e408704aeef7775d3907749251f7d8437e11bf0e450b3e8e8194f`)
  - `005_whatsapp_consent_and_webhook_index`: _pending_ (`37aed92f24bf9745eba696ce3738a29f596f15124ef3278544397d92da797dee`)
- **Evidence Type:** _User-Provided / Independently Verified_

## D. Razorpay (TEST Mode Only)
- **TEST order confirmation (ID / status, no secrets):** _pending_
- **Successful sandbox payment confirmed (TEST mode):** _pending_
- **Failed sandbox payment rejected cleanly:** _pending_
- **Webhook verification result (HTTP status & signature pass/fail):** _pending_
- **Evidence Type:** _User-Provided / Independently Verified_

## E. Brevo (Free-Tier HTTPS API)
- **Test email API response (HTTP status / message ID accepted, no key):** _pending_
- **Delivery timestamp to authorized test inbox:** _pending_
- **Evidence Type:** _User-Provided / Independently Verified_

## F. Backup & Restore
- **Staging DB backup snapshot confirmed (non-secret ID/name):** _pending_
- **Backup timestamp (UTC):** _pending_
- **Restore verification status:** _pending_
- **Evidence Type:** _User-Provided / Independently Verified_
