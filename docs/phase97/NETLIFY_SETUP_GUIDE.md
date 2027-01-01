# Netlify Frontend Staging Setup Guide

Matches `netlify.toml` and `netlify/functions/api.mjs`.

1. **Select or create a staging site:** Netlify Dashboard → select your **staging** site (separate from production).
2. **Verify Build & Deploy settings:**
   - Build command: `npm run build`
   - Publish directory: `dist`
   - Functions directory: `netlify/functions`
3. **Configure Environment Variables (Site configuration → Environment variables):**
   - `VITE_WHATSAPP_BUSINESS_NUMBER=917507559161` (**Build-time** — already defaulted in `netlify.toml`; Vite bakes it into JS during build)
   - `VYORA_API_URL=https://<render-staging-host>` (**Functions runtime** — bare origin only, no trailing path or `/api`)
   - `VYORA_PROXY_SECRET=<exact same random secret set on Render>` (**Functions runtime**)
4. **Security rule:** Never prefix `DATABASE_URL`, `RAZORPAY_KEY_SECRET`, `BREVO_API_KEY`, or `VYORA_PROXY_SECRET` with `VITE_`.
5. **Deploy & verify:** Trigger a fresh staging deploy (required after changing `VITE_*` vars). Confirm:
   - Homepage loads cleanly over HTTPS with zero console/network errors.
   - `GET https://<netlify-staging-host>/api/health` proxies through `netlify/functions/api.mjs` to Render staging and returns `200`.
   - Floating/footer/contact WhatsApp button opens `https://wa.me/917507559161?text=...`.
