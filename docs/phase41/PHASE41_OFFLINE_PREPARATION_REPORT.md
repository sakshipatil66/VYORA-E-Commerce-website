# PHASE 41 — Offline Recovery Preparation & Hardening Report

**Generated:** `2027-01-02`
**Scope:** Strictly offline local file edits, SQL hardening, documentation corrections, and local automated tests.
**Phase 40 Manifest SHA-256 (Unchanged):** `b227974339f725dd3e37ba54b2ecc258f3ac1059a599a887778934c80b56c3cf`
**Overall Staging Status:** **`STAGING FAILED — RECOVERY BLOCKED`** *(pending owner Neon PostgreSQL 16 staging execution)*

> **Strict Safety Attestation:** Zero production or staging database connections were opened. Zero SQL statements were executed against PostgreSQL. Zero database writes, product changes, environment-variable edits, emails, payments, Git commits/pushes, or Render deployments occurred. No staging results were fabricated and no missing outputs are treated as zero.

---

## 1. Two SQL Hardening Issues Fixed (Offline, Source-First)

Both fixes were applied directly in `scripts/generate-phase40-recovery-sql.ts`, the Phase 40 SQL artifacts were deterministically regenerated (`--archive-profile=zero-duplicate`, manifest SHA-256 unchanged), and static assertions were added to `tests/phase40-recovery-readiness.test.mjs`:

1. **Explicit Active/Archived Count Assertion & Notice (`phase40-production-recovery.sql`):**
   - **Before:** Post-check verified `total=147`, `isActive`/`is_active` per-row parity, zero duplicate SKUs, and zero unresolved FBT refs, but did not explicitly assert or print `active=115` and `archived=32` in the `RAISE NOTICE`.
   - **After:** Declared `v_active_products` and `v_archived_products`, asserted `active = 115` (`COALESCE(is_active, 1) <> 0`) and `archived = 32` (`COALESCE(is_active, 1) = 0`) with fail-closed `RAISE EXCEPTION` on mismatch, and updated notice to:
     `PHASE 40 RECOVERY VERIFIED: total=%, active=%, archived=%, preserved_live=%, rerun=%, unresolved_fbt=0, dup_skus=0.`
2. **JSON Array Type Guards in Executable Rollback Block (`phase40-rollback.sql`):**
   - **Before:** All 6 `jsonb_array_elements` / `jsonb_array_elements_text` traversals in the rollback transaction used `COALESCE(<expr>, '[]'::jsonb)`, which handles SQL `NULL` but would throw a runtime type error if a valid JSON document stored JSON `null` or a non-array.
   - **After:** Wrapped all 6 traversals inside `BEGIN; ... COMMIT;` (`orders.items`, `payment_intents.items`, `payment_intents.productIds`, `products.frequentlyBoughtTogetherIds`, `home_banners.productIds`, `cms_settings.featuredProductIds`) with `CASE WHEN jsonb_typeof(...) = 'array' THEN ... ELSE '[]'::jsonb END`, matching `phase40-precheck-readonly.sql` and `phase40-production-recovery.sql`.
   - *Note:* The commented-out `/* ... */` reference query block at the bottom of `phase40-rollback.sql` originates verbatim from `scripts/sync-historical-catalog-stage3.ts`'s `buildRollbackPlanReport` helper and is intentionally untouched to preserve Stage 3 parity.

---

## 2. Phase 37 Documentation Typo Corrected

- **File:** `docs/phase37-qa/PHASE37_ZERO_LOSS_RECOVERY_DESIGN.md` (line 209)
- **Before:** Listed `vyo-hist-foot-02` and `vyo-hist-fash-03` inside the 7 swapped/remapped-image duplicates bullet.
- **After:** Corrected to `vyo-hist-foot-03` and `vyo-hist-fash-02` with an explicit Phase 41 correction note matching `docs/phase35-qa/reconciliation-data.json` (`sameImageAsInitId`):
  - Live `vyo-fash-03` matches historical `vyo-fash-02` → `vyo-hist-fash-02` archived; `vyo-hist-fash-03` stays **active**.
  - Live `vyo-foot-02` matches historical `vyo-foot-01` → `vyo-hist-foot-01` archived; `vyo-hist-foot-02` stays **active**.
  - Live `vyo-foot-01` matches historical `vyo-foot-03` → `vyo-hist-foot-03` archived.

---

## 3. Exact Q1–Q7 Staging Precheck Execution Instructions & Expected Output Interpretation

### Pre-Execution Safety Check
1. Create a fresh Neon backup branch (`pre-phase40-backup-YYYY-MM-DD`) from production and verify restore on a separate disposable branch.
2. Create an isolated staging branch (`phase41-staging`) and a disposable rollback branch (`phase41-rollback-test`) from that backup.
3. Verify `STAGING_DATABASE_URL` points to the **isolated staging branch host only** — never production.

### Execution Command (Read-Only Precheck Only)
```bash
psql "$STAGING_DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/phase40/phase40-precheck-readonly.sql
```

### Expected Output Interpretation (Pass vs. Stop Criteria)

| Query | What It Checks | Expected PASS Result | STOP / Escalate If |
| --- | --- | --- | --- |
| **Q1** | PostgreSQL version, DB name, `schema_migrations`, core table row counts | PostgreSQL 16; migrations `001`–`005` applied; `products_total = 35`, `products_active = 35`, `products_inactive = 0`, `products_hist_prefix = 0`, `products_exp_prefix = 0`, `products_empty_sku = 0`; record `users_total`, `orders_total`, `cart_items_total`, `wishlists_total`, `product_reviews_total`, `inventory_logs_total`, `return_items_total` | Non-PG16; missing migrations `001`–`005`; `products_total ≠ 35` (baseline drifted — regenerate manifest first!); `products_hist_prefix > 0` or `products_exp_prefix > 0` |
| **Q2** | `products` & dependent FK constraints, `delete_rule`, `pg_indexes` | `products_sku_unique` on `LOWER(sku)` present; `wishlists.product_id` FK (`ON DELETE CASCADE`) and `cart_items.product_id` FK confirmed; matches `src/db/schema-postgres.ts` | Missing `products_sku_unique` index or unexpected FK/trigger on `products` |
| **Q3** | `pg_input_is_valid(..., 'jsonb')` across 5 tables | Strictly **`0`** invalid rows for `orders`, `products`, `payment_intents`, `home_banners`, `cms_settings` | Any count **`> 0`** (must inspect and remediate malformed JSON before recovery or rollback) |
| **Q4** | Per-product dependency counts for all live rows | Every live row listed with exact counts across `orders_count`, `order_line_refs`, `return_item_refs`, `wishlist_refs`, `cart_refs`, `review_refs`, `inventory_log_refs`. Save non-secret table for post-recovery comparison. | Any query error or missing live rows; **never assume missing counts are 0** |
| **Q5** | Reverse orphan checks + missing live IDs + planned-112 SKU collision check | `missing_expected_live_ids = 0`; `unexpected_sku_collisions_with_planned_112 = 0`; inspect `orphan_inventory_logs`, `orphan_product_reviews`, `orphan_return_items` | `missing_expected_live_ids > 0` or `unexpected_sku_collisions_with_planned_112 > 0` (stop and regenerate against fresh live export) |
| **Q6** | Existing duplicate case-insensitive SKUs | **`0` rows returned** | Any row returned (must resolve live SKU conflict first) |
| **Q7** | Non-secret `notification_deliveries` aggregate by `channel`, `status` | Aggregate counts + `MAX(updated_at)` only (no emails, phones, tokens) | Unexpected high `failed` / `unconfirmed` backlog to review separately (does not block product recovery) |

### Subsequent Staging Commands (Only After Q1–Q7 Pass)
```bash
# Run #1 on phase41-staging
psql "$STAGING_DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/phase40/phase40-production-recovery.sql
# Expect: PHASE 40 RECOVERY VERIFIED: total=147, active=115, archived=32, preserved_live=35, rerun=f, unresolved_fbt=0, dup_skus=0.

# Run #2 (idempotency) on phase41-staging
psql "$STAGING_DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/phase40/phase40-production-recovery.sql
# Expect: PHASE 40 RECOVERY VERIFIED: total=147, active=115, archived=32, preserved_live=35, rerun=t, unresolved_fbt=0, dup_skus=0.

# Disposable rollback test on phase41-rollback-test
psql "$ROLLBACK_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/phase40/phase40-production-recovery.sql
psql "$ROLLBACK_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/phase40/phase40-rollback.sql
# Expect: PHASE 40 SURGICAL ROLLBACK COMPLETE: 35 preserved live products intact.
# (Or clean fail-closed abort if any customer/order/wishlist/cart/JSON references exist.)
```

---

## 4. Verified Offline Evidence vs. Pending Staging-Dependent Checks

| Area | Verified Offline Evidence | Pending Staging-Dependent Check (NOT Verified) |
| --- | --- | --- |
| **Manifest & Counts** | `b2279743...c3cf` unchanged: `35` preserved + `79` direct + `33` `vyo-hist-*` = **`147` total** (`115` active + `32` archived), **`112/112`** `INITIAL_PRODUCTS`, **`6`** `VERIFIED_EXPANSION_PRODUCTS` excluded | Actual row counts in live/staging Neon DB (`Q1`, post-recovery query) |
| **SKU Uniqueness** | Snapshot audit: `35` live + `112` planned = **`147/147` unique** case-insensitive SKUs, `0` duplicates | Live Neon `Q5` & `Q6` collision checks and `products_sku_unique` index presence |
| **SQL Safety & Hardening** | `0` `DELETE`/`UPDATE`/`TRUNCATE`/`DROP`/`ALTER` in recovery SQL; `active=115`/`archived=32` post-check enforced; all 6 rollback `jsonb_array_elements*` traversals guarded with `jsonb_typeof(...) = 'array'`; `AND id NOT IN (<35 live>)` enforced | Execution on real PostgreSQL 16 engine (Neon staging) |
| **Cross-Sell (`frequentlyBoughtTogetherIds`)** | `15` edges across `8` sources → `11` unique targets (`3` active refs / `3` active targets, `12` archived refs / `8` archived targets), `0` dangling, `0` mismatched | Storefront PDP bundle rendering smoke check on staging |
| **Archive Classification** | `9` `missing79_remapped_image` + `2` `essentials_overlap` + `14` `colliding33_self_image` + `7` `colliding33_swapped_image` = `32` archived; Phase 37 typo fixed | Staging admin & storefront duplicate-image visual verification |
| **Customer/Order FK Safety** | `tests/phase40-recovery-readiness.test.mjs` SQLite rehearsal preserves `cart_items`, `wishlists` (`ON DELETE CASCADE`), `orders`, `product_reviews`, `inventory_logs`, `return_items` | Real Neon `Q4` per-product dependency counts + pre/post parity on PG16 |
| **Backup, Idempotency & Rollback** | Deterministic regeneration verified; SQLite 2nd run = 0 inserts; Stage 3 rollback logic tested on SQLite | Fresh Neon backup branch + restore test + PG16 rerun #2 + disposable rollback branch execution |

---

## 5. Preserved Safeguards Verification

- All **35** pre-existing live rows remain strictly untouched (`0` `UPDATE`, `0` `DELETE`, byte-exact MD5 digest guard).
- All **112** `INITIAL_PRODUCTS` are represented (`79` direct + `33` `vyo-hist-*`), with **0** `VERIFIED_EXPANSION_PRODUCTS` (`6` excluded).
- `products_sku_unique` pre-check and post-check retained unchanged.
- `zero-duplicate` archive profile (`32` rows with `is_active = 0`) and `115` active storefront rows retained unchanged.
- Cross-sell reconciliation (`15` references / `11` unique targets / `8` source products / `0` dangling / `0` mismatched) retained unchanged.
- `scripts/sync-historical-catalog-stage3.ts`, `render.yaml`, `server.ts`, and storefront UI files were **not** modified.

---

## 6. Exact Changed Files & Local Test Results

### Changed Files (Local Only)
| File | Change |
| --- | --- |
| `scripts/generate-phase40-recovery-sql.ts` | Applied both SQL hardening fixes (`v_active_products`/`v_archived_products` assertion + notice; 6 `jsonb_typeof` array guards in executable rollback block) |
| `docs/phase40/phase40-production-recovery.sql` | Deterministically regenerated with explicit `active`/`archived` post-check & `RAISE NOTICE` |
| `docs/phase40/phase40-rollback.sql` | Deterministically regenerated with 6 `jsonb_typeof(...) = 'array'` guards inside `BEGIN; ... COMMIT;` |
| `docs/phase37-qa/PHASE37_ZERO_LOSS_RECOVERY_DESIGN.md` | Corrected line 209 typo (`vyo-hist-foot-02`/`vyo-hist-fash-03` → `vyo-hist-foot-03`/`vyo-hist-fash-02`) |
| `tests/phase40-recovery-readiness.test.mjs` | Added static assertions for both Phase 41 SQL hardening fixes |
| `docs/phase41/PHASE41_OFFLINE_PREPARATION_REPORT.md` | This offline preparation & hardening report |

*(Unchanged: `docs/phase40/phase40-recovery-manifest.json` (`b2279743...c3cf`) and `docs/phase40/phase40-precheck-readonly.sql`.)*

### Local Test & Typecheck Results
- `node --import tsx scripts/generate-phase40-recovery-sql.ts --archive-profile=zero-duplicate`: **PASS** (`manifestSha256` unchanged: `b2279743...c3cf`)
- `node --test tests/phase40-recovery-readiness.test.mjs tests/historical-catalog-sync.test.mjs tests/stage3-historical-sync.test.mjs`: **14/14 PASS** (`0` failures, `0` skipped)
  - `tests/phase40-recovery-readiness.test.mjs`: **4/4 PASS**
  - `tests/historical-catalog-sync.test.mjs`: **3/3 PASS**
  - `tests/stage3-historical-sync.test.mjs`: **7/7 PASS**
- `npm run lint` (`tsc --noEmit`): **PASS** (`0` errors)

---

## 7. Remaining Staging Prerequisites Before Production Approval

1. Fresh Neon backup branch (`pre-phase40-backup-YYYY-MM-DD`) created and restore-verified on an isolated branch.
2. Live read-only `Q1–Q7` outputs captured from `phase41-staging` via `docs/phase40/phase40-precheck-readonly.sql`.
3. Recovery SQL run #1 executed on `phase41-staging` confirming `total=147, active=115, archived=32, preserved_live=35, rerun=f, unresolved_fbt=0, dup_skus=0`.
4. Recovery SQL run #2 executed on `phase41-staging` confirming `rerun=t` with unchanged counts.
5. Disposable rollback test executed on `phase41-rollback-test` confirming clean `35`-row restore (or clean fail-closed abort if references exist).
6. Separate explicit written owner approval before any production execution, Git push, or Render deployment.
