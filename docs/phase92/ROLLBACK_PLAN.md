# VYORA — Rollback Plan (Phase 92)

1. Take a verified PostgreSQL 16 snapshot/branch before running `npm run db:init -- --confirm` on staging or production.
2. Migrations `001`–`005` are strictly additive/idempotent and run in a checksum-checked transaction; full schema rollback restores the pre-migration snapshot and repoints `DATABASE_URL`.
3. Render rollback: restore previous healthy deploy SHA in Render Dashboard → *Deploys*. Keep `VYORA_DEMO_MODE="1"` and `RAZORPAY_MODE="test"` until explicit cutover approval.
4. Netlify rollback: republish previous verified build in Netlify Dashboard → *Deploys*.
5. Webhook containment: unsetting `RAZORPAY_WEBHOOK_SECRET` keeps `/api/webhooks/razorpay` failing closed (`503`).
