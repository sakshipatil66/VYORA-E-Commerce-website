# VYORA — Razorpay, Brevo & WhatsApp Verification (Phase 92)

| Integration | Status | Local Evidence (Preserved) | Live Staging Verification |
| --- | --- | --- | --- |
| **Razorpay TEST Mode** | **`PARTIAL`** | `test` mode default, `rzp_test_`/`rzp_live_` guards, HMAC-SHA256 `timingSafeEqual`, `503` fail-closed webhook, `0` secrets in `dist/` | **Blocked** — `RAZORPAY_*` keys unset. |
| **Brevo HTTPS Email** | **`PARTIAL`** | Free-tier `POST https://api.brevo.com/v3/smtp/email`, secret redaction, `6/6` mock tests (Phase 89), `0` secrets in `dist/` | **Blocked** — `EMAIL_PROVIDER`, `BREVO_API_KEY`, `BREVO_FROM` unset. |
| **WhatsApp Click-to-Chat** | **`PARTIAL`** | `917507559161` in `render.yaml` & `netlify.toml`; `https://wa.me/917507559161?text=...` helper & Phase 89 temp build embed verified; no Cloud API | **Pending deploy** — verify button on live staging URL. |
