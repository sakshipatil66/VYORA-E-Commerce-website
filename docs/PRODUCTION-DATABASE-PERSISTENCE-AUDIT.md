# Production database persistence audit

## Verified locally

- The API uses Node's built-in `node:sqlite` `DatabaseSync` directly in `server.ts`.
- The current implementation contains 29 application tables, approximately 300 prepared-query call sites, 22 explicit `BEGIN IMMEDIATE` transaction blocks, and SQLite-specific schema/query behavior (`PRAGMA`, `INSERT OR IGNORE`, `rowid`, SQLite date functions, and `ON CONFLICT`). A PostgreSQL implementation is therefore a repository/transaction refactor, not a connection-string change.
- The local `data/vyora.sqlite` file passed a read-only `PRAGMA integrity_check`. It is not evidence of the live database and was not modified.
- Production startup now refuses to silently fall back to `./data/vyora.sqlite` when `NODE_ENV=production` and `DATABASE_PATH` is absent. The health endpoint performs a database query and reports provider, connection status, table count, and whether the path was explicitly configured. It never returns the path or database contents.
- `databasePathConfigured` and `durability` in health are configuration signals only. The application cannot verify that the configured path is actually mounted on durable storage.

## Live environment status

The live API health endpoint and GitHub API could not be reached from the audit environment. The health endpoint previously observed from a browser returned only `{"status":"ok"}`. No authenticated Render service configuration, disk mount, plan, database console, backup, or live customer data was accessed. As a result, the live provider, actual database target, authoritative source of records, backup status, and production schema remain unverified. `data/vyora.sqlite` must not be treated as the production database.

## Storage recommendation

Managed PostgreSQL is the preferred production target for relational commerce data, concurrency, operational backups, and future scaling. Render recommends managed Postgres for relational data; its persistent disks are limited to one service instance and only preserve data written beneath the mounted path. A SQLite-on-disk deployment is a reasonable short-term continuity option only if the Render service plan supports a disk, the exact mount is verified, `DATABASE_PATH` points beneath it, the service remains single-instance, and a separate backup/restore process is tested.

This codebase is not ready for a PostgreSQL production cutover. It has no PostgreSQL driver or repository abstraction, and the existing synchronous SQLite calls and SQL dialect are pervasive. A cutover without a comprehensive adapter/refactor and representative migration testing could corrupt order, inventory, return, refund, notification, or media relationships.

## Required next steps before any production change

1. In Render, read-only identify the API service, runtime, deploy commit, instance plan, disk mount, and current `DATABASE_PATH` setting. Do not reveal or copy secret values. Confirm which live database is authoritative and whether data has been split across deploys.
2. Freeze a change window and choose the target with the owner. For SQLite continuity, verify a paid single-instance service and mount path. For PostgreSQL, provision a separate managed database and implement/test the backend repository conversion first.
3. Establish a recoverable backup before any migration. For SQLite, use SQLite's Online Backup API or `VACUUM INTO` against the authoritative live database while the API is running; do not raw-copy a live database file. Encrypt and store a copy outside the service and verify it by opening the backup read-only, checking integrity, and restoring it to a separate QA database. Record access-controlled backup location and timestamp without including customer data in the report.
4. Build a migration tool that runs in dry-run mode by default. Compare every table's row count, primary IDs, foreign-key relationships, monetary totals, order/payment statuses, stock quantities, return/refund states, timestamps, and media byte counts. Emit only aggregate reconciliation results. Stop on any mismatch.
5. Test writes, rollback, concurrent requests, restart/redeploy persistence, health behavior, and backup restore against QA. Do not point test code at the production target.
6. Present the exact service, source/target, backup and recovery evidence, migration command, expected downtime, reconciliation criteria, rollback steps, and environment-variable names. Obtain explicit approval before changing Render settings, migrating production data, or deploying a production persistence change.

## Safe backup notes

The SQLite Online Backup API creates a consistent snapshot while the source is live. Render disk snapshots are useful infrastructure recovery points but are not a substitute for a database-aware backup and verified restore. Render disk snapshots retain seven days and restoring one overwrites later disk state. No backup or restore was attempted during this audit.

## Deployment readiness

The new production guard is a source change only; it has not been deployed. Any production deployment must first verify that the service already has `DATABASE_PATH` set to a file under its confirmed persistent mount. The health field `durability: "configured_unverified"` does not prove the mount exists. The local database, local `.env`, production environment variables, accounts, schemas, and records were not changed by this audit.
