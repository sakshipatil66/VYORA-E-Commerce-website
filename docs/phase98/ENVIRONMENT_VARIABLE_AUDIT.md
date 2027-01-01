# Environment Variable Audit (Phase 98)

Presence check only — zero secret values read or printed. Every variable below is verified as supported by `server.ts`, `src/db/connect.ts`, `src/lib/email-provider.ts`, or `render.yaml`:

| Variable | Supported In | Preview Env | Required Staging Value / Policy |
| --- | --- | --- | --- |
| `DATABASE_URL` | `src/db/connect.ts` | UNSET | Separate staging PG16 URI (Render dashboard only) |
| `VYORA_DEMO_MODE` | `server.ts`, `render.yaml` | UNSET | **Keep `"1"`** |
| `VYORA_PROXY_SECRET` | `server.ts`, `netlify/functions/api.mjs` | UNSET | Random 32+ char secret matching Netlify |
| `ALLOWED_ORIGINS` | `server.ts` | UNSET | Comma-separated exact HTTPS origins (no `*`) |
| `RAZORPAY_MODE` | `server.ts`, `render.yaml` | UNSET | **Keep `"test"`** |
| `RAZORPAY_KEY_ID` | `server.ts` | UNSET | `rzp_test_...` |
| `RAZORPAY_KEY_SECRET` | `server.ts` | UNSET | Matching Razorpay test secret |
| `RAZORPAY_WEBHOOK_SECRET` | `server.ts` | UNSET | Webhook HMAC signing secret |
| `EMAIL_PROVIDER` | `src/lib/email-provider.ts` | UNSET | `brevo` |
| `BREVO_API_KEY` | `src/lib/email-provider.ts` | UNSET | Brevo v3 API key (free tier) |
| `BREVO_FROM` | `src/lib/email-provider.ts` | UNSET | Verified Brevo sender email |
