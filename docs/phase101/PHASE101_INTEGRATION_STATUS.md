# VYORA — Phase 101 Integration Status

**Date:** 2027-01-01  
**Live Backend:** `https://vyora-api-b2xc.onrender.com`

---

## 1. WhatsApp Integration (Click-to-Chat Only)

- **Expected business number:** `+91 7507559161` (`917507559161`)
- **Overall status:** `PARTIAL`

| Check | Evidence | Status |
| --- | --- | --- |
| Configured in `render.yaml` & `netlify.toml` | `917507559161` present at `render.yaml:61` and `netlify.toml:7` | `PASS` |
| Present in live production JS bundle | `/assets/index-DcsdhzG3.js` contains `917507559161` (`1` match) and `wa.me` (`1` match) | `PASS` |
| URL & prefilled message helper | `src/lib/whatsapp.ts` builds `https://wa.me/<digits>?text=<encoded>` with default `'Hello VYORA, I need help with my order.'` | `PASS` |
| Float button, Footer & Contact wiring | Wired in `WhatsAppFloatButton.tsx`, `Footer.tsx:750`, `ContactPage.tsx:253` | `PASS` |
| Header WhatsApp button | `Header.tsx` does **not** include a WhatsApp link | `NOT VERIFIED` |
| Product-specific enquiry message | PDP does not pass a product-specific message into `getWhatsAppConfig()` | `NOT VERIFIED` |
| Visible on unauthenticated live gate | `WhatsAppFloatButton` is hidden on `activePage === 'login'` (`src/App.tsx:2433`); `0` `wa.me` links on login gate | `PARTIAL` |
| No unintended Cloud API code | **Dormant Cloud API code exists** in `src/lib/whatsapp-cloud.ts` and `server.ts:2424-2605, 3280` (gated on unset `WHATSAPP_ACCESS_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID`) | `PARTIAL` |

---

## 2. Brevo Email Integration (HTTPS API v3)

- **Overall status:** `NOT VERIFIED` (live config/delivery unverified; code verified)

| Check | Evidence | Status |
| --- | --- | --- |
| HTTPS API v3 implementation | `src/lib/email-provider.ts` posts to `https://api.brevo.com/v3/smtp/email` with `api-key` header | `PASS` |
| Secret redaction & sender parsing | `scrubBrevoSecret` redacts `xkeysib-`/`xsmtpsib-` & key values; `parseEmailFrom` rejects CRLF/malformed headers | `PASS` |
| Retry & idempotency handling | UUID `idempotencyKey` header in payload; classifies `408/425/429/503` as transient, `400 duplicate_parameter` as permanent (skips retry), `5xx` as unconfirmed | `PASS` |
| Live `EMAIL_PROVIDER=brevo` / `BREVO_FROM` env | Render dashboard env vars inaccessible from container; `0` `xkeysib-` leaks in live frontend bundle | `BLOCKED` |
| Live order confirmation / status email delivery | Not sent (strict rule: no unauthorized emails) | `NOT VERIFIED` |

---

## 3. Razorpay TEST Mode

- **Overall status:** `PARTIAL` / Live webhook `FAIL`

| Check | Evidence | Status |
| --- | --- | --- |
| Live mode guard in code | `server.ts:122-124` defaults to `"test"`; `server.ts:318` throws if `VYORA_DEMO_MODE=1` and `RAZORPAY_MODE=live` | `PASS` |
| No live key exposed in frontend bundle | `/assets/index-DcsdhzG3.js` contains `0` `rzp_live_` matches | `PASS` |
| Payment signature verification | `server.ts:7957-7987` verifies signature with `timingSafeEqual` | `PASS` |
| Webhook signature & refund events | `server.ts:576-635` checks raw-body HMAC-SHA256 via `timingSafeEqual`; processes `refund.created`, `refund.processed`, `refund.failed` idempotently | `PASS` |
| Live webhook endpoint check | Unsigned `POST https://vyora-api-b2xc.onrender.com/api/webhooks/razorpay` returned **`HTTP 503`** (`"Razorpay webhooks are unavailable."`) — `RAZORPAY_WEBHOOK_SECRET` appears unset on live Render | `FAIL` |
| Live TEST order / payment / failure / refund | Not executed (no credentials / strict rule: no financial transactions) | `NOT VERIFIED` |
| Live `RAZORPAY_MODE=test` env confirmation | Cannot read Render dashboard env vars directly; `demoMode: true` strongly indicates `RAZORPAY_MODE` is **not** `live` (code throws on conflict) | `PARTIAL` |

---

## 4. PostgreSQL & API Health

- **Live `/api/health`:** `HTTP 200` — `provider: "postgres"`, `status: "connected"`, `tableCount: 34`, `durability: "external_postgres"`, `demoMode: true` (`PASS` connectivity; `demoMode: true` flagged for owner review).
- **Local `/api/health`:** `HTTP 200` — SQLite preview, `33` tables, `demoMode: true` *(kept strictly separate from PG)*.
- **Live catalog:** `35` active products (`0` missing images, `0` bad prices, `1` out of stock, `0` `vyo-hist-` demo prefixes), `12` categories (`PASS`).
- **Live PG checksum verification (`001`–`005`):** `BLOCKED` (direct PG `DATABASE_URL` unavailable from container; run `npm run db:health` in owner shell).
