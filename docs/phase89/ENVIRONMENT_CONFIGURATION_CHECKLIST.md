# VYORA — Environment Configuration Checklist (Render & Netlify)

No secret values are printed or committed in this checklist. Confirm each variable in the exact platform indicated before production cutover.

---

## 1. Frontend (Netlify — **Build-Time** Variables)

> Vite bakes `VITE_*` variables into the static JS bundle **during `npm run build`**. Changing them requires a fresh rebuild/redeploy.

| Variable | Platform | Timing | Required Value / Format | Current Repo / Preview Status |
| --- | --- | --- | --- | --- |
| `VITE_WHATSAPP_BUSINESS_NUMBER` | Netlify (and Render if serving frontend) | **Build-time** | `917507559161` (or `+917507559161`) | Already set to `"917507559161"` in `netlify.toml` and `render.yaml`; **UNSET** in AI Studio preview container. |
| `VYORA_API_URL` | Netlify Functions | Runtime | `https://vyora-api-b2xc.onrender.com` (origin only, no trailing path) | Defaulted in `netlify/functions/api.mjs`; override if backend host changes. |
| `VYORA_PROXY_SECRET` | Netlify Functions | Runtime | Cryptographically random shared secret matching Render | **UNSET** in preview; must match Render. |

---

## 2. Backend (Render — **Runtime** Variables)

> Never prefix server secrets with `VITE_`. Never expose them to the frontend bundle.

| Variable | Timing | Recommended Setting | Current `render.yaml` | Current Preview Env |
| --- | --- | --- | --- | --- |
| `NODE_ENV` | Runtime | `production` | `production` | `SET` |
| `NODE_VERSION` | Build/Runtime | `22` | `"22"` | `v22.24.0` |
| `DATABASE_URL` | Runtime | PostgreSQL 16 URI (`postgresql://...`) | `sync: false` | **UNSET** (`BLOCKED`) |
| `DATABASE_SSL_MODE` | Runtime | `require` (strict TLS verification) | `require` | **UNSET** |
| `DATABASE_POOL_MAX` | Runtime | Optional (`5` default, clamped `1–20`) | Commented optional | **UNSET** |
| `ALLOWED_ORIGINS` | Runtime | Comma-separated exact HTTPS origins (no `*`) | `sync: false` | **UNSET** |
| `APP_URL` | Runtime | Public backend origin | `https://vyora-api-b2xc.onrender.com` | `SET` |
| `VYORA_PROXY_SECRET` | Runtime | Shared secret matching Netlify Functions | `sync: false` | **UNSET** |
| `SESSION_COOKIE_SAMESITE` | Runtime | `lax` | `lax` | **UNSET** |
| `VYORA_DEMO_MODE` | Runtime | `"1"` for demo/staging; **`"0"`** for real production cutover | **`"1"`** (review!) | **UNSET** |
| `VYORA_AUTO_SEED_DEMO` | Runtime | `"0"` | `"0"` | **UNSET** |
| `ADMIN_EMAIL` | Runtime | Owner admin email | `sync: false` | **UNSET** |
| `ADMIN_INITIAL_PASSWORD` | Runtime | Strong password (first-run bootstrap only) | `sync: false` | **UNSET** |
| `ADMIN_SETUP_TOKEN` | Runtime | Random bootstrap token (first-run only) | `sync: false` | **UNSET** |
| `RAZORPAY_MODE` | Runtime | **`test`** (never switch to `live` before full sandbox verification) | `test` | **UNSET** |
| `RAZORPAY_KEY_ID` | Runtime | `rzp_test_...` | `sync: false` | **UNSET** (`PARTIAL`) |
| `RAZORPAY_KEY_SECRET` | Runtime | Matching Razorpay test secret | `sync: false` | **UNSET** (`PARTIAL`) |
| `RAZORPAY_WEBHOOK_SECRET` | Runtime | Matching Razorpay webhook signing secret | `sync: false` | **UNSET** (`PARTIAL`) |
| `EMAIL_PROVIDER` | Runtime | `brevo` (or `auto`) | Dashboard-managed | **UNSET** (`PARTIAL`) |
| `BREVO_API_KEY` | Runtime | Brevo v3 API key (free tier supported) | Dashboard-managed | **UNSET** (`PARTIAL`) |
| `BREVO_FROM` | Runtime | Verified Brevo sender email / domain | Dashboard-managed | **UNSET** (`PARTIAL`) |
| `NOTIFICATION_WORKER_ENABLED` | Runtime | `false` initially; enable only after email verification | Default `false` | **UNSET** |

---

## 3. Disposable PostgreSQL 16 QA Run Only (`npm run test:pg16`)

Run **only** against an isolated loopback database named `vyora_qa_*`:

```bash
NODE_ENV=test \
VYORA_TEST_POSTGRES=1 \
VYORA_DISPOSABLE_PG_CONFIRM=DISPOSABLE_QA_ONLY \
RAZORPAY_MODE=test \
DATABASE_URL="postgresql://<qa_user>:<qa_pass>@127.0.0.1:54329/vyora_qa_db?sslmode=disable" \
npm run test:pg16
```

---

## 4. Pre-Cutover Checklist

- [ ] `DATABASE_URL` connected on PostgreSQL 16 and `npm run db:health` passes read-only.
- [ ] Migrations `001`–`005` verified in `public.schema_migrations` (including `004_password_reset_otp_lockout` and `005_whatsapp_consent_and_webhook_index`).
- [ ] `VITE_WHATSAPP_BUSINESS_NUMBER=917507559161` present during Netlify build; live button opens `https://wa.me/917507559161`.
- [ ] Razorpay TEST credentials set; one sandbox order, verification, failure, and webhook pass.
- [ ] Brevo credentials set; one controlled order confirmation and status update email delivered to an authorized test inbox.
- [ ] `ALLOWED_ORIGINS` and `VYORA_PROXY_SECRET` match between Netlify and Render.
- [ ] `VYORA_DEMO_MODE` explicitly reviewed (`"0"` for real customer traffic).
