# Brevo Free-Tier Email Setup Guide

Matches `src/lib/email-provider.ts` (HTTPS `POST https://api.brevo.com/v3/smtp/email`; free tier supports 300 emails/day).

1. **Verify sender identity:** Brevo Dashboard → **Senders, Domains & Dedicated IPs → Senders** → add and verify your sender email (or domain DNS records).
2. **Create v3 API key:** Brevo Dashboard → **SMTP & API → API Keys → Generate a new API key**.
3. **Set on Render staging backend ONLY (never `VITE_`):**
   - `EMAIL_PROVIDER=brevo`
   - `BREVO_API_KEY=<your Brevo v3 key>`
   - `BREVO_FROM=<your verified sender email>` (optional display name: `VYORA <verified@yourdomain.com>`)
   - Keep `NOTIFICATION_WORKER_ENABLED=false` initially if you want manual-only test sends first.
4. **Verify:**
   - Confirm `/api/health` remains healthy and Render logs show zero API key leaks (`scrubBrevoSecret` redacts keys).
   - Send 1 controlled order confirmation email (using your own authorized test inbox as the customer email).
   - Confirm receipt timestamp, sender name, subject, and VYORA branding in your inbox.
