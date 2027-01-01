# Database Health Report (Phase 99)

**Status:** `NOT VERIFIED` — PostgreSQL 16 `DATABASE_URL` is unset in this container. Local SQLite preview is intentionally **not** reported as PostgreSQL connectivity.

Run these exact commands from an authorized shell pointing at your **staging** `DATABASE_URL` only:
```bash
npm run db:health        # read-only check (connectivity, migrations 001-005, 33 tables, orphan checks)
npm run db:init          # dry-run preview only (mutationsPerformed: false)
npm run db:init -- --confirm   # ONLY after confirming target is staging & owner approves
npm run db:health        # re-verify all 5 checksums match src/db/schema-postgres.ts
```
Do **not** pass `--seed-catalog` unless explicitly approved for an empty staging DB.
