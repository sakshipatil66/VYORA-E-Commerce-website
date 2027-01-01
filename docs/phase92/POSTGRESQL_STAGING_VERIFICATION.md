# VYORA — PostgreSQL 16 Staging Verification (Phase 92)

**Status:** **`BLOCKED`** — `DATABASE_URL` is unset and no PostgreSQL binaries or staging host are accessible from this container. Neither `npm run db:health` nor `npm run db:init -- --confirm` could run against PostgreSQL.

## Direct Audit of `scripts/db-init.ts`
- **Default dry-run safety:** `const dryRun = explicitDryRun || !confirm;` — omitting `--confirm` guarantees `mutationsPerformed: false`.
- **PostgreSQL dry-run:** Runs `verifyPostgresMigrationsAndSchema(db)` read-only and reports `connectivityOk`, `migrationsTablePresent`, `appliedMigrations`, `plannedMigrations`, `mismatchedMigrations`, `unknownAppliedMigrations`, `missingTables`, and `missingIndexes`.
- **PostgreSQL execute (`--confirm`):** Runs `ensurePostgresSchema(db, { verifyAllObjects: true })` in a checksum-verified transaction, then re-checks all objects with `verifyPostgresSchema(db)`.
- **Catalog seeding guard:** Does **not** insert seed catalog products unless `--seed-catalog` is explicitly passed.

## Exact Commands for Authorized Staging Execution
```bash
# 1. Confirm host/DB name is STAGING (never production) and snapshot exists
# 2. Read-only connectivity & migration check
npm run db:health
# 3. Read-only init plan (no writes)
npm run db:init
# 4. Execute additive migrations 001–005 on EMPTY/STAGING DB only
npm run db:init -- --confirm
# 5. Re-verify health & all 5 checksums
npm run db:health
```

## Offline Checksums (from `src/db/schema-postgres.ts`, verified Phase 90–91)
- `001_initial_vyora_schema` (105 stmts): `349b46b7be489f02572db2b951de2ccd2b4c0b35e0220b954dcfcf7434b3d885`
- `002_newsletter_subscribers` (3 stmts): `033d3ad9c09fdb992cdccf401908ef6f896492baecaf0a88e640cb969602f751`
- `003_notification_retry_worker` (6 stmts): `fb9d353d95ae99d30e8398ddd82c825017b7893b804a9855f5862191ad7c1568`
- `004_password_reset_otp_lockout` (2 stmts): `7a402f25f99e408704aeef7775d3907749251f7d8437e11bf0e450b3e8e8194f`
- `005_whatsapp_consent_and_webhook_index` (4 stmts): `37aed92f24bf9745eba696ce3738a29f596f15124ef3278544397d92da797dee`
