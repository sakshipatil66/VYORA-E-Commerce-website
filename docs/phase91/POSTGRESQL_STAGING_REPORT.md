# VYORA — PostgreSQL 16 Staging Report (Phase 91)

**Staging Status:** **`BLOCKED`** — no `DATABASE_URL`, `psql`, `postgres`, `pg_isready`, `neonctl`, or `docker` exists in this container.  
**Offline Validator:** **`PASS`** (`node --import tsx --test tests/postgres-readonly-validator.integration.test.mjs` → `6/6 PASS`).

## Migrations Ready for Authorized Staging DB
| Version | Statements | SHA-256 Checksum |
| --- | --- | --- |
| `001_initial_vyora_schema` | `105` | `349b46b7be489f02572db2b951de2ccd2b4c0b35e0220b954dcfcf7434b3d885` |
| `002_newsletter_subscribers` | `3` | `033d3ad9c09fdb992cdccf401908ef6f896492baecaf0a88e640cb969602f751` |
| `003_notification_retry_worker` | `6` | `fb9d353d95ae99d30e8398ddd82c825017b7893b804a9855f5862191ad7c1568` |
| `004_password_reset_otp_lockout` | `2` | `7a402f25f99e408704aeef7775d3907749251f7d8437e11bf0e450b3e8e8194f` |
| `005_whatsapp_consent_and_webhook_index` | `4` | `37aed92f24bf9745eba696ce3738a29f596f15124ef3278544397d92da797dee` |

## Staging Execution Steps (Once Access Is Provided)
1. Take a staging DB snapshot/branch before running any write command.
2. Check read-only connectivity: `npm run db:health`
3. Run dry-run schema check: `npm run db:init`
4. Apply idempotent migrations to the **staging DB only**: `npm run db:init -- --confirm`
5. Re-run `npm run db:health` to confirm all 5 migration versions & checksums in `public.schema_migrations`.
6. Execute `npm run test:pg16` only against an isolated loopback `vyora_qa_*` PostgreSQL 16 DB (`NODE_ENV=test VYORA_TEST_POSTGRES=1 VYORA_DISPOSABLE_PG_CONFIRM=DISPOSABLE_QA_ONLY RAZORPAY_MODE=test`).
