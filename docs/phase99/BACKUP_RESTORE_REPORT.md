# Backup & Restore Report (Phase 99)

**Status:** `NOT VERIFIED` (requires live PostgreSQL 16 staging database).

1. Create a staging snapshot/branch before running `npm run db:init -- --confirm`.
2. Record snapshot identifier and UTC timestamp in `STAGING_EVIDENCE.md`.
3. Restore only into an isolated recovery DB — never overwrite staging or production.
