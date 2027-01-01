# VYORA — External Integration Verification Report (Phase 90)

| Integration | Architecture | Local Status | External / Live Status | Blocking Reason / Action |
| --- | --- | --- | --- | --- |
| **WhatsApp Click-to-Chat** | Client-side `wa.me` link only (no Cloud API / auto-messaging) | **`PASS`** | **`PARTIAL`** | `render.yaml` & `netlify.toml` already specify `917507559161`; temp Vite build verified embed into JS bundle (`https://wa.me/917507559161?text=...`). Verify after Netlify deploy. |
| **Razorpay TEST Mode** | Server-side order create, HMAC-SHA256 `timingSafeEqual` verify, `503` fail-closed webhook | **`PASS`** | **`PARTIAL`** | `RAZORPAY_MODE`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` unset here. Sandbox transactions require authorized `rzp_test_...` keys. |
| **Brevo HTTPS Email** | Free-tier `POST https://api.brevo.com/v3/smtp/email` + redaction | **`PASS`** (`6/6` mock) | **`PARTIAL`** | `EMAIL_PROVIDER`, `BREVO_API_KEY`, `BREVO_FROM` unset here. Real test delivery requires authorized key & verified sender. |
| **PostgreSQL 16** | `pg` pool + 5 checksummed migrations + `AsyncLocalStorage` tx pinning | **`PASS`** (offline `6/6`) | **`BLOCKED`** | `DATABASE_URL` unset; no PG16 binaries or staging host reachable from this container. |
| **Netlify Proxy & Render API** | `netlify.toml` → `netlify/functions/api.mjs` → `render.yaml` (`node --import tsx server.ts`) | **`PASS`** | Pending deploy | Confirm matching `ALLOWED_ORIGINS` and `VYORA_PROXY_SECRET` on both platforms. Keep `VYORA_DEMO_MODE="1"` until approved cutover. |

## Security Header Check (Live Preview `/api/health`)
- Status: `200 OK` (`{"status":"ok","testMode":false,"demoMode":true,"database":{"provider":"sqlite","status":"connected","tableCount":33,...}}`)
- `x-content-type-options: nosniff`
- `referrer-policy: strict-origin-when-cross-origin`
- `content-security-policy`: present
- `X-Frame-Options: SAMEORIGIN` and `Strict-Transport-Security: max-age=31536000; includeSubDomains` activate in production/HTTPS (`server.ts:425-428`).

## Test Notes
- Fresh Phase 90 runs: `tsc --noEmit` (`PASS`), `vite build` (`PASS`), `npm audit` & `--omit=dev` (`0` vulnerabilities), `postgres-readonly-validator` (`6/6 PASS` with `--import tsx`), `test:pg16` (`6/14 PASS`, `1` preflight blocked, `7 SKIP`), 5-viewport Playwright QA (`0` overflow, `0` broken images, `[]` network failures).
- Local mock/preview success is **never** counted as external-service verification.
