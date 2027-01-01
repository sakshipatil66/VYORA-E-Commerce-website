# Render & Netlify Final Report (Phase 96)

- **Render Staging:** **`BLOCKED`** (no dashboard access, API key, or staging URL). Static `render.yaml` verified historically: Node `22`, `npm install && npm run build`, `npm run start`, `/api/health`, `VYORA_DEMO_MODE="1"`, `RAZORPAY_MODE="test"`, `DATABASE_SSL_MODE="require"`, `VITE_WHATSAPP_BUSINESS_NUMBER="917507559161"`.
- **Netlify Staging:** **`BLOCKED`** (no dashboard access, token, or staging URL). Static `netlify.toml` & `netlify/functions/api.mjs` verified historically: publish `dist`, functions `netlify/functions`, `VITE_WHATSAPP_BUSINESS_NUMBER="917507559161"`, strict allowlist proxy with `x-vyora-proxy-secret` and security headers.
- **Production URL Note:** `https://vyora-api-b2xc.onrender.com` was **not** probed or modified without explicit authorization.
