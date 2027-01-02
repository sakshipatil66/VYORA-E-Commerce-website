# PHASE 40 — VYORA All-in-One Production Product Recovery & Deployment Readiness

**Generated:** `2027-01-02`
**Evidence Baseline:** Phases 33–38 reports + `docs/phase35-qa/reconciliation-data.json` + `src/db/schema-postgres.ts`
**Production API:** `https://vyora-api-b2xc.onrender.com` *(not mutated)*
**Manifest SHA-256:** `b227974339f725dd3e37ba54b2ecc258f3ac1059a599a887778934c80b56c3cf`
**Archive Profile:** `zero-duplicate` *(recommended)*

> **Safety & Non-Mutation Attestation:** Zero production SQL was executed. Zero production rows were inserted, updated, deleted, archived, or truncated. Zero GitHub pushes, Render deployments, live payment activations, emails, or WhatsApp messages were performed. Zero passwords, API keys, tokens, or secret values are included anywhere in Phase 40 deliverables.

---

## 1. Executive Summary (Exact 5-Point Final Status)

1. **What was actually fixed (locally, ready for owner execution):**
   - Built a **deterministic, repeatable, transaction-wrapped, zero-loss PostgreSQL 16 recovery SQL generator** (`scripts/generate-phase40-recovery-sql.ts`) reusing existing verified repository helpers (`buildAdditiveSyncPlan`, `prepareSyncProductRecords`, `verifyIdAndCaseInsensitiveSkuUniqueness`, `auditProductReferences`, `buildRollbackPlanReport`) and exact `src/db/schema-postgres.ts` columns.
   - Generated and verified the complete owner-executable SQL pack under `docs/phase40/`:
     - `docs/phase40/phase40-precheck-readonly.sql` (strictly read-only Q1–Q7 preflight)
     - `docs/phase40/phase40-production-recovery.sql` (zero-loss additive recovery for all **112 `INITIAL_PRODUCTS`** while preserving all **35 live rows** untouched and excluding all **6 `VERIFIED_EXPANSION_PRODUCTS`**)
     - `docs/phase40/phase40-rollback.sql` (fail-closed surgical rollback gated by zero-reference checks across all 10 relational + JSON surfaces)
     - `docs/phase40/phase40-recovery-manifest.json` (complete 35/79/33/32/6 deterministic manifest)
   - Added and passed `tests/phase40-recovery-readiness.test.mjs` proving byte-for-byte determinism, static SQL/schema/cascade/secret safety, full isolated SQLite zero-loss rehearsal (including idempotent rerun), preserved integration config, and 112/112 image URL integrity.
   - Resolved all **9 remapped-image duplicates**, **2 essentials overlaps**, **14 self-image duplicates**, and **7 swapped/remapped-image duplicates** (`32` newly inserted overlaps archived with `is_active = 0`) and rewrote all **15 `frequentlyBoughtTogetherIds` references** (`11` unique targets, `8` source products) with **0 dangling** and **0 mismatched** targets.
2. **What remains blocked (external owner-only gates — no credentials in this sandbox):**
   - Fresh, completed, restore-tested **Neon / PostgreSQL 16 backup branch or snapshot** (unverified — no `NEON_API_KEY` / `DATABASE_URL` access here).
   - Live production outputs from `docs/phase40/phase40-precheck-readonly.sql` (**Q1–Q7**): actual per-product dependency counts across `orders`, `return_items`, `wishlists`, `cart_items`, `product_reviews`, `inventory_logs`, migration history, and `notification_deliveries` aggregate status.
   - Render dashboard verification (deployed commit SHA, `SET`/`UNSET` presence only for `DATABASE_URL`, `RAZORPAY_*`, `BREVO_API_KEY`, `BREVO_FROM`, `NOTIFICATION_WORKER_ENABLED`, `VYORA_DEMO_MODE`).
   - Brevo sender/domain verification (`BREVO_FROM`) before enabling live order emails.
   - Deferred Phase 32 content items (`vyo-fash-01` authentic adult Wine Burgundy sherwani photo; `180+`/`140+`/`48,000+` marketing stats alignment).
3. **Is production SQL ready for owner approval?**
   - **YES — ready for staging dry-run and owner review/approval.** **DO NOT run on production** until the backup snapshot and `phase40-precheck-readonly.sql` outputs pass.
4. **Is manual deployment ready?**
   - **YES — local build, TypeScript checks, and all 56 local automated tests pass.** Ready for manual GitHub push + Render deployment **only after** explicit owner approval. Do **not** switch `RAZORPAY_MODE` to `live` or `VYORA_DEMO_MODE` to `0` during catalogue recovery.
5. **Exact next action required from the owner:**
   1. Create and verify a fresh Neon/PostgreSQL backup branch (e.g., `pre-phase40-backup-YYYY-MM-DD`) and test restore on an isolated branch.
   2. Run `docs/phase40/phase40-precheck-readonly.sql` against a read-only role or the backup branch and verify `Q3 = 0` invalid JSON, `Q5` expected counts, and `Q6 = 0` duplicate SKUs.
   3. Execute `docs/phase40/phase40-production-recovery.sql` on the **isolated staging/recovery branch first** and confirm post-run notice reports `total=147, preserved_live=35, unresolved_fbt=0, dup_skus=0`.
   4. Rerun it once on staging to confirm `IDEMPOTENT RERUN: All 147 rows already present`.
   5. After reviewing staging storefront/admin/cart/wishlist/orders smoke checks, grant explicit written approval to run the exact same SQL on production and push/deploy manually.

---

## 2. Exact Catalogue Reconciliation & Zero-Loss Math

| Layer | Count | Active (`is_active = 1`) | Archived (`is_active = 0`) | Notes |
| --- | ---: | ---: | ---: | --- |
| Pre-existing live production rows (`reconciliation-data.json`) | **35** | **35** | 0 | **100% preserved untouched** (`UPDATE = 0`, `DELETE = 0`; MD5 digest verified inside transaction) |
| Direct inserts (`INITIAL_PRODUCTS` non-colliding IDs) | **79** | **68** | **11** | 2 essentials overlaps + 9 remapped-image duplicates archived |
| Remapped inserts (`vyo-hist-*` for colliding 33 IDs) | **33** | **12** | **21** | 14 self-image + 7 swapped/remapped-image duplicates archived |
| **Total `INITIAL_PRODUCTS` represented** | **112** | **80** | **32** | Every single original product preserved byte-for-byte (except target `id`, derived `sku`, `isActive`, `lowStockThreshold`, `updatedAt`, and rewritten `frequentlyBoughtTogetherIds`) |
| **Final PostgreSQL `products` table (Phase 40)** | **147** | **115** | **32** | `35` live + `68` direct + `12` `vyo-hist-*` = **115 unique-image active storefront products** |
| `VERIFIED_EXPANSION_PRODUCTS` (`vyo-exp-*`) | **6** | — | — | **Strictly excluded / unseeded** (preserved separately in `src/data/verifiedExpansionProducts.ts`) |

### Resolution of the 9 Remapped-Image Duplicates & 2 Essentials Overlaps (`missing79` — all 11 archived `is_active = 0`)
- **9 Remapped-Image Duplicates (primary image already displayed by a preserved live product):**
  - `vyo-fash-09` → overlaps live `vyo-fash-02`
  - `vyo-fash-12` → overlaps live `vyo-men-02`
  - `vyo-fash-05` → overlaps live `vyo-men-03`
  - `vyo-elec-04` → overlaps live `vyo-elec-02`
  - `vyo-elec-06` → overlaps live `vyo-elec-03` *(already in Stage 3)*
  - `vyo-foot-06` → overlaps live `vyo-foot-03`
  - `vyo-bags-08` → overlaps live `vyo-bags-03`
  - `vyo-stat-04` → overlaps live `vyo-stat-02`
  - `vyo-gift-03` → overlaps live `vyo-gift-02`
- **2 Essentials Overlaps:**
  - `vyo-essen-01` → overlaps live `vyo-ess-02` *(Mongra Saffron — already in Stage 3)*
  - `vyo-essen-04` → overlaps live `vyo-ess-01` *(A2 Gir Cow Ghee — already in Stage 3)*

### Resolution of the 21 Colliding-33 Image Overlaps (`vyo-hist-*` — all 21 archived `is_active = 0`)
- **14 Self-Image Duplicates:** `vyo-hist-fash-07`, `vyo-hist-bags-01`, `vyo-hist-fit-01`, `vyo-hist-home-01`, `vyo-hist-home-02` *(Stage 3)* + `vyo-hist-home-03`, `vyo-hist-bags-02`, `vyo-hist-toys-01`, `vyo-hist-toys-02`, `vyo-hist-stat-01`, `vyo-hist-beauty-01`, `vyo-hist-elec-01`, `vyo-hist-jewel-01`, `vyo-hist-gift-01`.
- **7 Swapped/Remapped-Image Duplicates:** `vyo-hist-jewel-02`, `vyo-hist-jewel-03`, `vyo-hist-beauty-02`, `vyo-hist-beauty-03`, `vyo-hist-foot-01`, `vyo-hist-foot-03`, `vyo-hist-fash-02`.

### 12 Newly Active Unique-Image `vyo-hist-*` Products
`vyo-hist-fash-01` *(pending Phase 32 Wine Burgundy adult photo)*, `vyo-hist-fash-03`, `vyo-hist-men-01`, `vyo-hist-men-02`, `vyo-hist-men-03`, `vyo-hist-elec-02`, `vyo-hist-elec-03`, `vyo-hist-foot-02`, `vyo-hist-bags-03`, `vyo-hist-stat-02`, `vyo-hist-fit-02`, `vyo-hist-gift-02`.

### `frequentlyBoughtTogetherIds` Cross-Sell Integrity (All 15 References / 11 Unique Targets / 8 Source Products)
- All **15** references on newly inserted products are deterministically rewritten to their intended `vyo-hist-*` canonical target (`rewrittenCount: 15`, `danglingMissingTargetCount: 0`, `resolvesToDifferentProductCount: 0`).
- Because `GET /api/products` filters `WHERE COALESCE(is_active, 1) = 1` (`server.ts:6091`) and `ProductDetailPage.tsx:359–361` filters `bundleItems` against active `products`, any target archived to avoid duplicate storefront imagery is automatically hidden in the customer UI without 404s or wrong-product links, while preserving exact semantic cross-sell integrity in PostgreSQL.

### Why `ON CONFLICT (id) DO NOTHING` Alone Was Rejected
1. Does not catch `products_sku_unique` (`LOWER(sku)`) collisions under different IDs.
2. Silently skips all 33 colliding IDs instead of preserving their `INITIAL_PRODUCTS` definitions under `vyo-hist-*`.
3. Creates immediate duplicate storefront clutter (9 remapped-image + 2 essentials overlaps + 21 duplicate colliding images) if inserted active.
4. Leaves all 11 unique `frequentlyBoughtTogetherIds` targets misdirected to mismatched live products.

Phase 40 resolves all four gaps by combining: (a) transactional `SHARE ROW EXCLUSIVE` locking, (b) pre-insert `pg_input_is_valid` JSON checks, (c) pre-insert `products_sku_unique` case-insensitive collision checks across all rows, (d) `vyo-hist-*` remapping + FBT rewriting + `zero-duplicate` archiving (`is_active = 0`), (e) byte-exact `md5` preservation check on all 35 live rows, (f) zero-expansion-leakage check, (g) before/after row-count parity on `cart_items`, `wishlists`, `orders`, `product_reviews`, `inventory_logs`, and `return_items`, and (h) idempotent rerun detection.

---

## 3. Schema Safety & Cascade Protection (`src/db/schema-postgres.ts`)

- **Only verified columns used:**
  - `public.products`: `id`, `category`, `name`, `price`, `stock`, `sku`, `is_active`, `low_stock_threshold`, `updated_at`, `data_json`
  - `public.categories`: `id`, `label`, `description`, `image`
- **`wishlists.product_id ON DELETE CASCADE`:** `phase40-production-recovery.sql` contains **zero `DELETE` statements** and **zero `UPDATE` statements**, making cascade deletion mathematically impossible during recovery.
- **Unique index `products_sku_unique`:** Enforced pre-insert and post-insert inside the same transaction.
- **No `TRUNCATE`, no `DROP`, no `ALTER`, no destructive DDL.**
- **Existing Stage 3 workflow preserved intact:** `scripts/sync-historical-catalog-stage3.ts` and `tests/stage3-historical-sync.test.mjs` were not modified and continue to pass.

---

## 4. Rollback Instructions

### Option A — Primary Rollback (Always Preferred)
Restore or reset from the verified pre-recovery Neon branch or PostgreSQL snapshot (`pre-phase40-backup-YYYY-MM-DD`). Zero risk to customer, order, cart, or wishlist data.

### Option B — Secondary Surgical Rollback (`docs/phase40/phase40-rollback.sql`)
Use **only** if a snapshot restore is unavailable and zero customer/order activity touched the newly inserted 112 IDs:
- Acquires `LOCK TABLE public.products IN SHARE ROW EXCLUSIVE MODE`.
- Fails closed if any row in `orders`, `payment_intents`, `products`, `home_banners`, or `cms_settings` has invalid JSON (`pg_input_is_valid`).
- Counts references to the 112 manifest IDs across **all 10 surfaces**: `cart_items`, `wishlists`, `product_reviews`, `inventory_logs`, `return_items`, `orders.data_json`, `payment_intents.data_json`, other `products.data_json -> 'frequentlyBoughtTogetherIds'`, `home_banners.data_json`, and `cms_settings.content_json`.
- Aborts (`RAISE EXCEPTION`) if **any** count is `> 0` (preventing `wishlists.product_id ON DELETE CASCADE` or orphaned historical refs).
- Executes `DELETE FROM public.products WHERE id IN (<112 manifest IDs>) AND id NOT IN (<35 preserved live IDs>)` and asserts `COUNT(*) = 35` before `COMMIT`.

---

## 5. Preserved Integrations Verification

| Integration | Status (Local Repo) | Verification |
| --- | --- | --- |
| WhatsApp Click-to-Chat (`917507559161`) | **Preserved** | `render.yaml:60–61` unchanged; `tests/whatsapp-integration.test.mjs` PASS |
| Brevo HTTPS API Email | **Preserved** | `src/lib/email-provider.ts` unchanged; `tests/brevo-provider.test.mjs` (6/6 PASS). Live `BREVO_API_KEY` / `BREVO_FROM` on Render remain `UNVERIFIED`. |
| Razorpay TEST-Mode Protection | **Preserved (NOT switched to LIVE)** | `render.yaml:51–52` keeps `RAZORPAY_MODE: test`, `VYORA_DEMO_MODE: "1"`, `VYORA_AUTO_SEED_DEMO: "0"`; `tests/security-hardening.integration.test.mjs` PASS |
| Admin Login, RBAC & Order Management | **Preserved** | `tests/dashboard-visibility-rbac.integration.test.mjs` & `tests/returns-refunds.integration.test.mjs` PASS |
| Render & Neon Config | **Preserved** | `render.yaml` untouched; zero external writes or pushes |

---

## 6. Verification Results (Local Sandbox vs. Production)

### Local Build, TypeScript & Automated Tests (`PASS`)
- `tsc --noEmit` (`lint_applet`): **PASS**
- `vite build` (`compile_applet`): **PASS**
- **56/56 local automated tests PASS:**
  - `tests/phase40-recovery-readiness.test.mjs`: **4/4 PASS** (artifact determinism, static SQL/schema/cascade/secret audit, full SQLite zero-loss rehearsal + idempotent rerun, integration & 112/112 image check)
  - `tests/brevo-provider.test.mjs`: **6/6 PASS**
  - `tests/stage3-preflight-diagnostic.integration.test.mjs`: **4/4 PASS**
  - `tests/historical-catalog-sync.test.mjs` + `tests/stage3-historical-sync.test.mjs` + `tests/whatsapp-integration.test.mjs` + `tests/model3d-persistence.test.mjs`: **22/22 PASS**
  - `tests/security-hardening.integration.test.mjs` + `tests/returns-refunds.integration.test.mjs` + `tests/dashboard-visibility-rbac.integration.test.mjs` + `tests/phase1-regression.integration.test.mjs` + `tests/notification-worker-safety.integration.test.mjs`: **20/20 PASS**
- **Local Preview API Regression (`http://127.0.0.1:3000`):** `/api/health`, `/api/products`, `/api/categories` → `200`; `/api/admin/overview`, `/api/admin/products`, `/api/admin/email-status`, `/api/orders`, `/api/cart`, `/api/wishlist` → `401`.
- **Catalogue Image Structural Check (Local `INITIAL_PRODUCTS`):** `112` products, `0` duplicate `primaryImage`, `0` missing galleries, `411` HTTPS URLs (`0` non-HTTPS / broken relative paths), `0` bad prices, `0` overlap with the `6` `VERIFIED_EXPANSION_PRODUCTS`. *(Live third-party CDN HTTP reachability was not re-probed externally in this sandbox.)*

### Production Status (`NOT MODIFIED / STILL BLOCKED ON OWNER GATES`)
- Production PostgreSQL database (`https://vyora-api-b2xc.onrender.com`): **NOT updated** (remains at Phase 38 verified state: `35` active rows, `demoMode: true`, `external_postgres`, `34` tables).
- Live backup snapshot, live FK dependency counts, Render deployed commit SHA, and Brevo live sender verification remain **UNVERIFIED** until owner supplies non-secret outputs.

---

## 7. Changed-File List (Phase 40 Only)

| File | Purpose |
| --- | --- |
| `scripts/generate-phase40-recovery-sql.ts` | Deterministic Phase 40 SQL & manifest generator reusing Stage 3 helpers and real PostgreSQL schema |
| `tests/phase40-recovery-readiness.test.mjs` | Determinism, static SQL safety, SQLite zero-loss rehearsal, idempotency, integration, and image checks |
| `docs/phase40/phase40-precheck-readonly.sql` | Owner-executable read-only Q1–Q7 PostgreSQL 16 evidence & constraint check pack |
| `docs/phase40/phase40-production-recovery.sql` | Owner-executable transactional, precondition-guarded, idempotent additive recovery SQL |
| `docs/phase40/phase40-rollback.sql` | Fail-closed surgical rollback SQL gated on zero refs across all 10 relational + JSON surfaces |
| `docs/phase40/phase40-recovery-manifest.json` | Full machine-readable manifest (`b2279743...c3cf`) documenting 35 preserved + 112 inserted + 32 archived + 6 excluded |
| `docs/phase40/PHASE40_ALL_IN_ONE_PRODUCT_RECOVERY_REPORT.md` | This consolidated recovery & deployment readiness report |

*(Prior session note: `bun.lock` was removed and `.env.example` received missing placeholder keys `APP_URL`, `GEMINI_API_KEY`, `NODE_ENV`, `PORT` during initial GitHub import normalization. Zero storefront UI, payment, email, auth, or `render.yaml` files were changed in Phase 40.)*

---

## 8. Manual Deployment Instructions (After Owner Approval Only)

1. **Database Recovery First (Separate from Code Push):**
   - Create and verify a Neon backup branch/snapshot (`pre-phase40-backup-YYYY-MM-DD`).
   - Run `docs/phase40/phase40-precheck-readonly.sql` on the backup branch / read-only role and record Q1–Q7 outputs (no secrets).
   - Run `docs/phase40/phase40-production-recovery.sql` on an **isolated staging/recovery branch first**. Confirm notice: `total=147, preserved_live=35, rerun=f, unresolved_fbt=0, dup_skus=0`.
   - Re-run it once on staging to confirm idempotency notice: `IDEMPOTENT RERUN`.
   - Verify staging storefront (`115` active products, `0` duplicate images, PDP cross-sells, cart, wishlist, orders, admin dashboard).
   - Only after explicit owner sign-off, execute `docs/phase40/phase40-production-recovery.sql` on production inside a low-traffic window and verify `/api/health`, `/api/products` (`115` active), and admin product count (`147` total: `115` active + `32` archived).
   - To regenerate against a fresh live JSON export (if prod rows changed since Phase 35):
     `node --import tsx scripts/generate-phase40-recovery-sql.ts --baseline-json=<path> --archive-profile=zero-duplicate`
2. **Code Deployment (Manual Push & Render Deploy — Only After Approval):**
   - Review `git diff` locally, commit only intended changes (including any earlier approved Phase 31/32 UI fixes if not yet pushed).
   - Keep `RAZORPAY_MODE=test`, `VYORA_DEMO_MODE=1`, `VYORA_AUTO_SEED_DEMO=0`, and `VITE_WHATSAPP_BUSINESS_NUMBER=917507559161` unchanged during catalogue recovery.
   - Push manually to GitHub `main` and trigger a manual Render deploy.
   - Verify `/api/health` (`HTTP 200`, `postgres`, `connected`), `/api/products` (`115` active), `/api/categories` (`12`), private routes (`401`), and WhatsApp Click-to-Chat (`917507559161`).
   - Handle `VYORA_DEMO_MODE=0` / `RAZORPAY_MODE=live`, live Brevo verification, and optional `VERIFIED_EXPANSION_PRODUCTS` (`6` items) in separate, explicitly approved steps.
