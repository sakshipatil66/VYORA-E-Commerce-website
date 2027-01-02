# PHASE 41 — Staging Database Recovery Rehearsal & Final Production Approval

**Generated:** `2027-01-02`
**Environment Audited:** Local Workspace (`sakshipatil66/VYORA-E-Commerce-website`) — **No Neon/PostgreSQL Staging Access**
**Phase 40 Manifest SHA-256:** `b227974339f725dd3e37ba54b2ecc258f3ac1059a599a887778934c80b56c3cf`
**Final Status:** **`STAGING FAILED — RECOVERY BLOCKED`**

> **Strict Safety & Honesty Attestation:**
> - **Zero production SQL was executed.** Zero production rows, environment variables, or integrations were modified.
> - **Zero GitHub pushes or Render deployments** were performed.
> - **Zero secrets or customer personal information** were read, printed, or stored.
> - **No missing dependency or database check was treated as zero.** Because this sandbox has no Neon API credentials, no staging `DATABASE_URL`, and no PostgreSQL client/server (`psql`, `postgres`, `initdb`, `docker`), **no live or staging Neon SQL rehearsal could be executed here.**

---

## 1. Executive Gate Summary

| # | Rehearsal Step | Status | Evidence / Blocker |
| --- | --- | --- | --- |
| 1 | Fresh Neon backup branch & verified restore procedure | **BLOCKED (NOT VERIFIED)** | `NEON_API_KEY`: unset, `NEON_PROJECT_ID`: unset, `DATABASE_URL`: unset. Cannot inspect, create, or restore-test a Neon branch from this sandbox. |
| 2 | Run `phase40-precheck-readonly.sql` (Q1–Q7) on staging | **BLOCKED (NOT RUN)** | No staging PostgreSQL 16 connection and no `psql` binary installed. All Q1–Q7 outputs are **`UNVERIFIED` (not zero)**. |
| 3 | Review schema, migration history, dependencies, SKU uniqueness, FKs | **PARTIAL PASS (LOCAL ONLY)** | Static schema/FK/SQL audit against `src/db/schema-postgres.ts` and `reconciliation-data.json` passed (`147/147` unique SKUs, zero destructive DDL). Live Neon migration checksums and live FK dependency counts remain **`UNVERIFIED`**. |
| 4 | Execute `phase40-production-recovery.sql` on isolated staging branch | **BLOCKED (NOT RUN)** | Cannot connect to Neon staging. Verified locally via `tests/phase40-recovery-readiness.test.mjs` SQLite rehearsal (4/4 PASS) only — **not a substitute for PostgreSQL 16 staging execution.** |
| 5 | Verify 35 untouched, 112 represented, 0 dup SKUs, 0 dangling FBT, archive classification, FK parity, counts | **PARTIAL PASS (MANIFEST/LOCAL ONLY)** | Manifest & local checks pass (`35` preserved, `112/112` `INITIAL_PRODUCTS`, `0` dup SKUs in snapshot, `0` dangling FBT, `147` total / `115` active / `32` archived). Live/staging DB verification remains **`UNVERIFIED`**. |
| 6 | Second run verifying `IDEMPOTENT RERUN` on staging | **BLOCKED (NOT RUN)** | SQL idempotency branch inspected & SQLite rerun passed; PostgreSQL 16 Neon staging rerun remains **`UNVERIFIED`**. |
| 7 | Rollback rehearsal on disposable staging copy | **BLOCKED (NOT RUN)** | SQL rollback safety audited statically (`AND id NOT IN (<35 live>)`, fail-closed zero-ref check). Disposable Neon branch rollback test remains **`UNVERIFIED`**. Minor hardening note found (see §4). |
| 8 | Reconcile 11 vs. 15 cross-sell references | **PASS (COMPLETE)** | **15** total `frequentlyBoughtTogetherIds` references across **8** source products point to **11** unique target IDs (`3` active refs / `3` active unique targets; `12` archived refs / `8` archived unique targets). Exact breakdown in §6. |
| 9 | Explain 147 total → 115 active & verify 112 original products | **PASS (COMPLETE)** | Exact reconciliation verified programmatically with zero unintended duplicates (see §7). Also reconciled minor Phase 37 doc typo (`vyo-hist-foot-02`/`vyo-hist-fash-03` vs. actual swapped owners `vyo-hist-foot-03`/`vyo-hist-fash-02`). |

**Why Status Is `STAGING FAILED — RECOVERY BLOCKED`:**
Per Phase 41 rules, staging approval requires actually executing Q1–Q7, recovery run #1, idempotent rerun #2, and disposable rollback against an isolated **Neon PostgreSQL 16 staging branch** after confirming a fresh restore-tested backup branch. Without credentials or connectivity to Neon in this environment, those gates **cannot be bypassed or assumed passed**.

---

## 2. Environment Capability Check (Boolean Presence Only — No Values Printed)

| Check | Result |
| --- | --- |
| `DATABASE_URL` | `false` (unset) |
| `PRODUCTION_DATABASE_URL` / `PROD_DATABASE_URL` | `false` (unset) |
| `NEON_API_KEY` / `NEON_PROJECT_ID` / `NEON_API_BASE_URL` | `false` (unset) |
| `VYORA_SYNC_TARGET_BRANCH` | `false` (unset) |
| `VYORA_EXPECTED_PG_HOST` / `VYORA_EXPECTED_PG_DB` / `VYORA_PROD_PG_HOST` | `false` (unset) |
| `PGSSLMODE` / `DATABASE_SSL_MODE` | `false` (unset) |
| `.env` file present | `false` |
| `psql` / `pg_isready` / `postgres` / `initdb` / `docker` | Not installed in sandbox |

---

## 3. Precheck Q1–Q7 Staging Results Register

*All live/staging cells are explicitly marked `UNVERIFIED — REQUIRES OWNER STAGING EXECUTION`. Missing results are **not** treated as zero.*

| Query | Check Scope | Staging Result | Required Gate to Pass |
| --- | --- | --- | --- |
| **Q1** | PostgreSQL version, DB name, `schema_migrations` history, core table row counts | **UNVERIFIED** | PostgreSQL 16 confirmed; migrations `001`–`005` present; `products_total = 35`, `products_hist_prefix = 0`, `products_exp_prefix = 0` |
| **Q2** | `products` & dependent FK constraints, `delete_rule`, and `pg_indexes` | **UNVERIFIED** | `products_sku_unique` present; `wishlists.product_id` FK `ON DELETE CASCADE` confirmed; `cart_items.product_id` FK confirmed |
| **Q3** | `pg_input_is_valid(..., 'jsonb')` malformed JSON check across 5 tables | **UNVERIFIED** | Strictly `0` invalid rows across `orders`, `products`, `payment_intents`, `home_banners`, `cms_settings` |
| **Q4** | Per-product dependency counts (`orders`, `return_items`, `wishlists`, `cart_items`, `product_reviews`, `inventory_logs`) | **UNVERIFIED** | Recorded for all live rows; **do not assume 0** |
| **Q5** | Reverse orphan checks + missing live IDs + planned-112 SKU collision check | **UNVERIFIED** | `missing_expected_live_ids = 0`; `unexpected_sku_collisions_with_planned_112 = 0`; inspect any reverse orphans |
| **Q6** | Existing duplicate case-insensitive SKUs (`LOWER(sku)`) | **UNVERIFIED** | `0` rows returned |
| **Q7** | Non-secret `notification_deliveries` aggregate by `channel`, `status` | **UNVERIFIED** | Recorded without exposing emails, phones, or tokens |

---

## 4. Schema, Migration, Constraint & SQL Safety Review (Local Static Verification)

### A. Verified Against `src/db/schema-postgres.ts`
- **Expected migrations (5):**
  1. `001_initial_vyora_schema` (32 tables + constraints + indexes)
  2. `002_newsletter_subscribers`
  3. `003_notification_retry_worker`
  4. `004_password_reset_otp_lockout`
  5. `005_whatsapp_consent_and_webhook_index`
- **Expected `public.products` columns used by recovery SQL:** `id`, `category`, `name`, `price`, `stock`, `sku`, `is_active`, `low_stock_threshold`, `updated_at`, `data_json` — **all verified present**.
- **Expected `public.products` unique index:** `products_sku_unique ON products (LOWER(sku)) WHERE sku IS NOT NULL AND sku <> ''` — **verified**.
- **Foreign keys referencing `products(id)`:**
  - `cart_items.product_id REFERENCES products(id)` (no cascade)
  - `wishlists.product_id REFERENCES products(id) ON DELETE CASCADE`
  - Unreferenced historical text columns preserved by design: `inventory_logs.product_id`, `product_reviews.product_id`, `return_items.product_id`
- **All columns referenced by `phase40-precheck-readonly.sql`:** Verified (`schema_migrations.version/applied_at`, `notification_deliveries.channel/status/updated_at`, etc.).

### B. Programmatic Static Audit of Phase 40 SQL & Manifest
- `tests/phase40-recovery-readiness.test.mjs`: **4/4 PASS** (determinism, static safety, SQLite zero-loss rehearsal + idempotency, integration & 112/112 image check).
- `phase40-production-recovery.sql` (comments stripped):
  - `INSERT INTO public.products`: **112**
  - `DELETE FROM`: **0** (`wishlists.product_id ON DELETE CASCADE` cannot fire)
  - `UPDATE public.*`: **0** (all 35 live rows untouched, verified by MD5 digest)
  - `TRUNCATE` / `DROP` / `ALTER TABLE`: **0**
  - Pre- and post-transaction guards: `SHARE ROW EXCLUSIVE` lock, `pg_input_is_valid`, 35 live IDs present, 0 expansion leakage, 0 duplicate SKUs, byte-exact MD5 digest on all 35 live rows, `frequentlyBoughtTogetherIds` existence check, before/after row-count parity across `cart_items`, `wishlists`, `orders`, `product_reviews`, `inventory_logs`, `return_items`.
- `phase40-rollback.sql`:
  - Explicitly excludes all 35 live IDs (`AND id NOT IN (<35 live IDs>)`).
  - Fail-closed gate aborts rollback if **any** reference exists across 10 relational + JSON surfaces.
- **Snapshot SKU Uniqueness Check (`docs/phase35-qa/reconciliation-data.json` + manifest):**
  - `35` live SKUs + `112` planned SKUs = **`147` total / `147` unique (case-insensitive) / `0` duplicates** (must still be re-verified against live/staging Neon DB via Q5 & Q6 in case live rows changed after Phase 35).

### C. Two Non-Blocking Hardening Observations Found During Phase 41 Review
1. **Rollback JSON null/type guard (`docs/phase40/phase40-rollback.sql:42, 49, 53, 58, 65, 72`):** Uses `COALESCE(col::jsonb->'items', '[]'::jsonb)` without `CASE WHEN jsonb_typeof(...) = 'array'`. If a valid JSON row happens to store JSON `null` or a non-array for `items`/`productIds`/`frequentlyBoughtTogetherIds`/`featuredProductIds`, `jsonb_array_elements*` will raise a type error and **safely abort** the rollback transaction (fail-closed — zero accidental deletion), though matching the `CASE WHEN jsonb_typeof(...) = 'array'` guard already used in `phase40-production-recovery.sql:2449` and `phase40-precheck-readonly.sql:76` is cleaner if rollback SQL is ever needed.
2. **Active/Archived count assertion in `RAISE NOTICE` (`docs/phase40/phase40-production-recovery.sql:2477`):** The post-check asserts `total=147`, `isActive` boolean parity with `is_active`, and zero dup SKUs, but the `RAISE NOTICE` does not print `active=115, archived=32`. Run the explicit verification query in §8 after staging execution to confirm `active=115` and `archived=32`.

---

## 5. Rollback & Idempotency Status

- **Local SQLite rehearsal (`tests/phase40-recovery-readiness.test.mjs`):** **PASS** (1st run, 2nd idempotent run, zero-loss verification).
- **Neon PostgreSQL 16 staging run #1:** **`NOT RUN — BLOCKED`**
- **Neon PostgreSQL 16 staging rerun #2 (`IDEMPOTENT RERUN`):** **`NOT RUN — BLOCKED`**
- **Disposable Neon branch rollback test (`phase40-rollback.sql`):** **`NOT RUN — BLOCKED`**
- **Preferred production rollback strategy:** Restore/reset from the verified pre-recovery Neon backup branch (Option A). Keep `phase40-rollback.sql` (Option B) strictly as secondary fail-closed fallback.

---

## 6. Reconciliation: "11 Previously Flagged" vs. "15 Phase 40" Cross-Sell (`frequentlyBoughtTogetherIds`) References

**There is NO discrepancy or missing/added reference.** Both numbers describe the **exact same reference graph** at two different levels of counting:

- **15** = total directed **reference edges** (`sourceProduct.frequentlyBoughtTogetherIds[]` entries) across **8** source products.
- **11** = distinct (**unique**) **target product IDs** pointed to by those 15 references (because 3 targets are referenced more than once).

| Unique Target ID (Rewritten) | Times Referenced | Source Products | Target Active (`is_active`) | Status |
| --- | ---: | --- | :---: | --- |
| `vyo-hist-jewel-01` | **3** | `vyo-hist-fash-01`, `vyo-hist-fash-07`, `vyo-hist-fash-02` | `false` (`0`) | Archived (self-image duplicate of live `vyo-jewel-01`) |
| `vyo-hist-beauty-02` | **2** | `vyo-hist-beauty-01`, `vyo-hist-home-01` | `false` (`0`) | Archived (swapped-image duplicate of live `vyo-beauty-03`) |
| `vyo-hist-home-03` | **2** | `vyo-hist-elec-01`, `vyo-hist-home-01` | `false` (`0`) | Archived (self-image duplicate of live `vyo-home-03`) |
| `vyo-hist-foot-01` | **1** | `vyo-hist-fash-01` | `false` (`0`) | Archived (swapped-image duplicate of live `vyo-foot-02`) |
| `vyo-hist-bags-02` | **1** | `vyo-hist-fash-07` | `false` (`0`) | Archived (self-image duplicate of live `vyo-bags-02`) |
| `vyo-hist-jewel-02` | **1** | `vyo-hist-jewel-01` | `false` (`0`) | Archived (swapped-image duplicate of live `vyo-jewel-03`) |
| `vyo-hist-fash-02` | **1** | `vyo-hist-jewel-01` | `false` (`0`) | Archived (swapped-image duplicate of live `vyo-fash-03`) |
| `vyo-hist-beauty-03` | **1** | `vyo-hist-beauty-01` | `false` (`0`) | Archived (swapped-image duplicate of live `vyo-beauty-02`) |
| `vyo-hist-foot-02` | **1** | `vyo-hist-fash-02` | **`true` (`1`)** | Active unique-image product |
| `vyo-hist-elec-02` | **1** | `vyo-hist-elec-01` | **`true` (`1`)** | Active unique-image product |
| `vyo-hist-fash-01` | **1** | `vyo-hist-foot-01` | **`true` (`1`)** | Active unique-image product *(pending Phase 32 photo)* |
| **Total** | **15 edges** | **8 unique sources** | **3 active / 12 archived edges** | **0 dangling / 0 mismatched** |

**Why the math matches exactly:**
- `3 + 2 + 2 + 1 + 1 + 1 + 1 + 1 + 1 + 1 + 1` = **15 total references**
- Number of rows (distinct targets) = **11 unique target IDs** (`3` active + `8` archived)
- Note: `GET /api/products` filters `COALESCE(is_active, 1) = 1` and `ProductDetailPage.tsx` filters `bundleItems` to active products, so the `12` references pointing to archived duplicate rows are safely hidden from the storefront UI with zero 404s or wrong-product redirects, while keeping canonical historical cross-sell integrity in PostgreSQL.

---

## 7. Explanation: Why 147 Total Rows Produce 115 Active Rows (112 Original Products Represented)

| Component | Total Rows | Active (`is_active = 1`) | Archived (`is_active = 0`) | Why |
| --- | ---: | ---: | ---: | --- |
| Preserved pre-existing live rows | **35** | **35** | **0** | Never updated or deleted (preserves all customer/order/wishlist/cart history) |
| Direct inserts (`INITIAL_PRODUCTS` non-colliding IDs) | **79** | **68** | **11** | `9` remapped-image duplicates + `2` essentials semantic overlaps archived |
| Remapped inserts (`vyo-hist-*` for colliding 33 IDs) | **33** | **12** | **21** | `14` self-image duplicates + `7` swapped-image duplicates archived |
| **Original `INITIAL_PRODUCTS` represented** | **112** | **80** | **32** | **`79` direct + `33` remapped = `112/112` represented (`0` missing)** |
| **Final `public.products` table** | **147** | **115** | **32** | **`35 + 68 + 12 = 115` active; `147 - 32 = 115` active** |
| Excluded `VERIFIED_EXPANSION_PRODUCTS` (`vyo-exp-*`) | **0** (excluded) | — | — | All `6` remain strictly unseeded |

**Breakdown of the 32 Archived Rows (Zero Unintended Storefront Duplicates):**
- **`missing79_remapped_image` (9):** `vyo-fash-05` (→ live `vyo-men-03`), `vyo-fash-09` (→ `vyo-fash-02`), `vyo-fash-12` (→ `vyo-men-02`), `vyo-elec-04` (→ `vyo-elec-02`), `vyo-elec-06` (→ `vyo-elec-03`), `vyo-foot-06` (→ `vyo-foot-03`), `vyo-bags-08` (→ `vyo-bags-03`), `vyo-stat-04` (→ `vyo-stat-02`), `vyo-gift-03` (→ `vyo-gift-02`).
- **`essentials_overlap` (2):** `vyo-essen-01` (→ live `vyo-ess-02`), `vyo-essen-04` (→ live `vyo-ess-01`).
- **`colliding33_self_image` (14):** `vyo-hist-fash-07`, `vyo-hist-jewel-01`, `vyo-hist-beauty-01`, `vyo-hist-elec-01`, `vyo-hist-home-01`, `vyo-hist-home-02`, `vyo-hist-home-03`, `vyo-hist-bags-01`, `vyo-hist-bags-02`, `vyo-hist-toys-01`, `vyo-hist-toys-02`, `vyo-hist-stat-01`, `vyo-hist-fit-01`, `vyo-hist-gift-01`.
- **`colliding33_swapped_image` (7):** `vyo-hist-fash-02` (→ live `vyo-fash-03`), `vyo-hist-jewel-02` (→ `vyo-jewel-03`), `vyo-hist-jewel-03` (→ `vyo-jewel-02`), `vyo-hist-beauty-02` (→ `vyo-beauty-03`), `vyo-hist-beauty-03` (→ `vyo-beauty-02`), `vyo-hist-foot-01` (→ `vyo-foot-02`), `vyo-hist-foot-03` (→ `vyo-foot-01`).

**Important Audit Reconciliation (Phase 37 Doc Typo vs. Phase 40 Actual Data):**
- `docs/phase37-qa/PHASE37_ZERO_LOSS_RECOVERY_DESIGN.md:209` listed `vyo-hist-foot-02` and `vyo-hist-fash-03` as swapped-image duplicates.
- Checking `docs/phase35-qa/reconciliation-data.json` (`sameImageAsInitId`) confirms **Phase 40 is correct**:
  - Live `vyo-fash-03` has `sameImageAsInitId = vyo-fash-02` → `vyo-hist-fash-02` archived; `vyo-hist-fash-03` kept **active**.
  - Live `vyo-foot-02` has `sameImageAsInitId = vyo-foot-01` → `vyo-hist-foot-01` archived; `vyo-hist-foot-02` kept **active**.
  - Live `vyo-foot-01` has `sameImageAsInitId = vyo-foot-03` → `vyo-hist-foot-03` archived.

**Why 147 rows = 115 active (not 112 active):**
Because **3** of the `35` live rows (`vyo-fash-01`, `vyo-men-01`, `vyo-fit-02`) have `sameImageAsInitId = null` (unique live imagery not duplicated by any `INITIAL_PRODUCTS` primary image). Adding the `80` unique-image `INITIAL_PRODUCTS` (`68` direct + `12` `vyo-hist-*`) to the `35` active live rows yields **`115` active storefront products** (`35 + 80 = 115`), while the other `32` `INITIAL_PRODUCTS` remain safely stored in PostgreSQL with `is_active = 0` (`115 + 32 = 147`).

---

## 8. Owner Execution Runbook to Clear Phase 41 Blockers (Isolated Neon Staging Only)

1. **Create & Verify Backup Branch (Neon Console):**
   - Create `pre-phase40-backup-YYYY-MM-DD` from production and verify restore on a disposable branch (`phase41-restore-verify`).
   - Create isolated staging branch `phase41-staging` and disposable rollback branch `phase41-rollback-test` from `pre-phase40-backup-YYYY-MM-DD`.
   - Confirm `DATABASE_URL` host in your terminal matches **staging only** (never production!).
2. **Run Read-Only Precheck on `phase41-staging`:**
   ```bash
   psql "$STAGING_DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/phase40/phase40-precheck-readonly.sql
   ```
   Confirm Q1 (`pg16`, migrations `001`–`005`, `products_total=35`), Q2 (FKs + `products_sku_unique`), Q3 (`0` invalid JSON), Q4 (record dependency counts), Q5 (`0` missing live, `0` unexpected SKU collisions), Q6 (`0` duplicate SKUs), Q7 (aggregate only).
3. **Execute Recovery Run #1 on `phase41-staging`:**
   ```bash
   psql "$STAGING_DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/phase40/phase40-production-recovery.sql
   ```
   Expect: `PHASE 40 RECOVERY VERIFIED: total=147, preserved_live=35, rerun=f, unresolved_fbt=0, dup_skus=0.`
4. **Verify Exact Active/Archived Split & Zero Dangling FBT on `phase41-staging`:**
   ```sql
   SELECT COUNT(*) AS total,
          COUNT(*) FILTER (WHERE COALESCE(is_active,1) <> 0) AS active,
          COUNT(*) FILTER (WHERE COALESCE(is_active,1) = 0) AS archived,
          COUNT(*) FILTER (WHERE id LIKE 'vyo-hist-%') AS hist_rows,
          COUNT(*) FILTER (WHERE id LIKE 'vyo-exp-%') AS exp_rows
   FROM public.products;
   -- Expected: total=147, active=115, archived=32, hist_rows=33, exp_rows=0
   ```
5. **Execute Recovery Run #2 (`IDEMPOTENT RERUN`) on `phase41-staging`:**
   ```bash
   psql "$STAGING_DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/phase40/phase40-production-recovery.sql
   ```
   Expect: `rerun=t` and unchanged counts (`total=147, active=115, archived=32`).
6. **Test Rollback on `phase41-rollback-test` (after running recovery there too):**
   ```bash
   psql "$ROLLBACK_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/phase40/phase40-production-recovery.sql
   psql "$ROLLBACK_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/phase40/phase40-rollback.sql
   ```
   Expect: `PHASE 40 SURGICAL ROLLBACK COMPLETE: 35 preserved live products intact.` (or clean fail-closed abort if any customer refs exist).
7. **Return Non-Secret Evidence & Issue Separate Written Approval:**
   Only after steps 1–6 pass with real Neon PostgreSQL 16 outputs can Phase 41 be promoted to `STAGING PASS — READY FOR SEPARATE OWNER PRODUCTION APPROVAL`. Production execution still requires **separate explicit written owner approval**.

---

## Final Status

**`STAGING FAILED — RECOVERY BLOCKED`**
*(Blocked solely by absence of Neon API / staging PostgreSQL 16 credentials and client tooling in this sandbox. Local manifest, SQL static safety, 147/115/32 math, 11-vs-15 cross-sell reconciliation, and SQLite rehearsal checks passed.)*
