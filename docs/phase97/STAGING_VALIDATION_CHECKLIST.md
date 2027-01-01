# Staging Validation Checklist (15-Step Sequence)

Execute in exact order after dashboard configuration:

1. [ ] Verify PostgreSQL 16 staging hostname & database name (confirm **NOT** production).
2. [ ] Run `npm run db:health` against staging DB (read-only).
3. [ ] Run `npm run db:init` (dry-run) and review planned migrations (`001`–`005`).
4. [ ] Run `npm run db:init -- --confirm` **only** against verified staging (no `--seed-catalog` unless authorized).
5. [ ] Deploy Render staging backend (keeping `VYORA_DEMO_MODE="1"` and `RAZORPAY_MODE="test"`).
6. [ ] Verify `GET https://<render-staging-host>/api/health` returns `200`, `demoMode: true`, `provider: "postgres"`, `tableCount: 33`.
7. [ ] Deploy Netlify staging frontend (`VITE_WHATSAPP_BUSINESS_NUMBER=917507559161`).
8. [ ] Verify Netlify homepage loads and `GET https://<netlify-staging-host>/api/health` proxies cleanly (`200`).
9. [ ] Test WhatsApp Click-to-Chat on desktop & mobile → `https://wa.me/917507559161?text=...`.
10. [ ] Test Razorpay **TEST** mode: 1 success, 1 failure, invalid webhook rejection (`400`/`401`), and 1 refund webhook (`200`).
11. [ ] Test Brevo free-tier email delivery to an authorized test inbox.
12. [ ] Test full customer checkout journey & verify order persists after Render restart.
13. [ ] Test admin login & key sections across the 32-item sidebar (Overview, Orders, Customers, Settings).
14. [ ] Create a staging PostgreSQL 16 backup snapshot & record snapshot ID + UTC timestamp.
15. [ ] Test restoring the snapshot into an isolated recovery DB (never over staging or production).
