# PostgreSQL 16 Staging Setup Guide

1. **Create a separate staging database (NOT production):**
   - **Neon:** Open your Neon project → **Branches** → create a new branch (e.g., `vyora-staging`, PostgreSQL 16).
   - **Or Render PostgreSQL:** Dashboard → **New → PostgreSQL** → select **PostgreSQL 16**, name it `vyora-staging-db`.
2. **Copy `DATABASE_URL` securely:** Copy the `postgresql://...` connection URI directly from the provider dashboard and paste it into your **Render staging backend** environment variable `DATABASE_URL` (never commit it to Git or chat).
3. **SSL requirement:** Set `DATABASE_SSL_MODE=require` (`src/db/postgres-adapter.ts` defaults to strict TLS `{ rejectUnauthorized: true }`). Optional pool tuning: `DATABASE_POOL_MAX` (`1`–`20`, default `5`).
4. **Verify staging identity & connectivity (strictly read-only):**
   Confirm the hostname and database name are **staging** (never production), then run:
   ```bash
   npm run db:health
   ```
   Checks connectivity, `public.schema_migrations`, all 5 migrations, 33 core tables, indexes, and 7 orphan-row integrity checks with zero writes.
5. **Preview exact migration plan (dry-run, zero writes):**
   ```bash
   npm run db:init
   ```
   Omitting `--confirm` enforces `mutationsPerformed: false`.
6. **Apply Migrations `001`–`005` (staging ONLY, after snapshot exists):**
   ```bash
   npm run db:init -- --confirm
   ```
   Do **not** pass `--seed-catalog` unless you explicitly want default catalog rows inserted into an empty staging DB. Expected versions:
   - `001_initial_vyora_schema` (`349b46b7be489f02572db2b951de2ccd2b4c0b35e0220b954dcfcf7434b3d885`)
   - `002_newsletter_subscribers` (`033d3ad9c09fdb992cdccf401908ef6f896492baecaf0a88e640cb969602f751`)
   - `003_notification_retry_worker` (`fb9d353d95ae99d30e8398ddd82c825017b7893b804a9855f5862191ad7c1568`)
   - `004_password_reset_otp_lockout` (`7a402f25f99e408704aeef7775d3907749251f7d8437e11bf0e450b3e8e8194f`)
   - `005_whatsapp_consent_and_webhook_index` (`37aed92f24bf9745eba696ce3738a29f596f15124ef3278544397d92da797dee`)
7. **Re-verify:** Run `npm run db:health` again and confirm healthy state.
8. **Backup & restore test:** Create a staging snapshot/branch (`pg_dump` or provider snapshot), restore into a separate temporary recovery DB (never over staging or production), verify table count (`33`) and row integrity, then delete the temporary recovery DB if not needed.
