# VYORA — Razorpay, Brevo & WhatsApp Report (Phase 91)

| Service | Local Status | Staging Status | Key Evidence / Next Step |
| --- | --- | --- | --- |
| **WhatsApp Click-to-Chat (`917507559161`)** | **`PASS`** | **`PARTIAL`** | Existing `wa.me` helper verified (`https://wa.me/917507559161?text=Hello%20VYORA%2C%20I%20need%20help%20with%20my%20order.`). Configured in `render.yaml` & `netlify.toml`. Phase 89 temp Vite build confirmed bundle embed. Pending deployed staging URL check. No Cloud API or auto-messaging added. |
| **Razorpay TEST Mode** | **`PASS`** | **`PARTIAL`** | `test` mode default, `rzp_test_`/`rzp_live_` guards, constant-time HMAC-SHA256 verification, and `503` fail-closed webhook verified. All 4 `RAZORPAY_*` env vars are unset; sandbox checkout/webhook test pending authorized keys. |
| **Brevo Free-Tier HTTPS Email** | **`PASS`** | **`PARTIAL`** | `POST https://api.brevo.com/v3/smtp/email` + secret redaction + `6/6` mock tests (Phase 89). All 3 Brevo env vars unset; controlled test-recipient delivery pending authorized key & verified sender. |
