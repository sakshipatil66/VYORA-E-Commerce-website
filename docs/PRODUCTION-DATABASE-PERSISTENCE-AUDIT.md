# Production database persistence & schema architecture

## Verified locally in codebase

- **Dual-dialect async `DbClient` layer:** Database access is abstracted behind `DbClient` / `DbExecutor` (`src/db/types.ts`) with automatic dialect selection in `src/db/connect.ts`:
  - **PostgreSQL (`src/db/postgres-adapter.ts`):** Used when `DATABASE_URL` (`postgres://` or `postgresql://`) is configured, backed by `pg` with SSL negotiation (`resolvePostgresSslConfig`), parameterized SQL translation (`translateSqlAndParams`), `AsyncLocalStorage`-bound `db.transaction(...)` (nested `SAVEPOINT` support and `sanitizePgError` preserving `ApiError` status/messages), and `pg_advisory_lock` / `SKIP LOCKED` support.
  - **SQLite (`src/db/sqlite-adapter.ts`):** Used for local/isolated mode via Node's built-in `node:sqlite` (`DatabaseSync`), serializing writes through `txQueue` and `BEGIN IMMEDIATE` transactions with `AsyncLocalStorage` transaction context.
- **Schema parity & versioned migrations (`33` tables, `41` indexes, `4` PG migrations):**
  - `src/db/schema-postgres.ts` defines `VYORA_CORE_TABLES` (`33` tables), `VYORA_EXPECTED_INDEXES` (`41` indexes), `verifyPostgresSchema`, and `ensurePostgresSchema` tracked in `schema_migrations` using SHA-256 checksums (`computeMigrationChecksum`).
  - Ordered additive PostgreSQL migrations:
    1. `001_initial_vyora_schema` (base 32 tables, FKs, indexes)
    2. `002_newsletter_subscribers` (`newsletter_subscribers` table & indexes — brings total to 33 tables)
    3. `003_notification_retry_worker` (`notification_deliveries` retry lease, backoff & worker index)
    4. `004_password_reset_otp_lockout` (`password_reset_tokens.failed_attempts INTEGER NOT NULL DEFAULT 0`, `password_reset_tokens.locked_at TEXT`)
  - Migrations `001`–`003` checksums are preserved unchanged for existing PostgreSQL databases.
- **Phase 1B transaction integrity & OTP lockout hardening:**
  - `runSerializedNotificationWrite` executes PostgreSQL notification mutations inside real `database.transaction(...)` blocks without suppressing errors, and manual retry (`POST /api/admin/notification-deliveries/:deliveryId/retry`) updates `notification_deliveries` and inserts `audit_logs` atomically in one transaction before scheduling dispatch post-commit.
  - Password reset (`POST /api/auth/reset-password`) enforces durable per-token failed-attempt tracking (`failed_attempts`, `locked_at`, 5-attempt lockout) atomically in both SQLite and PostgreSQL.
- **Production fail-closed startup & health reporting:**
  - When `NODE_ENV=production` and `DATABASE_URL` is absent, startup requires an explicit non-ephemeral `DATABASE_PATH` (refusing `/tmp/vyora` fallback unconditionally regardless of `VYORA_DEMO_MODE`, and refusing conflicting `VYORA_DEMO_MODE=1` + `RAZORPAY_MODE=live`).
  - `/api/health` queries the active database and reports `provider`, connection status, table count, `databasePathConfigured` / configuration signals, and `demoMode` without exposing credentials or file paths.
- **SQLite-to-PostgreSQL migration & QA tooling:** `scripts/db-init.ts`, `scripts/db-health.ts`, `scripts/seed-demo.ts` (`--merge-missing`, `--dry-run`, `--no-staff`), `scripts/verify-demo-db.ts`, and `scripts/migrate-sqlite-to-postgres.ts` (online SQLite backup, integrity/FK checks, FK-ordered batched upserts, and row-count reconciliation).

## PostgreSQL Migration 004 prerequisite before deployment

Before routing production traffic running the OTP attempt-lockout code against an existing Neon/PostgreSQL database, Migration `004_password_reset_otp_lockout` must be applied (either automatically on API startup via `ensurePostgresSchema` or explicitly via `npm run db:init`):

```sql
ALTER TABLE password_reset_tokens ADD COLUMN IF NOT EXISTS failed_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE password_reset_tokens ADD COLUMN IF NOT EXISTS locked_at TEXT;
```

## Live environment status & runtime verification limits

- Live Render configuration, persistent disk mounts, and live Neon PostgreSQL 16+ connections were **not** accessed or modified during local implementation/audit runs (strictly prohibited by read-only/isolated safety rules).
- Consequently, all Phase 1B, OTP lockout, Migration 004, and integration test suites executed locally against **real SQLite (`node:sqlite`)** and **mocked PostgreSQL adapters/migration checks**, not against a live Neon/PostgreSQL 16 server. Live PostgreSQL 16+ execution of `ensurePostgresSchema`, `SKIP LOCKED` claims, and `UPDATE ... RETURNING` remains a pre-cutover verification step against a dedicated Neon staging/recovery branch.
- Dependencies & environment notes: `package-lock.json` is synchronized with `package.json` for `npm ci`. `@google/genai` (in `package.json`) and `GEMINI_API_KEY` (in `.env.example`) are currently unused by VYORA runtime code and retained for platform capability metadata parity (`metadata.json`).
