# PostgreSQL 16 Connection Report (Phase 98)

**Status:** `BLOCKED` — `DATABASE_URL` is unset in this container; no live PostgreSQL 16 instance is reachable.

- `scripts/db-health.ts`: Read-only guard checking connectivity, `public.schema_migrations`, Migrations `001`–`005`, 33 tables, indexes, and 7 orphan-row checks.
- `scripts/db-init.ts`: Defaults to read-only dry-run (`mutationsPerformed: false`); requires `--confirm` to apply checksum-verified Migrations `001`–`005` (`--seed-catalog` opt-in only).
- SSL default (`src/db/postgres-adapter.ts`): strict TLS `{ rejectUnauthorized: true }` when `DATABASE_SSL_MODE=require`.
- Pool default: `5` (configurable via `DATABASE_POOL_MAX`, clamped `1–20`).
- Migrations `001`–`005` SHA-256 checksums documented in `docs/phase90/DATABASE_MIGRATION_REPORT.md` and `docs/phase97/POSTGRESQL16_SETUP_GUIDE.md`.

No migrations were executed against staging or production.
