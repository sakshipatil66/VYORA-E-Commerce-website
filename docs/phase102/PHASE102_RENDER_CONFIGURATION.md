# VYORA — Phase 102 Recommended Render Configuration

**Do NOT auto-deploy or modify live Render automatically.** Keep Auto-Deploy disabled. Apply these settings manually in the Render Dashboard only after explicit owner review.

---

## 1. Environment Variables (Exact Names — Zero Secret Values)

| Variable | Recommended Value | Purpose & Safety Justification |
| --- | --- | --- |
| `NODE_ENV` | `production` | Enables strict security cookies, HSTS, and fail-closed guards |
| `NODE_VERSION` | `22` | Matches `package.json` engines (`>=22.5.0`) |
| `DATABASE_URL` | *(existing live PG16 URI)* | Keeps external PostgreSQL active (prevents `server.ts:326` SQLite fallback) |
| `DATABASE_SSL_MODE` | `require` | Enforces TLS connection |
| `VYORA_AUTO_SEED_DEMO` | `"0"` | Guarantees demo seeding stays permanently disabled |
| `VYORA_DEMO_MODE` | **`"0"` *(ONLY AFTER keys below are set)*** | Disables simulated payments (`403`), removes `demoMode: true` from `/api/health`, enforces real email/OTP. Does **NOT** alter any of the 35 live products, orders, customers, prices, stock, or admin credentials |
| `RAZORPAY_MODE` | `test` | Keeps payments strictly in TEST mode until separate cutover approval |
| `RAZORPAY_KEY_ID` | `rzp_test_...` | Enables real Razorpay TEST checkout |
| `RAZORPAY_KEY_SECRET` | *(test secret)* | Server-side HMAC-SHA256 payment verification |
| `RAZORPAY_WEBHOOK_SECRET` | *(strong random secret)* | Fixes live `HTTP 503` on `POST /api/webhooks/razorpay` |
| `EMAIL_PROVIDER` | `brevo` | Uses free-tier Brevo HTTPS v3 API |
| `BREVO_API_KEY` | *(Brevo v3 key)* | Server-side only (never `VITE_`) |
| `BREVO_FROM` | *(verified sender)* | Must match verified sender in Brevo Dashboard |
| `ALLOWED_ORIGINS` | *(exact comma-separated HTTPS origins)* | No `*` wildcard |
| `VYORA_PROXY_SECRET` | *(32+ char secret matching Netlify)* | Validates proxied Netlify requests |
| `SESSION_COOKIE_SAMESITE` | `lax` | Standard CSRF-safe session cookie |
| `VITE_WHATSAPP_BUSINESS_NUMBER` | `917507559161` | Build-time Click-to-Chat number |
| `WHATSAPP_ACCESS_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` | **LEAVE UNSET** | Keeps Cloud API permanently dormant |

---

## 2. Rollback Plan for `VYORA_DEMO_MODE`

1. If switching `VYORA_DEMO_MODE="0"` unexpectedly returns `503` on checkout or forgot-password, check Render logs for missing `RAZORPAY_*` or `BREVO_*` variables.
2. Immediate rollback: set `VYORA_DEMO_MODE="1"` in Render Dashboard and trigger manual redeploy (all 35 live products and PostgreSQL records remain untouched).
3. Keep `RAZORPAY_MODE="test"` and `VYORA_AUTO_SEED_DEMO="0"` during both change and rollback.
