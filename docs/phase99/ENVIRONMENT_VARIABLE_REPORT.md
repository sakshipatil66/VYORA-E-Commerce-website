# Environment Variable Report (Phase 99)

Presence check only — zero secret values read or logged. `13/13` checked keys are **UNSET** in this container:

| Variable | Policy | Preview Status |
| --- | --- | --- |
| `DATABASE_URL` | Separate staging PG16 URI | UNSET |
| `VYORA_DEMO_MODE` | **Keep `"1"`** | UNSET |
| `VYORA_PROXY_SECRET` | Random 32+ char shared secret (match Netlify) | UNSET |
| `ALLOWED_ORIGINS` | Exact HTTPS origins, comma-separated (no `*`) | UNSET |
| `RAZORPAY_MODE` | **Keep `"test"`** | UNSET |
| `RAZORPAY_KEY_ID` | `rzp_test_...` | UNSET |
| `RAZORPAY_KEY_SECRET` | Test secret | UNSET |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook signing secret | UNSET |
| `EMAIL_PROVIDER` | `brevo` | UNSET |
| `BREVO_API_KEY` | Brevo v3 API key (free tier) | UNSET |
| `BREVO_FROM` | Verified sender identity | UNSET |
