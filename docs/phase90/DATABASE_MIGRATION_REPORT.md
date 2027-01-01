# VYORA — PostgreSQL 16 Database Migration Report (Phase 90)

**Status:** **`BLOCKED`** for live execution (`DATABASE_URL` unset; no PostgreSQL 16 binaries or staging DB accessible from this container).  
**Offline Integrity:** **`PASS`** (`postgres-readonly-validator.integration.test.mjs` `6/6 PASS` with `--import tsx`).

## 1. Exact Migration Catalog & SHA-256 Checksums

Computed directly from `src/db/schema-postgres.ts` (`POSTGRES_SCHEMA_MIGRATIONS`):

| Order | Version | Statements | SHA-256 Checksum | Purpose | Live Applied? |
| --- | --- | --- | --- | --- | --- |
| 1 | `001_initial_vyora_schema` | `105` | `349b46b7be489f02572db2b951de2ccd2b4c0b35e0220b954dcfcf7434b3d885` | Idempotent PostgreSQL schema for 32 core tables, FKs, and indexes | No (`BLOCKED`) |
| 2 | `002_newsletter_subscribers` | `3` | `033d3ad9c09fdb992cdccf401908ef6f896492baecaf0a88e640cb969602f751` | Adds `newsletter_subscribers` + case-insensitive unique email index | No (`BLOCKED`) |
| 3 | `003_notification_retry_worker` | `6` | `fb9d353d95ae99d30e8398ddd82c825017b7893b804a9855f5862191ad7c1568` | Adds 5 retry worker columns & polling index on `notification_deliveries` | No (`BLOCKED`) |
| 4 | `004_password_reset_otp_lockout` | `2` | `7a402f25f99e408704aeef7775d3907749251f7d8437e11bf0e450b3e8e8194f` | Adds `failed_attempts INTEGER NOT NULL DEFAULT 0` and `locked_at TEXT` on `password_reset_tokens` | No (`BLOCKED`) |
| 5 | `005_whatsapp_consent_and_webhook_index` | `4` | `37aed92f24bf9745eba696ce3738a29f596f15124ef3278544397d92da797dee` | Adds `whatsapp_opt_in`, `whatsapp_opt_in_at`, `whatsapp_opt_out_at` on `users` + partial `provider_message_id` index | No (`BLOCKED`) |

## 2. Adapter & Safety Guard Verification

- `src/db/postgres-adapter.ts`: `AsyncLocalStorage` transaction pinning, nested `SAVEPOINT`s, sanitized error messages (scrubbing URIs/passwords/tokens), connection destruction on failed `BEGIN`/`ROLLBACK`, strict TLS default (`rejectUnauthorized: true`), and quote/comment-aware parameterized SQL translation.
- `tests/postgres16-runtime.integration.test.mjs`: `6/6` safety guards passed, `1` preflight cleanly blocked (`VYORA_TEST_POSTGRES=1` missing), `7` runtime subtests skipped.

## 3. Safe Staging Execution Runbook (Once `DATABASE_URL` Is Provided)

1. Confirm backup / Neon branch snapshot exists before touching any existing DB.
2. Verify read-only connectivity & current state: `npm run db:health`
3. Run dry-run init check: `npm run db:init` (defaults to dry-run; requires `--confirm` to write).
4. Apply idempotent migrations to the **authorized staging DB only**: `npm run db:init -- --confirm` (never run `--seed-catalog` on a populated DB).
5. Re-run `npm run db:health` and confirm all 5 migration versions & checksums appear in `public.schema_migrations` (including `004_password_reset_otp_lockout` and `005_whatsapp_consent_and_webhook_index`).
6. Run `npm run test:pg16` only against an isolated **loopback** `vyora_qa_*` PostgreSQL 16 instance with `NODE_ENV=test VYORA_TEST_POSTGRES=1 VYORA_DISPOSABLE_PG_CONFIRM=DISPOSABLE_QA_ONLY RAZORPAY_MODE=test`.
