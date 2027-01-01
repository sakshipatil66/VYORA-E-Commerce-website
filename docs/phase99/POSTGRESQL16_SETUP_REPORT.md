# PostgreSQL 16 Setup Report (Phase 99)

**Status:** `BLOCKED` (`DATABASE_URL` unset; no PG16 host or binaries in this container).

1. Create a **separate** PostgreSQL 16 staging database (Neon branch `vyora-staging` or Render PostgreSQL 16 `vyora-staging-db`) — never point staging at production.
2. Copy the `postgresql://...` URI securely into Render staging `DATABASE_URL` with `DATABASE_SSL_MODE=require`.
3. Enable automated backups or take a manual snapshot before initializing schema.
4. Keep `DATABASE_URL` strictly server-side (never commit to Git, reports, or chat).
