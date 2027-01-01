# Final Blocker Register (Phase 96)

| ID | Blocker | Status | Exact Action / Non-Secret Proof |
| --- | --- | --- | --- |
| B-01 | PostgreSQL 16 staging DB | `BLOCKED` | Create staging DB/branch; run `db:health` → `db:init -- --confirm`; share redacted `db:health` JSON |
| B-02 | Render staging backend | `BLOCKED` | Set staging env vars (`VYORA_DEMO_MODE="1"`, `RAZORPAY_MODE="test"`), deploy; share staging URL + `/api/health` JSON |
| B-03 | Netlify staging frontend | `BLOCKED` | Set `VYORA_API_URL`, matching `VYORA_PROXY_SECRET`, keep `VITE_WHATSAPP_BUSINESS_NUMBER=917507559161`, deploy; share staging URL |
| B-04 | Razorpay TEST sandbox | `PARTIAL` | Add `rzp_test_...` keys & webhook secret; verify 1 success, 1 failure, & webhook |
| B-05 | Brevo live email | `PARTIAL` | Add `EMAIL_PROVIDER=brevo`, key, verified `BREVO_FROM`; send 1 test email & record timestamp |
| B-06 | WhatsApp deployed link | `PARTIAL` | Verify floating/footer/contact buttons open `https://wa.me/917507559161?text=...` on live staging |
| B-07 | Backup & restore proof | `BLOCKED` | Take staging DB snapshot & verify restore to isolated recovery DB |
| B-08 | Explicit prod approval | `BLOCKED` | Approve cutover only after B-01–B-07 pass |
