# VYORA — Staging Environment Checklist (Phase 91)

Never commit secret values to Git, `render.yaml`, or `netlify.toml`.

## Netlify (Frontend Staging)
- `VITE_WHATSAPP_BUSINESS_NUMBER=917507559161` (**build-time**; already in `netlify.toml`)
- `VYORA_API_URL=https://<render-staging-host>` (Functions runtime; origin only)
- `VYORA_PROXY_SECRET=<shared-random-secret>` (Functions runtime; must match Render)

## Render (Backend Staging)
- `NODE_ENV=production`
- `NODE_VERSION=22`
- `VYORA_DEMO_MODE=1` (**preserve during staging**)
- `VYORA_AUTO_SEED_DEMO=0`
- `DATABASE_URL=postgresql://<staging-user>:<password>@<staging-host>/<staging-db>`
- `DATABASE_SSL_MODE=require`
- `ALLOWED_ORIGINS=https://<render-staging-host>,https://<netlify-staging-host>`
- `APP_URL=https://<render-staging-host>`
- `VYORA_PROXY_SECRET=<shared-random-secret>`
- `SESSION_COOKIE_SAMESITE=lax`
- `RAZORPAY_MODE=test`
- `RAZORPAY_KEY_ID=rzp_test_...`
- `RAZORPAY_KEY_SECRET=<test-secret>`
- `RAZORPAY_WEBHOOK_SECRET=<webhook-secret>`
- `EMAIL_PROVIDER=brevo`
- `BREVO_API_KEY=<brevo-key>`
- `BREVO_FROM=<verified-sender>`
- `NOTIFICATION_WORKER_ENABLED=false` (until Brevo test delivery passes)

## Staging Isolation Check
- [ ] Staging `DATABASE_URL` points to a separate staging DB/branch — never production.
- [ ] Staging `RAZORPAY_KEY_ID` starts with `rzp_test_`.
- [ ] `VYORA_DEMO_MODE` remains `"1"`.
- [ ] No backend secrets use the `VITE_` prefix.
