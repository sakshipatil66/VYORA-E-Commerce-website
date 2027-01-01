# VYORA — Staging & Cutover Rollback Plan (Phase 91)

1. **Before any staging migration or deploy:** Take a PostgreSQL 16 snapshot/branch and record the exact GitHub commit SHA deployed to Netlify and Render (`.git` is absent inside this container).
2. **Database rollback:** All 5 migrations (`001`–`005`) are strictly additive/idempotent and run inside a checksum-verified transaction. To roll back schema changes completely, restore the pre-migration snapshot/branch and repoint `DATABASE_URL`.
3. **Render rollback:** Roll back to the previous healthy deploy SHA in Render Dashboard → *Deploys*. Keep `VYORA_DEMO_MODE="1"` and `RAZORPAY_MODE="test"` until explicit production cutover approval.
4. **Netlify rollback:** Republish the previous verified build in Netlify Dashboard → *Deploys*.
5. **Payment/webhook containment:** Unsetting `RAZORPAY_WEBHOOK_SECRET` forces `/api/webhooks/razorpay` to fail closed (`503`) without corrupting order state.
6. **Post-deploy smoke checks:** `/api/health` (`200`, `provider: "postgres"`, `tableCount: 33`), unauthenticated `/api/admin/overview` (`401`), homepage 5-viewport visual check, `wa.me/917507559161` link check, Razorpay TEST payment, Brevo test email, and admin login.
