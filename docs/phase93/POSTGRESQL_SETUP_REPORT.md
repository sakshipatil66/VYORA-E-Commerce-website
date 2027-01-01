# VYORA — PostgreSQL 16 Manual Setup Report (Phase 93)

**Status:** **`BLOCKED`** (no dashboard access or `DATABASE_URL` inside this container).

## Manual Setup Steps (Staging Only — Never Production)
1. **Create staging DB/branch:** In your PostgreSQL 16 provider (e.g., Neon → create a staging branch/DB, or Render → create a separate PostgreSQL 16 staging instance). Confirm it is **separate** from your production DB containing the 35 live products.
2. **Copy `DATABASE_URL` securely:** Obtain the URI from the provider dashboard and paste it directly into **Render staging env vars** (`DATABASE_SSL_MODE=require`). Never commit it to Git or chat.
3. **Verify before migrating (from your staging shell / authorized local terminal):**
   ```bash
   # Verify PostgreSQL 16 connectivity & table state (strictly read-only)
   npm run db:health
   # Inspect exact migration plan (dry-run, zero writes)
   npm run db:init
   ```
4. **Initialize schema (ONLY after confirming staging host/DB name & snapshot exists):**
   ```bash
   npm run db:init -- --confirm
   ```
   Do **not** pass `--seed-catalog` unless you explicitly want default catalog rows inserted into an empty staging DB.
5. **Re-verify:** Run `npm run db:health` and confirm all 5 migration versions (`001`–`005`, including `004_password_reset_otp_lockout` and `005_whatsapp_consent_and_webhook_index`) match the SHA-256 checksums documented in `docs/phase90/DATABASE_MIGRATION_REPORT.md`.
