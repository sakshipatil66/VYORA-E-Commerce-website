# Owner Action Checklist (Phase 99)

- [ ] Create separate PostgreSQL 16 staging DB/branch and take initial snapshot
- [ ] Set all 11 supported env vars in Render staging dashboard (keep `VYORA_DEMO_MODE="1"`, `RAZORPAY_MODE="test"`)
- [ ] Run `npm run db:health` and `npm run db:init` (dry-run) against staging DB
- [ ] Approve and run `npm run db:init -- --confirm` on staging DB only
- [ ] Deploy Render staging and confirm `GET /api/health` returns `200` with `provider: "postgres"`
- [ ] Paste non-secret results into `docs/phase99/STAGING_EVIDENCE.md`
