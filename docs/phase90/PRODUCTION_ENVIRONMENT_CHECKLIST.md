# VYORA — Production Environment Checklist (Phase 90)

No secret values are included. Confirm scope (**build-time** vs. **runtime**) before any deployment.

## Frontend (Netlify)
| Variable | Scope | Expected Value / Format | Status |
| --- | --- | --- | --- |
| `VITE_WHATSAPP_BUSINESS_NUMBER` | **Build-time** | `917507559161` | Set in `netlify.toml` & `render.yaml`; verify live deployed button |
| `VYORA_API_URL` | Netlify Function runtime | `https://vyora-api-b2xc.onrender.com` (origin only) | Defaulted in `netlify/functions/api.mjs` |
| `VYORA_PROXY_SECRET` | Netlify Function runtime | Shared random secret matching Render | **UNSET** in preview |

## Backend (Render)
| Variable | Scope | Expected Value / Policy | Status |
| --- | --- | --- | --- |
| `NODE_ENV` | Runtime | `production` | Set in `render.yaml` |
| `NODE_VERSION` | Build/Runtime | `22` | Set in `render.yaml` |
| `DATABASE_URL` | Runtime | PostgreSQL 16 connection URI (`sync: false`) | **UNSET** (`BLOCKED`) |
| `DATABASE_SSL_MODE` | Runtime | `require` | Set in `render.yaml` |
| `DATABASE_POOL_MAX` | Runtime | Optional `1–20` (default `5`) | Optional |
| `ALLOWED_ORIGINS` | Runtime | Exact comma-separated HTTPS origins (no `*`) | `sync: false` (**UNSET** in preview) |
| `APP_URL` | Runtime | `https://vyora-api-b2xc.onrender.com` | Set in `render.yaml` |
| `VYORA_PROXY_SECRET` | Runtime | Must match Netlify Functions exactly | `sync: false` (**UNSET** in preview) |
| `SESSION_COOKIE_SAMESITE` | Runtime | `lax` | Set in `render.yaml` |
| `VYORA_DEMO_MODE` | Runtime | **Keep `"1"`** until PG16, backups, integrations, and cutover approval are complete; switch to `"0"` only at approved cutover | `"1"` preserved |
| `VYORA_AUTO_SEED_DEMO` | Runtime | `"0"` | Set in `render.yaml` |
| `ADMIN_EMAIL` / `ADMIN_INITIAL_PASSWORD` / `ADMIN_SETUP_TOKEN` | Runtime (first-run only) | Owner credentials via Render dashboard | `sync: false` (**UNSET** in preview) |
| `RAZORPAY_MODE` | Runtime | **`test`** during staging & Phase 90 | Set to `test` in `render.yaml` |
| `RAZORPAY_KEY_ID` | Runtime | `rzp_test_...` | **UNSET** (`PARTIAL`) |
| `RAZORPAY_KEY_SECRET` | Runtime | Matching test secret | **UNSET** (`PARTIAL`) |
| `RAZORPAY_WEBHOOK_SECRET` | Runtime | Matching webhook signing secret | **UNSET** (`PARTIAL`) |
| `EMAIL_PROVIDER` | Runtime | `brevo` | Dashboard-managed (**UNSET**) |
| `BREVO_API_KEY` | Runtime | Brevo v3 API key (free tier) | Dashboard-managed (**UNSET**) |
| `BREVO_FROM` | Runtime | Verified Brevo sender email/domain | Dashboard-managed (**UNSET**) |
| `NOTIFICATION_WORKER_ENABLED` | Runtime | `false` until Brevo live test passes | Default `false` |

## Explicit Approval Gate
Do **not** switch `VYORA_DEMO_MODE` to `"0"` or `RAZORPAY_MODE` to `live` until:
- PostgreSQL 16 backup & restore point verified
- Migrations `001`–`005` verified on staging
- Sandbox payment + webhook verified
- Controlled Brevo test email delivered
- Written cutover approval recorded
