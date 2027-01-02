-- ============================================================================
-- VYORA PHASE 40 — ZERO-LOSS ADDITIVE PRODUCTION CATALOGUE RECOVERY SQL
-- ============================================================================
-- DO NOT EXECUTE ON PRODUCTION UNTIL:
--   1. Fresh Neon/PostgreSQL backup branch/snapshot is verified & restore-tested.
--   2. Owner runs docs/phase40/phase40-precheck-readonly.sql (Q1-Q7) and reviews.
--   3. Owner executes this file on an isolated staging/recovery branch FIRST.
--   4. Owner gives explicit written approval for production execution.
--
-- Archive Profile   : zero-duplicate
-- Batch Timestamp   : 2027-01-02T00:00:00.000Z
-- Manifest SHA-256  : b227974339f725dd3e37ba54b2ecc258f3ac1059a599a887778934c80b56c3cf
-- Preserved Live IDs: 35 (ZERO UPDATEs, ZERO DELETEs)
-- Planned Inserts   : 112 (79 direct + 33 vyo-hist-* remapped)
-- Active New Inserts: 80 (is_active = 1)
-- Archived Overlaps : 32 (is_active = 0; prevents duplicate storefront images)
-- Expected Final DB : 147 rows (115 active storefront rows)
-- Excluded Expansion: 6 (VERIFIED_EXPANSION_PRODUCTS strictly NOT seeded)
-- Schema Source     : src/db/schema-postgres.ts (zero invented columns)
-- Cascade Hazard    : ZERO DELETE statements -> wishlists.product_id ON DELETE CASCADE CANNOT fire
-- Idempotency       : Safe to rerun — detects already-recovered 147-row state & verifies invariants
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_total_products integer;
  v_active_products integer;
  v_archived_products integer;
  v_hist_products integer;
  v_exp_products integer;
  v_missing_live integer;
  v_missing_planned integer;
  v_bad_sku_collisions integer;
  v_dup_skus integer;
  v_invalid_orders_json integer;
  v_invalid_products_json integer;
  v_pre_existing_digest text;
  v_post_existing_digest text;
  v_pre_cart_count bigint;
  v_pre_wishlist_count bigint;
  v_pre_order_count bigint;
  v_pre_review_count bigint;
  v_pre_inventory_log_count bigint;
  v_pre_return_item_count bigint;
  v_post_cart_count bigint;
  v_post_wishlist_count bigint;
  v_post_order_count bigint;
  v_post_review_count bigint;
  v_post_inventory_log_count bigint;
  v_post_return_item_count bigint;
  v_unresolved_fbt integer;
  v_is_rerun boolean := false;
BEGIN
  -- Acquire table share-row-exclusive lock to prevent concurrent catalog writes during recovery
  LOCK TABLE public.products IN SHARE ROW EXCLUSIVE MODE;

  -- 1. Precondition: fail closed on invalid JSON in orders/products
  SELECT COUNT(*) INTO v_invalid_orders_json
  FROM public.orders
  WHERE data_json IS NULL OR NOT pg_input_is_valid(data_json, 'jsonb');
  IF v_invalid_orders_json > 0 THEN
    RAISE EXCEPTION 'ABORT: % orders rows have invalid JSON data_json', v_invalid_orders_json;
  END IF;

  SELECT COUNT(*) INTO v_invalid_products_json
  FROM public.products
  WHERE data_json IS NULL OR NOT pg_input_is_valid(data_json, 'jsonb');
  IF v_invalid_products_json > 0 THEN
    RAISE EXCEPTION 'ABORT: % products rows have invalid JSON data_json', v_invalid_products_json;
  END IF;

  -- 2. Baseline counts for existing customer/order tables (must remain exact)
  SELECT COUNT(*) INTO v_total_products FROM public.products;
  SELECT COUNT(*) INTO v_hist_products FROM public.products WHERE LOWER(id) LIKE 'vyo-hist-%';
  SELECT COUNT(*) INTO v_exp_products FROM public.products WHERE id IN ('vyo-exp-men-025', 'vyo-exp-kids-005', 'vyo-exp-women-014', 'vyo-exp-beauty-001', 'vyo-exp-home-001', 'vyo-exp-fit-001');
  SELECT COUNT(*) INTO v_pre_cart_count FROM public.cart_items;
  SELECT COUNT(*) INTO v_pre_wishlist_count FROM public.wishlists;
  SELECT COUNT(*) INTO v_pre_order_count FROM public.orders;
  SELECT COUNT(*) INTO v_pre_review_count FROM public.product_reviews;
  SELECT COUNT(*) INTO v_pre_inventory_log_count FROM public.inventory_logs;
  SELECT COUNT(*) INTO v_pre_return_item_count FROM public.return_items;

  -- 3. Precondition: no expansion products accidentally seeded by this manifest
  IF v_exp_products > 0 THEN
    RAISE EXCEPTION 'ABORT: Found % VERIFIED_EXPANSION_PRODUCTS already in products. Review before running Phase 40 recovery.', v_exp_products;
  END IF;

  -- 4. Precondition: all 35 preserved live product IDs must exist
  SELECT COUNT(*) INTO v_missing_live
  FROM (VALUES ('vyo-bags-01'), ('vyo-bags-02'), ('vyo-bags-03'), ('vyo-beauty-01'), ('vyo-beauty-02'), ('vyo-beauty-03'), ('vyo-elec-01'), ('vyo-elec-02'), ('vyo-elec-03'), ('vyo-ess-01'), ('vyo-ess-02'), ('vyo-fash-01'), ('vyo-fash-02'), ('vyo-fash-03'), ('vyo-fash-07'), ('vyo-fit-01'), ('vyo-fit-02'), ('vyo-foot-01'), ('vyo-foot-02'), ('vyo-foot-03'), ('vyo-gift-01'), ('vyo-gift-02'), ('vyo-home-01'), ('vyo-home-02'), ('vyo-home-03'), ('vyo-jewel-01'), ('vyo-jewel-02'), ('vyo-jewel-03'), ('vyo-men-01'), ('vyo-men-02'), ('vyo-men-03'), ('vyo-stat-01'), ('vyo-stat-02'), ('vyo-toys-01'), ('vyo-toys-02')) AS e(id)
  WHERE NOT EXISTS (SELECT 1 FROM public.products p WHERE p.id = e.id);
  IF v_missing_live > 0 THEN
    RAISE EXCEPTION 'ABORT: % expected pre-existing live product IDs are missing from public.products', v_missing_live;
  END IF;

  -- 5. Precondition: allow either clean pre-recovery (35 rows, 0 vyo-hist-*) OR exact idempotent rerun (147 rows, 33 vyo-hist-*)
  IF v_total_products = 147 AND v_hist_products = 33 THEN
    SELECT COUNT(*) INTO v_missing_planned
    FROM (VALUES
      ('vyo-fash-04', 'VY-FASH-04'),
      ('vyo-fash-05', 'VY-FASH-05'),
      ('vyo-fash-06', 'VY-FASH-06'),
      ('vyo-jewel-04', 'VY-JEWEL-04'),
      ('vyo-beauty-04', 'VY-BEAUTY-04'),
      ('vyo-elec-04', 'VY-ELEC-04'),
      ('vyo-home-04', 'VY-HOME-04'),
      ('vyo-essen-01', 'VY-ESSEN-01'),
      ('vyo-essen-02', 'VY-ESSEN-02'),
      ('vyo-fash-08', 'VY-FASH-08'),
      ('vyo-fash-09', 'VY-FASH-09'),
      ('vyo-fash-10', 'VY-FASH-10'),
      ('vyo-fash-11', 'VY-FASH-11'),
      ('vyo-fash-12', 'VY-FASH-12'),
      ('vyo-fash-13', 'VY-FASH-13'),
      ('vyo-jewel-05', 'VY-JEWEL-05'),
      ('vyo-jewel-06', 'VY-JEWEL-06'),
      ('vyo-jewel-07', 'VY-JEWEL-07'),
      ('vyo-jewel-08', 'VY-JEWEL-08'),
      ('vyo-jewel-09', 'VY-JEWEL-09'),
      ('vyo-beauty-05', 'VY-BEAUTY-05'),
      ('vyo-beauty-06', 'VY-BEAUTY-06'),
      ('vyo-beauty-07', 'VY-BEAUTY-07'),
      ('vyo-beauty-08', 'VY-BEAUTY-08'),
      ('vyo-beauty-09', 'VY-BEAUTY-09'),
      ('vyo-elec-05', 'VY-ELEC-05'),
      ('vyo-elec-06', 'VY-ELEC-06'),
      ('vyo-elec-07', 'VY-ELEC-07'),
      ('vyo-elec-08', 'VY-ELEC-08'),
      ('vyo-elec-09', 'VY-ELEC-09'),
      ('vyo-home-05', 'VY-HOME-05'),
      ('vyo-home-06', 'VY-HOME-06'),
      ('vyo-home-07', 'VY-HOME-07'),
      ('vyo-home-08', 'VY-HOME-08'),
      ('vyo-home-09', 'VY-HOME-09'),
      ('vyo-foot-04', 'VY-FOOT-04'),
      ('vyo-foot-05', 'VY-FOOT-05'),
      ('vyo-foot-06', 'VY-FOOT-06'),
      ('vyo-foot-07', 'VY-FOOT-07'),
      ('vyo-foot-08', 'VY-FOOT-08'),
      ('vyo-bags-04', 'VY-BAGS-04'),
      ('vyo-bags-05', 'VY-BAGS-05'),
      ('vyo-bags-06', 'VY-BAGS-06'),
      ('vyo-toys-03', 'VY-TOYS-03'),
      ('vyo-toys-04', 'VY-TOYS-04'),
      ('vyo-toys-05', 'VY-TOYS-05'),
      ('vyo-stat-03', 'VY-STAT-03'),
      ('vyo-stat-04', 'VY-STAT-04'),
      ('vyo-stat-05', 'VY-STAT-05'),
      ('vyo-fit-03', 'VY-FIT-03'),
      ('vyo-fit-04', 'VY-FIT-04'),
      ('vyo-fit-05', 'VY-FIT-05'),
      ('vyo-essen-03', 'VY-ESSEN-03'),
      ('vyo-essen-04', 'VY-ESSEN-04'),
      ('vyo-essen-05', 'VY-ESSEN-05'),
      ('vyo-gift-03', 'VY-GIFT-03'),
      ('vyo-gift-04', 'VY-GIFT-04'),
      ('vyo-gift-05', 'VY-GIFT-05'),
      ('vyo-bags-07', 'VY-BAGS-07'),
      ('vyo-bags-08', 'VY-BAGS-08'),
      ('vyo-toys-06', 'VY-TOYS-06'),
      ('vyo-toys-07', 'VY-TOYS-07'),
      ('vyo-toys-08', 'VY-TOYS-08'),
      ('vyo-stat-06', 'VY-STAT-06'),
      ('vyo-stat-07', 'VY-STAT-07'),
      ('vyo-stat-08', 'VY-STAT-08'),
      ('vyo-fit-06', 'VY-FIT-06'),
      ('vyo-fit-07', 'VY-FIT-07'),
      ('vyo-fit-08', 'VY-FIT-08'),
      ('vyo-essen-06', 'VY-ESSEN-06'),
      ('vyo-essen-07', 'VY-ESSEN-07'),
      ('vyo-essen-08', 'VY-ESSEN-08'),
      ('vyo-gift-06', 'VY-GIFT-06'),
      ('vyo-gift-07', 'VY-GIFT-07'),
      ('vyo-gift-08', 'VY-GIFT-08'),
      ('vyo-men-04', 'VY-MEN-04'),
      ('vyo-men-05', 'VY-MEN-05'),
      ('vyo-men-06', 'VY-MEN-06'),
      ('vyo-men-07', 'VY-MEN-07'),
      ('vyo-hist-fash-01', 'VY-HIST-FASH-01'),
      ('vyo-hist-fash-07', 'VY-HIST-FASH-07'),
      ('vyo-hist-fash-02', 'VY-HIST-FASH-02'),
      ('vyo-hist-fash-03', 'VY-HIST-FASH-03'),
      ('vyo-hist-jewel-01', 'VY-HIST-JEWEL-01'),
      ('vyo-hist-jewel-02', 'VY-HIST-JEWEL-02'),
      ('vyo-hist-jewel-03', 'VY-HIST-JEWEL-03'),
      ('vyo-hist-beauty-01', 'VY-HIST-BEAUTY-01'),
      ('vyo-hist-beauty-02', 'VY-HIST-BEAUTY-02'),
      ('vyo-hist-beauty-03', 'VY-HIST-BEAUTY-03'),
      ('vyo-hist-elec-01', 'VY-HIST-ELEC-01'),
      ('vyo-hist-elec-02', 'VY-HIST-ELEC-02'),
      ('vyo-hist-elec-03', 'VY-HIST-ELEC-03'),
      ('vyo-hist-home-01', 'VY-HIST-HOME-01'),
      ('vyo-hist-home-02', 'VY-HIST-HOME-02'),
      ('vyo-hist-home-03', 'VY-HIST-HOME-03'),
      ('vyo-hist-foot-01', 'VY-HIST-FOOT-01'),
      ('vyo-hist-foot-02', 'VY-HIST-FOOT-02'),
      ('vyo-hist-foot-03', 'VY-HIST-FOOT-03'),
      ('vyo-hist-bags-01', 'VY-HIST-BAGS-01'),
      ('vyo-hist-bags-02', 'VY-HIST-BAGS-02'),
      ('vyo-hist-toys-01', 'VY-HIST-TOYS-01'),
      ('vyo-hist-toys-02', 'VY-HIST-TOYS-02'),
      ('vyo-hist-stat-01', 'VY-HIST-STAT-01'),
      ('vyo-hist-fit-01', 'VY-HIST-FIT-01'),
      ('vyo-hist-gift-01', 'VY-HIST-GIFT-01'),
      ('vyo-hist-bags-03', 'VY-HIST-BAGS-03'),
      ('vyo-hist-stat-02', 'VY-HIST-STAT-02'),
      ('vyo-hist-fit-02', 'VY-HIST-FIT-02'),
      ('vyo-hist-gift-02', 'VY-HIST-GIFT-02'),
      ('vyo-hist-men-01', 'VY-HIST-MEN-01'),
      ('vyo-hist-men-02', 'VY-HIST-MEN-02'),
      ('vyo-hist-men-03', 'VY-HIST-MEN-03')
    ) AS planned(id, sku)
    WHERE NOT EXISTS (SELECT 1 FROM public.products p WHERE p.id = planned.id);
    IF v_missing_planned = 0 THEN
      v_is_rerun := true;
    ELSE
      RAISE EXCEPTION 'ABORT: Database has % rows and 33 vyo-hist-* rows, but % planned manifest IDs are missing.', v_total_products, v_missing_planned;
    END IF;
  ELSIF v_total_products <> 35 OR v_hist_products <> 0 THEN
    RAISE EXCEPTION 'ABORT: Unexpected pre-recovery state (products=%, vyo-hist-*=%). Expected either (products=%, vyo-hist-*=0) or already-recovered (products=%, vyo-hist-*=33).',
      v_total_products, v_hist_products, 35, 147;
  END IF;

  -- 6. Precondition: zero case-insensitive SKU duplicates currently exist
  SELECT COUNT(*) INTO v_dup_skus
  FROM (
    SELECT LOWER(sku)
    FROM public.products
    WHERE sku IS NOT NULL AND sku <> ''
    GROUP BY LOWER(sku)
    HAVING COUNT(*) > 1
  ) d;
  IF v_dup_skus > 0 THEN
    RAISE EXCEPTION 'ABORT: Found % duplicate case-insensitive SKUs in existing public.products', v_dup_skus;
  END IF;

  -- 7. Precondition: no planned SKU collides with any DIFFERENT existing product ID (guards products_sku_unique)
  SELECT COUNT(*) INTO v_bad_sku_collisions
  FROM (VALUES
      ('vyo-fash-04', 'VY-FASH-04'),
      ('vyo-fash-05', 'VY-FASH-05'),
      ('vyo-fash-06', 'VY-FASH-06'),
      ('vyo-jewel-04', 'VY-JEWEL-04'),
      ('vyo-beauty-04', 'VY-BEAUTY-04'),
      ('vyo-elec-04', 'VY-ELEC-04'),
      ('vyo-home-04', 'VY-HOME-04'),
      ('vyo-essen-01', 'VY-ESSEN-01'),
      ('vyo-essen-02', 'VY-ESSEN-02'),
      ('vyo-fash-08', 'VY-FASH-08'),
      ('vyo-fash-09', 'VY-FASH-09'),
      ('vyo-fash-10', 'VY-FASH-10'),
      ('vyo-fash-11', 'VY-FASH-11'),
      ('vyo-fash-12', 'VY-FASH-12'),
      ('vyo-fash-13', 'VY-FASH-13'),
      ('vyo-jewel-05', 'VY-JEWEL-05'),
      ('vyo-jewel-06', 'VY-JEWEL-06'),
      ('vyo-jewel-07', 'VY-JEWEL-07'),
      ('vyo-jewel-08', 'VY-JEWEL-08'),
      ('vyo-jewel-09', 'VY-JEWEL-09'),
      ('vyo-beauty-05', 'VY-BEAUTY-05'),
      ('vyo-beauty-06', 'VY-BEAUTY-06'),
      ('vyo-beauty-07', 'VY-BEAUTY-07'),
      ('vyo-beauty-08', 'VY-BEAUTY-08'),
      ('vyo-beauty-09', 'VY-BEAUTY-09'),
      ('vyo-elec-05', 'VY-ELEC-05'),
      ('vyo-elec-06', 'VY-ELEC-06'),
      ('vyo-elec-07', 'VY-ELEC-07'),
      ('vyo-elec-08', 'VY-ELEC-08'),
      ('vyo-elec-09', 'VY-ELEC-09'),
      ('vyo-home-05', 'VY-HOME-05'),
      ('vyo-home-06', 'VY-HOME-06'),
      ('vyo-home-07', 'VY-HOME-07'),
      ('vyo-home-08', 'VY-HOME-08'),
      ('vyo-home-09', 'VY-HOME-09'),
      ('vyo-foot-04', 'VY-FOOT-04'),
      ('vyo-foot-05', 'VY-FOOT-05'),
      ('vyo-foot-06', 'VY-FOOT-06'),
      ('vyo-foot-07', 'VY-FOOT-07'),
      ('vyo-foot-08', 'VY-FOOT-08'),
      ('vyo-bags-04', 'VY-BAGS-04'),
      ('vyo-bags-05', 'VY-BAGS-05'),
      ('vyo-bags-06', 'VY-BAGS-06'),
      ('vyo-toys-03', 'VY-TOYS-03'),
      ('vyo-toys-04', 'VY-TOYS-04'),
      ('vyo-toys-05', 'VY-TOYS-05'),
      ('vyo-stat-03', 'VY-STAT-03'),
      ('vyo-stat-04', 'VY-STAT-04'),
      ('vyo-stat-05', 'VY-STAT-05'),
      ('vyo-fit-03', 'VY-FIT-03'),
      ('vyo-fit-04', 'VY-FIT-04'),
      ('vyo-fit-05', 'VY-FIT-05'),
      ('vyo-essen-03', 'VY-ESSEN-03'),
      ('vyo-essen-04', 'VY-ESSEN-04'),
      ('vyo-essen-05', 'VY-ESSEN-05'),
      ('vyo-gift-03', 'VY-GIFT-03'),
      ('vyo-gift-04', 'VY-GIFT-04'),
      ('vyo-gift-05', 'VY-GIFT-05'),
      ('vyo-bags-07', 'VY-BAGS-07'),
      ('vyo-bags-08', 'VY-BAGS-08'),
      ('vyo-toys-06', 'VY-TOYS-06'),
      ('vyo-toys-07', 'VY-TOYS-07'),
      ('vyo-toys-08', 'VY-TOYS-08'),
      ('vyo-stat-06', 'VY-STAT-06'),
      ('vyo-stat-07', 'VY-STAT-07'),
      ('vyo-stat-08', 'VY-STAT-08'),
      ('vyo-fit-06', 'VY-FIT-06'),
      ('vyo-fit-07', 'VY-FIT-07'),
      ('vyo-fit-08', 'VY-FIT-08'),
      ('vyo-essen-06', 'VY-ESSEN-06'),
      ('vyo-essen-07', 'VY-ESSEN-07'),
      ('vyo-essen-08', 'VY-ESSEN-08'),
      ('vyo-gift-06', 'VY-GIFT-06'),
      ('vyo-gift-07', 'VY-GIFT-07'),
      ('vyo-gift-08', 'VY-GIFT-08'),
      ('vyo-men-04', 'VY-MEN-04'),
      ('vyo-men-05', 'VY-MEN-05'),
      ('vyo-men-06', 'VY-MEN-06'),
      ('vyo-men-07', 'VY-MEN-07'),
      ('vyo-hist-fash-01', 'VY-HIST-FASH-01'),
      ('vyo-hist-fash-07', 'VY-HIST-FASH-07'),
      ('vyo-hist-fash-02', 'VY-HIST-FASH-02'),
      ('vyo-hist-fash-03', 'VY-HIST-FASH-03'),
      ('vyo-hist-jewel-01', 'VY-HIST-JEWEL-01'),
      ('vyo-hist-jewel-02', 'VY-HIST-JEWEL-02'),
      ('vyo-hist-jewel-03', 'VY-HIST-JEWEL-03'),
      ('vyo-hist-beauty-01', 'VY-HIST-BEAUTY-01'),
      ('vyo-hist-beauty-02', 'VY-HIST-BEAUTY-02'),
      ('vyo-hist-beauty-03', 'VY-HIST-BEAUTY-03'),
      ('vyo-hist-elec-01', 'VY-HIST-ELEC-01'),
      ('vyo-hist-elec-02', 'VY-HIST-ELEC-02'),
      ('vyo-hist-elec-03', 'VY-HIST-ELEC-03'),
      ('vyo-hist-home-01', 'VY-HIST-HOME-01'),
      ('vyo-hist-home-02', 'VY-HIST-HOME-02'),
      ('vyo-hist-home-03', 'VY-HIST-HOME-03'),
      ('vyo-hist-foot-01', 'VY-HIST-FOOT-01'),
      ('vyo-hist-foot-02', 'VY-HIST-FOOT-02'),
      ('vyo-hist-foot-03', 'VY-HIST-FOOT-03'),
      ('vyo-hist-bags-01', 'VY-HIST-BAGS-01'),
      ('vyo-hist-bags-02', 'VY-HIST-BAGS-02'),
      ('vyo-hist-toys-01', 'VY-HIST-TOYS-01'),
      ('vyo-hist-toys-02', 'VY-HIST-TOYS-02'),
      ('vyo-hist-stat-01', 'VY-HIST-STAT-01'),
      ('vyo-hist-fit-01', 'VY-HIST-FIT-01'),
      ('vyo-hist-gift-01', 'VY-HIST-GIFT-01'),
      ('vyo-hist-bags-03', 'VY-HIST-BAGS-03'),
      ('vyo-hist-stat-02', 'VY-HIST-STAT-02'),
      ('vyo-hist-fit-02', 'VY-HIST-FIT-02'),
      ('vyo-hist-gift-02', 'VY-HIST-GIFT-02'),
      ('vyo-hist-men-01', 'VY-HIST-MEN-01'),
      ('vyo-hist-men-02', 'VY-HIST-MEN-02'),
      ('vyo-hist-men-03', 'VY-HIST-MEN-03')
  ) AS planned(id, sku)
  JOIN public.products p
    ON p.sku IS NOT NULL AND p.sku <> '' AND LOWER(p.sku) = LOWER(planned.sku)
  WHERE p.id <> planned.id;
  IF v_bad_sku_collisions > 0 THEN
    RAISE EXCEPTION 'ABORT: % planned SKUs collide case-insensitively with a different existing product ID (products_sku_unique).', v_bad_sku_collisions;
  END IF;

  -- 8. Capture byte-exact md5 digest of all 35 preserved live rows before inserts
  SELECT md5(string_agg(
    concat_ws('|', p.id, p.category, p.name, p.price::text, p.stock::text, COALESCE(p.sku, ''), p.is_active::text, p.low_stock_threshold::text, p.updated_at, p.data_json),
    E'\n' ORDER BY p.id
  ))
  INTO v_pre_existing_digest
  FROM public.products p
  WHERE p.id IN ('vyo-bags-01', 'vyo-bags-02', 'vyo-bags-03', 'vyo-beauty-01', 'vyo-beauty-02', 'vyo-beauty-03', 'vyo-elec-01', 'vyo-elec-02', 'vyo-elec-03', 'vyo-ess-01', 'vyo-ess-02', 'vyo-fash-01', 'vyo-fash-02', 'vyo-fash-03', 'vyo-fash-07', 'vyo-fit-01', 'vyo-fit-02', 'vyo-foot-01', 'vyo-foot-02', 'vyo-foot-03', 'vyo-gift-01', 'vyo-gift-02', 'vyo-home-01', 'vyo-home-02', 'vyo-home-03', 'vyo-jewel-01', 'vyo-jewel-02', 'vyo-jewel-03', 'vyo-men-01', 'vyo-men-02', 'vyo-men-03', 'vyo-stat-01', 'vyo-stat-02', 'vyo-toys-01', 'vyo-toys-02');

  IF v_is_rerun THEN
    RAISE NOTICE 'IDEMPOTENT RERUN: All 147 rows already present; skipping inserts and running full post-recovery invariants.';
  ELSE
    -- 9. Insert missing canonical categories (additive only)
  -- All 12 canonical categories are already present in the baseline.

    -- 10. Insert all 112 INITIAL_PRODUCTS (79 direct + 33 vyo-hist-* remapped; ZERO updates/deletes)
  -- vyo-fash-04 | VY-FASH-04 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-fash-04',
    'fashion',
    'Lucknowi Chikankari Hand-Embroidered Georgette Kurta Set',
    3899,
    32,
    'VY-FASH-04',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-fash-04","name":"Lucknowi Chikankari Hand-Embroidered Georgette Kurta Set","brand":"Awadh Wefts","category":"fashion","subCategory":"Kurtis & Suits","tagline":"Authentic 32-stitch needlework with delicate pearl mukaish highlights","description":"Bask in ethereal Nawabi grace. Detailed with shadow work, bakhiya, and phanda stitches by generational women artisans in Kakori, Lucknow. Paired with a modal slip and wide palazzo pants.","originalPrice":6500,"discountPrice":3899,"discountPercent":40,"rating":4.88,"reviewCount":95,"images":["https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03143_e1a1808a-5e2e-4a89-bdde-ef5790f7da1d.jpg?width=1200","https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03151_85b70094-0198-4ec6-90be-367f12f72e78.jpg?width=1200","https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03156_a0667a10-5768-45c0-97f4-5b1fda35a2e2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03142_851ae3a7-548e-4327-9152-7a75ce10287a.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03143_e1a1808a-5e2e-4a89-bdde-ef5790f7da1d.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03151_85b70094-0198-4ec6-90be-367f12f72e78.jpg?width=1200","badge":"GI Tagged Craft","sizes":["S","M","L","XL"],"colors":[{"name":"Lavender Blush","hex":"#E9D5FF","image":"https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03143_e1a1808a-5e2e-4a89-bdde-ef5790f7da1d.jpg?width=1200"},{"name":"Ivory Pearl","hex":"#FAF7F5","image":"https://cdn.shopify.com/s/files/1/0561/7926/1589/files/1_1_acabd9c6-7cc3-40ca-a564-768d9a141e92.jpg?width=1200"}],"inStock":true,"stockQuantity":32,"artisanOrigin":"Lucknow, Uttar Pradesh","fabricDetails":"Breathable Viscose Georgette with Pure Cotton Threadwork","dimensions":"Kurta: 46 in · Palazzo: 39 in","weight":"450 g","careInstructions":["Hand wash cold inside out with liquid detergent"],"highlights":["Includes detachable dyed-to-match inner slip","Authentic GI tagged Lucknow Chikankari"],"isBudgetFriendly":true,"isNewArrival":true,"colorImages":{"Lavender Blush":"https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03143_e1a1808a-5e2e-4a89-bdde-ef5790f7da1d.jpg?width=1200","Ivory Pearl":"https://cdn.shopify.com/s/files/1/0561/7926/1589/files/1_1_acabd9c6-7cc3-40ca-a564-768d9a141e92.jpg?width=1200"},"colorHoverImages":{"Lavender Blush":"https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03151_85b70094-0198-4ec6-90be-367f12f72e78.jpg?width=1200","Ivory Pearl":"https://cdn.shopify.com/s/files/1/0561/7926/1589/files/2_1_883b03a6-a5a2-4c85-8875-5f264fedcb9a.jpg?width=1200"},"colorGalleries":{"Lavender Blush":["https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03143_e1a1808a-5e2e-4a89-bdde-ef5790f7da1d.jpg?width=1200","https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03151_85b70094-0198-4ec6-90be-367f12f72e78.jpg?width=1200","https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03156_a0667a10-5768-45c0-97f4-5b1fda35a2e2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0561/7926/1589/files/DSC03142_851ae3a7-548e-4327-9152-7a75ce10287a.jpg?width=1200"],"Ivory Pearl":["https://cdn.shopify.com/s/files/1/0561/7926/1589/files/1_1_acabd9c6-7cc3-40ca-a564-768d9a141e92.jpg?width=1200","https://cdn.shopify.com/s/files/1/0561/7926/1589/files/2_1_883b03a6-a5a2-4c85-8875-5f264fedcb9a.jpg?width=1200","https://cdn.shopify.com/s/files/1/0561/7926/1589/files/3_1_099c3dc8-c1e7-43f4-9745-ff95d4486d55.jpg?width=1200","https://cdn.shopify.com/s/files/1/0561/7926/1589/files/4_1_9f2e225a-35e6-412e-ad7b-2c2b35a034ec.jpg?width=1200"]},"sku":"VY-FASH-04","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-fash-05 | VY-FASH-05 | direct (ARCHIVED) -- Remapped-image duplicate: live "Lucknowi Chikankari Mulberry Silk Kurta Set" (vyo-men-03) already uses this product's primary image
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-fash-05',
    'fashion',
    'Pure Handspun Khadi Men''s Festive Kurta Set',
    2499,
    22,
    'VY-FASH-05',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-fash-05","name":"Pure Handspun Khadi Men's Festive Kurta Set","brand":"Gramodyog Heritage","category":"fashion","subCategory":"Men's Ethnic Wear","tagline":"Breathable organic hand-reeled Khadi with wooden button accents","description":"Eco-conscious refinement tailored for tropical ceremonies. Spun on traditional amber charkhas, featuring side pockets, mandarin neck, and paired with elasticated drawstring pajama bottoms.","originalPrice":4200,"discountPrice":2499,"discountPercent":40,"rating":4.84,"reviewCount":62,"images":["https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-07.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-01.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-02.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-03.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-07.jpg?width=1200","sizes":["38","40","42","44"],"colors":[{"name":"Raw Honey Beige","hex":"#D7CCC8","image":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-07.jpg?width=1200"},{"name":"Terracotta Rust","hex":"#B7410E","image":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1645-r401-du049-1.jpg?width=1200"}],"inStock":true,"stockQuantity":22,"artisanOrigin":"Wardha Khadi Ashram, Maharashtra","fabricDetails":"100% Organic Handspun & Handwoven Khadi Cotton","dimensions":"Kurta Length: 42 in","weight":"380 g","careInstructions":["Gentle machine wash with gentle spin","Dry in shade"],"highlights":["Naturally cooling in summer heat","Certified Khadi Mark India"],"isBudgetFriendly":true,"secondaryImage":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-01.jpg?width=1200","colorImages":{"Raw Honey Beige":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-07.jpg?width=1200","Terracotta Rust":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1645-r401-du049-1.jpg?width=1200"},"colorHoverImages":{"Raw Honey Beige":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-01.jpg?width=1200","Terracotta Rust":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1645-r401-du049-4.jpg?width=1200"},"colorGalleries":{"Raw Honey Beige":["https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-07.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-01.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-02.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-1012-E101-03.jpg?width=1200"],"Terracotta Rust":["https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1645-r401-du049-1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1645-r401-du049-4.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1645-r401-du049-2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1645-r401-du049-7.jpg?width=1200"]},"sku":"VY-FASH-05","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-fash-06 | VY-FASH-06 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-fash-06',
    'fashion',
    'Kids'' Hand-Block Printed Angrakha Dhoti Set',
    1699,
    30,
    'VY-FASH-06',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-fash-06","name":"Kids' Hand-Block Printed Angrakha Dhoti Set","brand":"Chhote Nawab","category":"fashion","subCategory":"Kids' Wear","tagline":"Featherlight 100% mulmul cotton gentle on young sensitive skin","description":"Dress your little prince or princess in playful festive joy. Printed with non-toxic natural plant colors in Bagru, featuring side angrakha tie strings and elasticated pre-stitched dhoti pants.","originalPrice":2800,"discountPrice":1699,"discountPercent":39,"rating":4.92,"reviewCount":48,"images":["https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_mood.jpg?width=1200","https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_Sizechart.png?width=1200","https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_2.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_mood.jpg?width=1200","sizes":["1-2 Yrs","3-4 Yrs","5-6 Yrs","7-8 Yrs"],"colors":[{"name":"Turmeric Yellow","hex":"#F59E0B","image":"https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_mood.jpg?width=1200"},{"name":"Peacock Indigo","hex":"#1E40AF","image":"https://cdn.shopify.com/s/files/1/0255/1480/3236/files/17_53d7d165-9750-4107-a25b-4c132bba5005.png?width=1200"}],"inStock":true,"stockQuantity":30,"artisanOrigin":"Sanganer, Rajasthan","fabricDetails":"100% Combed Mulmul Cotton","careInstructions":["Gentle cycle wash cold"],"highlights":["Zero scratchy seams or tags","Pre-washed and hypoallergenic"],"isBudgetFriendly":true,"secondaryImage":"https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_1.jpg?width=1200","colorImages":{"Turmeric Yellow":"https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_mood.jpg?width=1200","Peacock Indigo":"https://cdn.shopify.com/s/files/1/0255/1480/3236/files/17_53d7d165-9750-4107-a25b-4c132bba5005.png?width=1200"},"colorHoverImages":{"Turmeric Yellow":"https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_1.jpg?width=1200","Peacock Indigo":"https://cdn.shopify.com/s/files/1/0255/1480/3236/files/model_images_GULZAR_3.0_8.png?width=1200"},"colorGalleries":{"Turmeric Yellow":["https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_mood.jpg?width=1200","https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_Sizechart.png?width=1200","https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TiberTaberBabyGirlBandhaniAngrakhaTTG26014Yellow_2.jpg?width=1200"],"Peacock Indigo":["https://cdn.shopify.com/s/files/1/0255/1480/3236/files/17_53d7d165-9750-4107-a25b-4c132bba5005.png?width=1200","https://cdn.shopify.com/s/files/1/0255/1480/3236/files/model_images_GULZAR_3.0_8.png?width=1200","https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TTS25012_2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0255/1480/3236/files/TTS25012_3.jpg?width=1200"]},"sku":"VY-FASH-06","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-jewel-04 | VY-JEWEL-04 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-jewel-04',
    'jewellery',
    'Solitaire Rose Gold Moissanite Cocktail Ring',
    5499,
    15,
    'VY-JEWEL-04',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-jewel-04","name":"Solitaire Rose Gold Moissanite Cocktail Ring","brand":"Vyora Fine Atelier","category":"jewellery","subCategory":"Rings","tagline":"2.5 Carat VVS1 Moissanite set in 925 Sterling Silver dipped in 18K Rose Gold","description":"Maximum brilliance and fire surpassing earth-mined diamonds. Features a micro-pave split shank and custom 4-prong basket designed to catch ambient light at every angle.","originalPrice":9800,"discountPrice":5499,"discountPercent":44,"rating":4.96,"reviewCount":54,"images":["https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2101M_WR2E.jpg?width=1200","https://cdn.shopify.com/s/files/1/0267/5746/4247/files/RJRR0504WRG-2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0267/5746/4247/files/RJRR0504WRG-1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2101M_WR2_49d74d46-c107-4955-9d3e-9a68d82f4cac.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2101M_WR2E.jpg?width=1200","badge":"GRA Certified","sizes":["Size 12","Size 14","Size 16","Size 18","Adjustable Free Size"],"colors":[{"name":"18K Rose Gold","hex":"#FB7185","image":"https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2101M_WR2E.jpg?width=1200"},{"name":"Platinum Rhodium","hex":"#E2E8F0","image":"https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2097_3_8490da09-c87f-4018-a457-56881a5eb8de.jpg?width=1200"}],"inStock":true,"stockQuantity":15,"artisanOrigin":"Surat Diamond District, Gujarat","fabricDetails":"925 Sterling Silver with 18K Rose Gold electroplate & GRA Moissanite","weight":"4.8 g","careInstructions":["Clean with warm soapy water and soft brush"],"highlights":["Passes diamond tester pen with flying colors","Includes GRA certificate & warranty card"],"isNewArrival":true,"secondaryImage":"https://cdn.shopify.com/s/files/1/0267/5746/4247/files/RJRR0504WRG-2.jpg?width=1200","colorImages":{"18K Rose Gold":"https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2101M_WR2E.jpg?width=1200","Platinum Rhodium":"https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2097_3_8490da09-c87f-4018-a457-56881a5eb8de.jpg?width=1200"},"colorHoverImages":{"18K Rose Gold":"https://cdn.shopify.com/s/files/1/0267/5746/4247/files/RJRR0504WRG-2.jpg?width=1200","Platinum Rhodium":"https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2097.png?width=1200"},"colorGalleries":{"18K Rose Gold":["https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2101M_WR2E.jpg?width=1200","https://cdn.shopify.com/s/files/1/0267/5746/4247/files/RJRR0504WRG-2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0267/5746/4247/files/RJRR0504WRG-1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2101M_WR2_49d74d46-c107-4955-9d3e-9a68d82f4cac.jpg?width=1200"],"Platinum Rhodium":["https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2097_3_8490da09-c87f-4018-a457-56881a5eb8de.jpg?width=1200","https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2097.png?width=1200","https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2097-2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSR2097_6.jpg?width=1200"]},"sku":"VY-JEWEL-04","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-beauty-04 | VY-BEAUTY-04 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-beauty-04',
    'beauty',
    'Silk Velvet Ayurvedic Matte Lipstick (Gulabi Wine)',
    799,
    50,
    'VY-BEAUTY-04',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-beauty-04","name":"Silk Velvet Ayurvedic Matte Lipstick (Gulabi Wine)","brand":"Vaidya Pure Beauty","category":"beauty","subCategory":"Makeup","tagline":"Infused with organic ghee, almond oil, and natural botanical mineral pigments","description":"A creamy, ultra-comfortable matte lipstick that delivers opaque one-swipe pigment without parching your lips. Enriched with Ayurvedic sweet almond oil, lotus flower extract, and beeswax.","originalPrice":1299,"discountPrice":799,"discountPercent":38,"rating":4.89,"reviewCount":142,"images":["https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-01-Plum-Perfection_46c13c29-3aec-4b90-b838-3ac13d820595.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-02-Rusty-Rouge_54d80859-6827-4546-b275-88e19bfc5f13.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-03-Haute-Maroon_c64e6cfc-498f-4c05-af0c-11deaab6de9b.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-01-Plum-Perfection_46c13c29-3aec-4b90-b838-3ac13d820595.jpg?width=1200","badge":"Lead-Free Ayurvedic","sizes":["4.2g Bullet"],"colors":[{"name":"Gulabi Wine","hex":"#831843","image":"https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-01-Plum-Perfection_46c13c29-3aec-4b90-b838-3ac13d820595.jpg?width=1200"},{"name":"Kashmir Berry","hex":"#9F1239","image":"https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_b6e35f66-dec9-40a4-8f32-6be43a9c7c9f.webp?width=1200"},{"name":"Saffron Nude","hex":"#D97706","image":"https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-05-Lush-Grape_2c8d4647-7073-4ff2-a1d9-0bd026ef4f27.jpg?width=1200"}],"inStock":true,"stockQuantity":50,"artisanOrigin":"Himalayan Herbal Labs, Dehradun","weight":"4.2 g","careInstructions":["Keep cap tightly closed away from direct heat"],"highlights":["10-hour non-drying wear","100% vegetarian & cruelty free"],"isBudgetFriendly":true,"secondaryImage":"https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-02-Rusty-Rouge_54d80859-6827-4546-b275-88e19bfc5f13.jpg?width=1200","colorImages":{"Gulabi Wine":"https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-01-Plum-Perfection_46c13c29-3aec-4b90-b838-3ac13d820595.jpg?width=1200","Kashmir Berry":"https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_b6e35f66-dec9-40a4-8f32-6be43a9c7c9f.webp?width=1200","Saffron Nude":"https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-05-Lush-Grape_2c8d4647-7073-4ff2-a1d9-0bd026ef4f27.jpg?width=1200"},"colorHoverImages":{"Gulabi Wine":"https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-02-Rusty-Rouge_54d80859-6827-4546-b275-88e19bfc5f13.jpg?width=1200","Kashmir Berry":"https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_93cfe658-8e42-4b55-b688-e517380621fd.webp?width=1200","Saffron Nude":"https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-06-Coral-Candy_80ebc9bc-ea66-460a-b096-1f1ad514f13e.jpg?width=1200"},"colorGalleries":{"Gulabi Wine":["https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-01-Plum-Perfection_46c13c29-3aec-4b90-b838-3ac13d820595.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-02-Rusty-Rouge_54d80859-6827-4546-b275-88e19bfc5f13.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-03-Haute-Maroon_c64e6cfc-498f-4c05-af0c-11deaab6de9b.jpg?width=1200"],"Kashmir Berry":["https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_b6e35f66-dec9-40a4-8f32-6be43a9c7c9f.webp?width=1200","https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_93cfe658-8e42-4b55-b688-e517380621fd.webp?width=1200","https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_6bbe0d54-7bfe-42cc-90a8-b01c35f70469.webp?width=1200"],"Saffron Nude":["https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-05-Lush-Grape_2c8d4647-7073-4ff2-a1d9-0bd026ef4f27.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-06-Coral-Candy_80ebc9bc-ea66-460a-b096-1f1ad514f13e.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/1317/8957/files/JHTP-07-Cocoa-Couture_1b4a78ac-6cde-4df4-b23f-77d9d8bb7e80.jpg?width=1200"]},"sku":"VY-BEAUTY-04","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-elec-04 | VY-ELEC-04 | direct (ARCHIVED) -- Remapped-image duplicate: live "ChronoHeritage AMOLED Leather Smartwatch" (vyo-elec-02) already uses this product's primary image
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-elec-04',
    'electronics',
    'Vyora Chrono AMOLED Smartwatch with Leather Strap',
    4499,
    20,
    'VY-ELEC-04',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-elec-04","name":"Vyora Chrono AMOLED Smartwatch with Leather Strap","brand":"Vyora Tech Luxe","category":"electronics","subCategory":"Smartwatches","tagline":"1.43-inch Retina AMOLED with Bluetooth Calling and SpO2 Health Suite","description":"A handsome dress watch with cutting-edge health tracking. Features 60Hz fluid display, aerospace grade zinc alloy case, Italian leather strap, 100+ sports modes, and 7-day battery life.","originalPrice":7999,"discountPrice":4499,"discountPercent":44,"rating":4.88,"reviewCount":92,"images":["https://cdn.shopify.com/s/files/1/0997/6284/files/71hGJD4KyOL._SX679_-removebg-preview_600cd737-9021-4043-b1a2-e3050c399407.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/3_12d73e7b-034c-4a42-aabf-78a86cd45e0e.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/9_02f3fd44-6a5e-4246-bbf1-791cb50fd528.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/5_161dacbc-44af-468f-b38b-1881199d7ec2.png?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0997/6284/files/71hGJD4KyOL._SX679_-removebg-preview_600cd737-9021-4043-b1a2-e3050c399407.png?width=1200","badge":"Flagship Wearable","sizes":["46mm Dial"],"colors":[{"name":"Cognac Leather & Rose Gold","hex":"#9A3412","image":"https://cdn.shopify.com/s/files/1/0997/6284/files/71hGJD4KyOL._SX679_-removebg-preview_600cd737-9021-4043-b1a2-e3050c399407.png?width=1200"},{"name":"Charcoal Black Leather","hex":"#27272A","image":"https://cdn.shopify.com/s/files/1/0997/6284/files/1_1_a1b0bc98-c2a4-4055-8b4c-e3b7d4914de2.png?width=1200"}],"inStock":true,"stockQuantity":20,"artisanOrigin":"Bengaluru Tech Park","dimensions":"46 x 46 x 11 mm","weight":"52 g","highlights":["Always-On AMOLED Display","HD Bluetooth calling with dial pad","IP68 water resistant"],"warranty":"1-Year Complete Warranty","secondaryImage":"https://cdn.shopify.com/s/files/1/0997/6284/files/3_12d73e7b-034c-4a42-aabf-78a86cd45e0e.png?width=1200","colorImages":{"Cognac Leather & Rose Gold":"https://cdn.shopify.com/s/files/1/0997/6284/files/71hGJD4KyOL._SX679_-removebg-preview_600cd737-9021-4043-b1a2-e3050c399407.png?width=1200","Charcoal Black Leather":"https://cdn.shopify.com/s/files/1/0997/6284/files/1_1_a1b0bc98-c2a4-4055-8b4c-e3b7d4914de2.png?width=1200"},"colorHoverImages":{"Cognac Leather & Rose Gold":"https://cdn.shopify.com/s/files/1/0997/6284/files/3_12d73e7b-034c-4a42-aabf-78a86cd45e0e.png?width=1200","Charcoal Black Leather":"https://cdn.shopify.com/s/files/1/0997/6284/files/5_3264364b-72e3-48f2-b8b0-1b110c38c646.png?width=1200"},"colorGalleries":{"Cognac Leather & Rose Gold":["https://cdn.shopify.com/s/files/1/0997/6284/files/71hGJD4KyOL._SX679_-removebg-preview_600cd737-9021-4043-b1a2-e3050c399407.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/3_12d73e7b-034c-4a42-aabf-78a86cd45e0e.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/9_02f3fd44-6a5e-4246-bbf1-791cb50fd528.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/5_161dacbc-44af-468f-b38b-1881199d7ec2.png?width=1200"],"Charcoal Black Leather":["https://cdn.shopify.com/s/files/1/0997/6284/files/1_1_a1b0bc98-c2a4-4055-8b4c-e3b7d4914de2.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/5_3264364b-72e3-48f2-b8b0-1b110c38c646.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/3_71c02d68-aae0-4126-9e0e-929ead465f63.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/4_228600ab-ab79-4247-8e95-63b3bf456875.png?width=1200"]},"sku":"VY-ELEC-04","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-home-04 | VY-HOME-04 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-home-04',
    'home',
    'Banarasi Brocade Silk Cushion Covers (Set of 5)',
    1899,
    35,
    'VY-HOME-04',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-home-04","name":"Banarasi Brocade Silk Cushion Covers (Set of 5)","brand":"Vyora Living","category":"home","subCategory":"Curtains & Cushions","tagline":"Handwoven zari booti and floral borders with concealed concealed zip closure","description":"Transform your living room sofa into an imperial darbar. Each 16x16 inch cover features a distinct heritage weave pattern woven on Varanasi looms with dupion silk back.","originalPrice":3200,"discountPrice":1899,"discountPercent":40,"rating":4.9,"reviewCount":114,"images":["https://cdn.shopify.com/s/files/1/0700/2986/9296/files/57.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/58.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/59.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/60.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/57.jpg?width=1200","badge":"Value Set","sizes":["16 x 16 inches (Set of 5)","18 x 18 inches (Set of 5)"],"colors":[{"name":"Wine & Gold Assorted","hex":"#7A1438","image":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/57.jpg?width=1200"},{"name":"Peacock Emerald Assorted","hex":"#065F46","image":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/cc234-808413_l.jpg?width=1200"}],"inStock":true,"stockQuantity":35,"artisanOrigin":"Varanasi Weavers, UP","dimensions":"16 x 16 inches each","weight":"450 g","highlights":["Set of 5 complementary heritage designs","High tensile hidden zippers"],"isBudgetFriendly":true,"secondaryImage":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/58.jpg?width=1200","colorImages":{"Wine & Gold Assorted":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/57.jpg?width=1200","Peacock Emerald Assorted":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/cc234-808413_l.jpg?width=1200"},"colorHoverImages":{"Wine & Gold Assorted":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/58.jpg?width=1200","Peacock Emerald Assorted":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/cc2342-105981_l.jpg?width=1200"},"colorGalleries":{"Wine & Gold Assorted":["https://cdn.shopify.com/s/files/1/0700/2986/9296/files/57.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/58.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/59.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/60.jpg?width=1200"],"Peacock Emerald Assorted":["https://cdn.shopify.com/s/files/1/0700/2986/9296/files/cc234-808413_l.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/cc2342-105981_l.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/cc2343-893703_l.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/cc2341-268011_l.jpg?width=1200"]},"sku":"VY-HOME-04","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-essen-01 | VY-ESSEN-01 | direct (ARCHIVED) -- Overlaps existing Pampore GI-Tagged Grade-A1 Mongra Saffron in essentials
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-essen-01',
    'essentials',
    'Royal Kashmiri Mongra Saffron Grade-A1 (5 Grams)',
    2650,
    50,
    'VY-ESSEN-01',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-essen-01","name":"Royal Kashmiri Mongra Saffron Grade-A1 (5 Grams)","brand":"Pampore Royal Crops","category":"essentials","subCategory":"Ayurvedic Pantry & Spices","tagline":"Highest crocin count (240+) dark crimson stigma filaments","description":"Cultivated in the misty saffron plateau of Pampore, Kashmir. Harvested strictly at sunrise by hand. Imparts an intoxicating floral aroma, deep golden yellow hue, and potent antioxidant mood elevation.","originalPrice":3800,"discountPrice":2650,"discountPercent":30,"rating":4.98,"reviewCount":178,"images":["https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_33_2681abb3-1263-4ba3-b344-482546f12a4f.jpg?width=1200","https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_21_87557e28-8942-4635-976c-f5bf55626b00.jpg?width=1200","https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_34_c6ec0e00-e058-4e9a-b08e-ab6a76e01b2c.jpg?width=1200","https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_23_61082809-b5c8-4431-b62d-aeed54ddef58.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_33_2681abb3-1263-4ba3-b344-482546f12a4f.jpg?width=1200","badge":"GI Tagged Kashmiri Saffron","sizes":["2 Grams Box","5 Grams Gold Ingot Box"],"colors":[{"name":"Crimson Mongra","hex":"#991B1B","image":"https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_33_2681abb3-1263-4ba3-b344-482546f12a4f.jpg?width=1200"}],"inStock":true,"stockQuantity":50,"artisanOrigin":"Pampore, Jammu & Kashmir","weight":"5 g Pure Filaments","careInstructions":["Store in airtight container in cool, dark place"],"highlights":["Lab tested ISO 3632 Category-1 certified","100% pure unbroken stigma strands with zero yellow style waste"],"featured":true,"secondaryImage":"https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_21_87557e28-8942-4635-976c-f5bf55626b00.jpg?width=1200","colorImages":{"Crimson Mongra":"https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_33_2681abb3-1263-4ba3-b344-482546f12a4f.jpg?width=1200"},"colorHoverImages":{"Crimson Mongra":"https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_21_87557e28-8942-4635-976c-f5bf55626b00.jpg?width=1200"},"colorGalleries":{"Crimson Mongra":["https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_33_2681abb3-1263-4ba3-b344-482546f12a4f.jpg?width=1200","https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_21_87557e28-8942-4635-976c-f5bf55626b00.jpg?width=1200","https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_34_c6ec0e00-e058-4e9a-b08e-ab6a76e01b2c.jpg?width=1200","https://cdn.shopify.com/s/files/1/0067/4978/2119/files/PDP_PAGE___website_23_61082809-b5c8-4431-b62d-aeed54ddef58.jpg?width=1200"]},"sku":"VY-ESSEN-01","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-essen-02 | VY-ESSEN-02 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-essen-02',
    'essentials',
    'Organic Vedic A2 Bilona Cow Ghee (500ml Glass Jar)',
    1199,
    65,
    'VY-ESSEN-02',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-essen-02","name":"Organic Vedic A2 Bilona Cow Ghee (500ml Glass Jar)","brand":"Gir Gaushala Organics","category":"essentials","subCategory":"Ayurvedic Pantry & Spices","tagline":"Slow-cooked churned curd ghee from grass-fed indigenous Gir cows","description":"Prepared strictly according to ancient Vedic Bilona method: whole A2 milk is made into curd, hand-churned in wooden valona bi-directionally, and clarified over slow cow-dung fire. Golden, aromatic, and granular.","originalPrice":1600,"discountPrice":1199,"discountPercent":25,"rating":4.95,"reviewCount":210,"images":["https://cdn.shopify.com/s/files/1/2598/1404/files/CulturedGheeIngredient1l.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/Cultured_Ghee_Listing-02_dcce5037-31a0-4af1-b1ae-5f8e0f1402c4.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/CulturedGheeListing-06.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/CulturedGheeListing-04.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/2598/1404/files/CulturedGheeIngredient1l.jpg?width=1200","badge":"Vedic Bilona Certified","sizes":["500 ml Glass Jar","1000 ml Glass Jar"],"colors":[{"name":"Golden Granular Ghee","hex":"#EAB308","image":"https://cdn.shopify.com/s/files/1/2598/1404/files/CulturedGheeIngredient1l.jpg?width=1200"}],"inStock":true,"stockQuantity":65,"artisanOrigin":"Junagadh Gir Hills, Gujarat","weight":"500 ml","highlights":["Zero hormones, adulteration, or machine heating","Naturally rich in Omega 3, 6, 9 and Vitamin K2"],"isBudgetFriendly":true,"secondaryImage":"https://cdn.shopify.com/s/files/1/2598/1404/files/Cultured_Ghee_Listing-02_dcce5037-31a0-4af1-b1ae-5f8e0f1402c4.jpg?width=1200","colorImages":{"Golden Granular Ghee":"https://cdn.shopify.com/s/files/1/2598/1404/files/CulturedGheeIngredient1l.jpg?width=1200"},"colorHoverImages":{"Golden Granular Ghee":"https://cdn.shopify.com/s/files/1/2598/1404/files/Cultured_Ghee_Listing-02_dcce5037-31a0-4af1-b1ae-5f8e0f1402c4.jpg?width=1200"},"colorGalleries":{"Golden Granular Ghee":["https://cdn.shopify.com/s/files/1/2598/1404/files/CulturedGheeIngredient1l.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/Cultured_Ghee_Listing-02_dcce5037-31a0-4af1-b1ae-5f8e0f1402c4.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/CulturedGheeListing-06.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/CulturedGheeListing-04.jpg?width=1200"]},"sku":"VY-ESSEN-02","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-fash-08 | VY-FASH-08 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-fash-08',
    'fashion',
    'Swarna Tissue Gold Kadhua Banarasi Handloom Saree',
    26999,
    18,
    'VY-FASH-08',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-fash-08","name":"Swarna Tissue Gold Kadhua Banarasi Handloom Saree","brand":"Vyora Heritage Looms","category":"fashion","subCategory":"Sarees & Weaves","tagline":"Luminous pure silk-zari tissue drape handwoven on Varanasi pit looms","description":"Liquid champagne-gold tissue silk woven with delicate floral meenakari bootis and a regal antique zari border. Featherlight drape crafted for wedding receptions and festive evenings.","originalPrice":38000,"discountPrice":26999,"discountPercent":29,"rating":4.96,"reviewCount":74,"images":["https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1601.jpg?width=1200","https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1606.jpg?width=1200","https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1614.jpg?width=1200","https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1621.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1601.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1606.jpg?width=1200","colorImages":{"Champagne Zari Gold":"https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1601.jpg?width=1200"},"colorHoverImages":{"Champagne Zari Gold":"https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1606.jpg?width=1200"},"colorGalleries":{"Champagne Zari Gold":["https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1601.jpg?width=1200","https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1606.jpg?width=1200","https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1614.jpg?width=1200","https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1621.jpg?width=1200"]},"badge":"Silk Mark Certified","sizes":["5.5m Saree + 0.9m Blouse Piece"],"colors":[{"name":"Champagne Zari Gold","hex":"#D4AF37","image":"https://cdn.shopify.com/s/files/1/1224/2138/files/SOTKBGD12197GoldPureTissueKadwaGoldBootaSareeKORADS1601.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Varanasi Loom Guild, Uttar Pradesh","fabricDetails":"Pure Mulberry Silk & Tested Gold Zari Tissue","highlights":["Official Silk Mark India certified","Hand-twisted pallu tassels","Includes pure tissue blouse fabric"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isNewArrival":true,"isBudgetFriendly":false,"featured":true,"sku":"VY-FASH-08","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-fash-09 | VY-FASH-09 | direct (ARCHIVED) -- Remapped-image duplicate: live "Chanderi Tissue Gold-Border Kurta Set" (vyo-fash-02) already uses this product's primary image
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-fash-09',
    'fashion',
    'Pavitra Jaipuri Bandhani Chanderi Silk Suit Set',
    5799,
    18,
    'VY-FASH-09',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-fash-09","name":"Pavitra Jaipuri Bandhani Chanderi Silk Suit Set","brand":"Rangrez Studio","category":"fashion","subCategory":"Kurtis & Suits","tagline":"Hand-tied Marwar bandhej dots with gota patti neckline and organza dupatta","description":"Vibrant festive mustard-yellow Chanderi silk kurta adorned with authentic hand-knotted Bandhani tie-dye, silver gota lace, tailored trousers, and a scalloped dupatta.","originalPrice":9500,"discountPrice":5799,"discountPercent":39,"rating":4.89,"reviewCount":108,"images":["https://cdn.shopify.com/s/files/1/2542/7564/files/4_1880ab87-bb0f-47ee-9011-062c2f52c1e6.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/6_3f666fe8-73ef-46e6-85b5-f9dde91e292d.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/1_72d02721-4df7-4127-8c91-8dbce749b7fd.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/2_65ef9d7f-7a5a-4410-a608-c28a338d8857.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/2542/7564/files/4_1880ab87-bb0f-47ee-9011-062c2f52c1e6.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/2542/7564/files/6_3f666fe8-73ef-46e6-85b5-f9dde91e292d.jpg?width=1200","colorImages":{"Haldi Marigold Yellow":"https://cdn.shopify.com/s/files/1/2542/7564/files/4_1880ab87-bb0f-47ee-9011-062c2f52c1e6.jpg?width=1200"},"colorHoverImages":{"Haldi Marigold Yellow":"https://cdn.shopify.com/s/files/1/2542/7564/files/6_3f666fe8-73ef-46e6-85b5-f9dde91e292d.jpg?width=1200"},"colorGalleries":{"Haldi Marigold Yellow":["https://cdn.shopify.com/s/files/1/2542/7564/files/4_1880ab87-bb0f-47ee-9011-062c2f52c1e6.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/6_3f666fe8-73ef-46e6-85b5-f9dde91e292d.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/1_72d02721-4df7-4127-8c91-8dbce749b7fd.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/2_65ef9d7f-7a5a-4410-a608-c28a338d8857.jpg?width=1200"]},"badge":"Hand-Tied Bandhej","sizes":["XS","S","M","L","XL","XXL"],"colors":[{"name":"Haldi Marigold Yellow","hex":"#EAB308","image":"https://cdn.shopify.com/s/files/1/2542/7564/files/4_1880ab87-bb0f-47ee-9011-062c2f52c1e6.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Jaipur & Sikar, Rajasthan","fabricDetails":"Pure Chanderi Silk-Cotton with Breathable Mulmul Lining","highlights":["3-piece festive suit set with dupatta","Authentic artisan Bandhani tie-and-dye","Side pockets in trousers"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBestseller":true,"isBudgetFriendly":false,"sku":"VY-FASH-09","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-fash-10 | VY-FASH-10 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-fash-10',
    'fashion',
    'Mulmul Hand-Block Floral Cotton Co-Ord Set',
    2799,
    18,
    'VY-FASH-10',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-fash-10","name":"Mulmul Hand-Block Floral Cotton Co-Ord Set","brand":"Sanganer Weaves","category":"fashion","subCategory":"Women's Ethnic Wear","tagline":"Breezy contemporary tunic and wide-leg trousers in organic botanical print","description":"Designed for effortless daytime elegance in warm Indian weather. Hand-block printed using natural vegetable pigments on pre-shrunk 100% combed mulmul cotton.","originalPrice":4600,"discountPrice":2799,"discountPercent":39,"rating":4.85,"reviewCount":93,"images":["https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2977.jpg?width=1200","https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2987.jpg?width=1200","https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2980.jpg?width=1200","https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2972.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2977.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2987.jpg?width=1200","colorImages":{"Botanical Ivory & Sage":"https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2977.jpg?width=1200"},"colorHoverImages":{"Botanical Ivory & Sage":"https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2987.jpg?width=1200"},"colorGalleries":{"Botanical Ivory & Sage":["https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2977.jpg?width=1200","https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2987.jpg?width=1200","https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2980.jpg?width=1200","https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2972.jpg?width=1200"]},"badge":"New Season","sizes":["XS","S","M","L","XL"],"colors":[{"name":"Botanical Ivory & Sage","hex":"#84CC16","image":"https://cdn.shopify.com/s/files/1/0105/8881/5418/files/daytoday-2977.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Bagru, Rajasthan","fabricDetails":"100% Organic Combed Cotton","highlights":["Relaxed resort-ready silhouette","Natural azo-free dyes","Concealed deep trouser pockets"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isNewArrival":true,"isBudgetFriendly":false,"sku":"VY-FASH-10","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-fash-11 | VY-FASH-11 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-fash-11',
    'fashion',
    'Kadhua Maroon Silk-Wool Banarasi Ceremonial Dupatta',
    9499,
    18,
    'VY-FASH-11',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-fash-11","name":"Kadhua Maroon Silk-Wool Banarasi Ceremonial Dupatta","brand":"Vyora Heritage Looms","category":"fashion","subCategory":"Women's Ethnic Wear","tagline":"Heirloom bridal odhani woven with intricate shikargah and floral jaal","description":"Drape royal warmth over ivory kurtas, lehengas, or silk suits. Handwoven in a sumptuous silk-by-merino-wool blend with antique gold zari borders.","originalPrice":14500,"discountPrice":9499,"discountPercent":34,"rating":4.94,"reviewCount":59,"images":["https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-1.jpg?width=1200","https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-2.jpg?width=1200","https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-3.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-1.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-2.jpg?width=1200","colorImages":{"Deep Sindoor Maroon":"https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-1.jpg?width=1200"},"colorHoverImages":{"Deep Sindoor Maroon":"https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-2.jpg?width=1200"},"colorGalleries":{"Deep Sindoor Maroon":["https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-1.jpg?width=1200","https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-2.jpg?width=1200","https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-3.jpg?width=1200"]},"badge":"Heirloom Weave","sizes":["2.5m x 1.05m Full Drape"],"colors":[{"name":"Deep Sindoor Maroon","hex":"#7A1438","image":"https://cdn.shopify.com/s/files/1/1224/2138/files/DSWKJMR12144_Maroon_Pure_Silk_by_Wool_Kadwa_Aadha_Meena_Dupatta-1.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Varanasi, Uttar Pradesh","fabricDetails":"Pure Mulberry Silk Warp & Fine Wool Weft","highlights":["Kadhua brocade border","Generous 2.5-meter ceremonial length"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isTrending":true,"isBudgetFriendly":false,"sku":"VY-FASH-11","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-fash-12 | VY-FASH-12 | direct (ARCHIVED) -- Remapped-image duplicate: live "Jodhpur Bandhgala Jacquard Nehru Jacket" (vyo-men-02) already uses this product's primary image
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-fash-12',
    'fashion',
    'Nawab Banarasi Jacquard Nehru Bundi Jacket & Kurta Set',
    6999,
    18,
    'VY-FASH-12',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-fash-12","name":"Nawab Banarasi Jacquard Nehru Bundi Jacket & Kurta Set","brand":"Vyora Heritage Couture","category":"fashion","subCategory":"Men's Ethnic Wear","tagline":"3-piece tailored festive ensemble with woven brocade bundi waistcoat","description":"Command effortless sophistication at sangeets and Diwali soirées. Includes a structured Banarasi jacquard Nehru jacket with antique metal buttons, mid-length kurta, and tailored trousers.","originalPrice":11999,"discountPrice":6999,"discountPercent":42,"rating":4.91,"reviewCount":118,"images":["https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_ea7c258e-e022-407b-8419-eb8028412033.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_197a19fb-a13f-4286-95c8-af754368c7b3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_e8be86d7-4801-4d3c-b532-3212f8037273.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_feef58a4-9abf-4239-b068-a75c56c0dc67.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_ea7c258e-e022-407b-8419-eb8028412033.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_197a19fb-a13f-4286-95c8-af754368c7b3.jpg?width=1200","colorImages":{"Obsidian Black & Gold":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_ea7c258e-e022-407b-8419-eb8028412033.jpg?width=1200"},"colorHoverImages":{"Obsidian Black & Gold":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_197a19fb-a13f-4286-95c8-af754368c7b3.jpg?width=1200"},"colorGalleries":{"Obsidian Black & Gold":["https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_ea7c258e-e022-407b-8419-eb8028412033.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_197a19fb-a13f-4286-95c8-af754368c7b3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_e8be86d7-4801-4d3c-b532-3212f8037273.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_feef58a4-9abf-4239-b068-a75c56c0dc67.jpg?width=1200"]},"badge":"Festive Bestseller","sizes":["38 (S)","40 (M)","42 (L)","44 (XL)","46 (XXL)"],"colors":[{"name":"Obsidian Black & Gold","hex":"#18181B","image":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_ea7c258e-e022-407b-8419-eb8028412033.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Varanasi & Mumbai Tailoring Guild","fabricDetails":"Silk-Blend Jacquard Jacket with Pure Cotton-Silk Kurta","highlights":["Complete 3-piece Bundi jacket set","Welt pocket with built-in silk pocket square"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBestseller":true,"isBudgetFriendly":false,"sku":"VY-FASH-12","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-fash-13 | VY-FASH-13 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-fash-13',
    'fashion',
    'Midnight Resham Threadwork Men’s Festive Kurta Set',
    3799,
    18,
    'VY-FASH-13',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-fash-13","name":"Midnight Resham Threadwork Men’s Festive Kurta Set","brand":"Awadh Wefts","category":"fashion","subCategory":"Men's Ethnic Wear","tagline":"Tone-on-tone geometric resham embroidery with tapered churidar trousers","description":"Understated evening luxury for modern men. Crafted in breathable textured cotton-silk with tonal black threadwork across the chest and cuffs.","originalPrice":6499,"discountPrice":3799,"discountPercent":42,"rating":4.86,"reviewCount":64,"images":["https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-4.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-2.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-1.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-4.jpg?width=1200","colorImages":{"Noir Charcoal":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-1.jpg?width=1200"},"colorHoverImages":{"Noir Charcoal":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-4.jpg?width=1200"},"colorGalleries":{"Noir Charcoal":["https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-4.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-2.jpg?width=1200"]},"sizes":["38 (S)","40 (M)","42 (L)","44 (XL)"],"colors":[{"name":"Noir Charcoal","hex":"#27272A","image":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/ka-1378-t303-1.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Lucknow, Uttar Pradesh","fabricDetails":"Textured Cotton-Silk Blend","highlights":["Breathable all-evening comfort","Includes matching tailored trousers"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isNewArrival":true,"isBudgetFriendly":false,"sku":"VY-FASH-13","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-jewel-05 | VY-JEWEL-05 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-jewel-05',
    'jewellery',
    'Lakshita Antique Gold Kundan & Pearl Chandbali Earrings',
    3699,
    18,
    'VY-JEWEL-05',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-jewel-05","name":"Lakshita Antique Gold Kundan & Pearl Chandbali Earrings","brand":"Vyora Royal Jewels","category":"jewellery","subCategory":"Earrings","tagline":"Crescent moon chandbalis set with kundan stones and ruby-emerald accents","description":"Sculpted crescent chandbalis inspired by royal Deccan silhouettes. Hand-set with uncut kundan stones and fringed with lustrous freshwater pearl clusters.","originalPrice":6200,"discountPrice":3699,"discountPercent":40,"rating":4.93,"reviewCount":114,"images":["https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY_5149910c-28bf-4c6a-8384-37c41d741c55.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY_1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY_5149910c-28bf-4c6a-8384-37c41d741c55.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY_1.jpg?width=1200","colorImages":{"Antique Gold & Ruby":"https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY_5149910c-28bf-4c6a-8384-37c41d741c55.jpg?width=1200"},"colorHoverImages":{"Antique Gold & Ruby":"https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY_1.jpg?width=1200"},"colorGalleries":{"Antique Gold & Ruby":["https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY_5149910c-28bf-4c6a-8384-37c41d741c55.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY_1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY.jpg?width=1200"]},"badge":"Artisan Handset","sizes":["One Size (6.8 cm Drop)"],"colors":[{"name":"Antique Gold & Ruby","hex":"#B45309","image":"https://cdn.shopify.com/s/files/1/0232/5737/files/AEX4095XHY_5149910c-28bf-4c6a-8384-37c41d741c55.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Jaipur, Rajasthan","fabricDetails":"Brass Alloy with 22K Micron Antique Gold Plating","highlights":["Featherweight ear-support chain included","Hypoallergenic nickel-free post"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBestseller":true,"isBudgetFriendly":false,"sku":"VY-JEWEL-05","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-jewel-06 | VY-JEWEL-06 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-jewel-06',
    'jewellery',
    'Ahalya Hallmarked 925 Silver Temple Motif Necklace',
    9899,
    18,
    'VY-JEWEL-06',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-jewel-06","name":"Ahalya Hallmarked 925 Silver Temple Motif Necklace","brand":"Dakshin Heritage","category":"jewellery","subCategory":"Necklace Sets","tagline":"Pure 92.5 sterling silver handcrafted collar with spinal tourmaline beads","description":"Hallmarked 925 sterling silver necklace finished in warm antique gold polish, showcasing finely embossed floral medallions and semi-precious gemstone droplets.","originalPrice":14800,"discountPrice":9899,"discountPercent":33,"rating":4.95,"reviewCount":61,"images":["https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-white-gold-92-5-silver-necklace-183127-1194623738.jpg?width=1200","https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-92-5-silver-necklace-183127-1194623737.jpg?width=1200","https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-white-rodium-92-5-silver-necklace-183127-1194623736.jpg?width=1200","https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-92-5-silver-necklace-183127-1194623735.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-white-gold-92-5-silver-necklace-183127-1194623738.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-92-5-silver-necklace-183127-1194623737.jpg?width=1200","colorImages":{"22K Vermeil Silver":"https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-white-gold-92-5-silver-necklace-183127-1194623738.jpg?width=1200"},"colorHoverImages":{"22K Vermeil Silver":"https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-92-5-silver-necklace-183127-1194623737.jpg?width=1200"},"colorGalleries":{"22K Vermeil Silver":["https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-white-gold-92-5-silver-necklace-183127-1194623738.jpg?width=1200","https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-92-5-silver-necklace-183127-1194623737.jpg?width=1200","https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-white-rodium-92-5-silver-necklace-183127-1194623736.jpg?width=1200","https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-92-5-silver-necklace-183127-1194623735.jpg?width=1200"]},"badge":"BIS 925 Hallmarked","sizes":["Adjustable Chain Link"],"colors":[{"name":"22K Vermeil Silver","hex":"#D4AF37","image":"https://cdn.shopify.com/s/files/1/0796/1959/files/silver-necklace-white-gold-92-5-silver-necklace-183127-1194623738.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Coimbatore & Bengaluru","fabricDetails":"92.5% Pure Sterling Silver","highlights":["Official 925 purity stamp","Tarnish-resistant protective coat"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isNewArrival":true,"isBudgetFriendly":false,"sku":"VY-JEWEL-06","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-jewel-07 | VY-JEWEL-07 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-jewel-07',
    'jewellery',
    'Riptika Bridal Kundan & Seed Pearl Maang Tikka',
    1999,
    18,
    'VY-JEWEL-07',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-jewel-07","name":"Riptika Bridal Kundan & Seed Pearl Maang Tikka","brand":"Vyora Royal Jewels","category":"jewellery","subCategory":"Bridal Headpieces","tagline":"Regal forehead ornament with floral kundan pendant and pearl strings","description":"Complete your bridal or festive ensemble with this finely balanced maang tikka, crafted with secure hair-hook clasp and shimmering uncut foil-backed stones.","originalPrice":3400,"discountPrice":1999,"discountPercent":41,"rating":4.87,"reviewCount":52,"images":["https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC_98d06bda-3b6f-4424-af62-d1ca081ee0f7.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC_995af08f-c115-47be-8cbc-954d563d49d6.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC_98d06bda-3b6f-4424-af62-d1ca081ee0f7.jpg?width=1200","colorImages":{"Champagne Gold & Pearl":"https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC.jpg?width=1200"},"colorHoverImages":{"Champagne Gold & Pearl":"https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC_98d06bda-3b6f-4424-af62-d1ca081ee0f7.jpg?width=1200"},"colorGalleries":{"Champagne Gold & Pearl":["https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC_98d06bda-3b6f-4424-af62-d1ca081ee0f7.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC_995af08f-c115-47be-8cbc-954d563d49d6.jpg?width=1200"]},"sizes":["Universal Fit (14 cm)"],"colors":[{"name":"Champagne Gold & Pearl","hex":"#FDE68A","image":"https://cdn.shopify.com/s/files/1/0232/5737/files/IJNT0388XMC.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Jaipur, Rajasthan","fabricDetails":"22K Gold Plated Jeweller Brass & Cultured Pearls","highlights":["Non-slip secure hook","Lightweight 18-gram comfort build"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBudgetFriendly":true,"sku":"VY-JEWEL-07","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-jewel-08 | VY-JEWEL-08 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-jewel-08',
    'jewellery',
    'Celeste 925 Sterling Silver Solitaire Tennis Bracelet',
    4199,
    18,
    'VY-JEWEL-08',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-jewel-08","name":"Celeste 925 Sterling Silver Solitaire Tennis Bracelet","brand":"Vyora Fine Atelier","category":"jewellery","subCategory":"Bangles & Bracelets","tagline":"Rhodium-plated 925 silver wrist bracelet with AAA cubic zirconia brilliance","description":"Sleek everyday luxury engineered for boardrooms and cocktail evenings alike. Features a smooth box-clasp safety latch and high-refraction solitaire link stones.","originalPrice":6800,"discountPrice":4199,"discountPercent":38,"rating":4.91,"reviewCount":83,"images":["https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSB134_3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSB134_1_fcf8a8b0-7eda-4f04-8557-4934a8fc289a.jpg?width=1200","https://cdn.shopify.com/s/files/1/0267/5746/4247/files/LifetimeWarranty1.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSB134_3.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSB134_1_fcf8a8b0-7eda-4f04-8557-4934a8fc289a.jpg?width=1200","colorImages":{"Platinum Silver":"https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSB134_3.jpg?width=1200"},"colorHoverImages":{"Platinum Silver":"https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSB134_1_fcf8a8b0-7eda-4f04-8557-4934a8fc289a.jpg?width=1200"},"colorGalleries":{"Platinum Silver":["https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSB134_3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSB134_1_fcf8a8b0-7eda-4f04-8557-4934a8fc289a.jpg?width=1200","https://cdn.shopify.com/s/files/1/0267/5746/4247/files/LifetimeWarranty1.jpg?width=1200"]},"badge":"925 Pure Silver","sizes":["6.5 Inch + 1 Inch Extender"],"colors":[{"name":"Platinum Silver","hex":"#E2E8F0","image":"https://cdn.shopify.com/s/files/1/0267/5746/4247/files/SSB134_3.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Surat & Mumbai","fabricDetails":"925 Sterling Silver with Platinum Rhodium Finish","highlights":["Includes authenticity certificate","Water & sweat tarnish shield"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isTrending":true,"isBudgetFriendly":false,"sku":"VY-JEWEL-08","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-jewel-09 | VY-JEWEL-09 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-jewel-09',
    'jewellery',
    'Vijaya Nakshi Kemp Temple Long Haram Necklace Set',
    10499,
    18,
    'VY-JEWEL-09',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-jewel-09","name":"Vijaya Nakshi Kemp Temple Long Haram Necklace Set","brand":"Dakshin Heritage","category":"jewellery","subCategory":"Necklace Sets","tagline":"Heirloom South Indian bridal haram with matching jhumka earrings","description":"A breathtaking temple heirloom deeply sculpted with peacock and lotus iconography, accented with cabochon kemp rubies and emeralds for Kanjeevaram and Banarasi sarees.","originalPrice":16500,"discountPrice":10499,"discountPercent":36,"rating":4.97,"reviewCount":79,"images":["https://cdn.shopify.com/s/files/1/0232/5737/files/3O9A9436copycopy_5dd6b15e-597b-4190-9c86-c4c300f88aa3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/UntitledSession8206.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/ANL1585X.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/3O9A9437copycopy.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0232/5737/files/3O9A9436copycopy_5dd6b15e-597b-4190-9c86-c4c300f88aa3.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0232/5737/files/UntitledSession8206.jpg?width=1200","colorImages":{"Matte Temple Gold & Kemp Ruby":"https://cdn.shopify.com/s/files/1/0232/5737/files/3O9A9436copycopy_5dd6b15e-597b-4190-9c86-c4c300f88aa3.jpg?width=1200"},"colorHoverImages":{"Matte Temple Gold & Kemp Ruby":"https://cdn.shopify.com/s/files/1/0232/5737/files/UntitledSession8206.jpg?width=1200"},"colorGalleries":{"Matte Temple Gold & Kemp Ruby":["https://cdn.shopify.com/s/files/1/0232/5737/files/3O9A9436copycopy_5dd6b15e-597b-4190-9c86-c4c300f88aa3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/UntitledSession8206.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/ANL1585X.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/3O9A9437copycopy.jpg?width=1200"]},"badge":"Bridal Heirloom","sizes":["24-Inch Long Haram + Jhumkas"],"colors":[{"name":"Matte Temple Gold & Kemp Ruby","hex":"#991B1B","image":"https://cdn.shopify.com/s/files/1/0232/5737/files/3O9A9436copycopy_5dd6b15e-597b-4190-9c86-c4c300f88aa3.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Thanjavur & Madurai","fabricDetails":"Hand-Chiseled Copper-Brass with 24K Matte Gold Dip","highlights":["Includes matching temple jhumkas","Velvet heirloom storage box"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBudgetFriendly":false,"featured":true,"sku":"VY-JEWEL-09","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-beauty-05 | VY-BEAUTY-05 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-beauty-05',
    'beauty',
    'Aloe Vera & Kashmiri Saffron Hydrating Gel with Kumkumadi (100g)',
    1299,
    18,
    'VY-BEAUTY-05',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-beauty-05","name":"Aloe Vera & Kashmiri Saffron Hydrating Gel with Kumkumadi (100g)","brand":"Vaidya Pure Ayurveda","category":"beauty","subCategory":"Skincare","tagline":"Weightless soothing gel creme for glass-skin hydration and sun recovery","description":"Blends freshly Cold-pressed Aloe Barbadensis pulp with pure Kashmiri saffron and Kumkumadi oil drops for non-greasy daytime radiance in humid Indian climates.","originalPrice":1850,"discountPrice":1299,"discountPercent":30,"rating":4.92,"reviewCount":214,"images":["https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_Saffron_Gel_with_Hyal_Acid_100g.5.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_Saffron_Gel_with_hyaluronic_acid_100g.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_SaffronGelwithHyalAcid50g.3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/aloe_with_hyaluronic_acid_50gm.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_Saffron_Gel_with_Hyal_Acid_100g.5.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_Saffron_Gel_with_hyaluronic_acid_100g.jpg?width=1200","colorImages":{"Saffron Gold Gel":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_Saffron_Gel_with_Hyal_Acid_100g.5.jpg?width=1200"},"colorHoverImages":{"Saffron Gold Gel":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_Saffron_Gel_with_hyaluronic_acid_100g.jpg?width=1200"},"colorGalleries":{"Saffron Gold Gel":["https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_Saffron_Gel_with_Hyal_Acid_100g.5.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_Saffron_Gel_with_hyaluronic_acid_100g.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_SaffronGelwithHyalAcid50g.3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/aloe_with_hyaluronic_acid_50gm.jpg?width=1200"]},"badge":"Ayush Certified","sizes":["100g Frosted Glass Jar"],"colors":[{"name":"Saffron Gold Gel","hex":"#F59E0B","image":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Aloevera_Saffron_Gel_with_Hyal_Acid_100g.5.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Palakkad, Kerala","highlights":["100% paraben & silicone free","Doubles as sleeping mask & primer"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBestseller":true,"isBudgetFriendly":true,"sku":"VY-BEAUTY-05","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-beauty-06 | VY-BEAUTY-06 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-beauty-06',
    'beauty',
    'Nalpamaradi Four-Ficus Bridal Skin Brightening Tailam (200ml)',
    1699,
    18,
    'VY-BEAUTY-06',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-beauty-06","name":"Nalpamaradi Four-Ficus Bridal Skin Brightening Tailam (200ml)","brand":"Vaidya Pure Ayurveda","category":"beauty","subCategory":"Skincare","tagline":"Classical Ayurvedic pre-bath detanning and glow oil with vetiver & turmeric","description":"Steeped with wild turmeric, vetiver roots, Indian gooseberry, and four sacred ficus barks in virgin sesame oil to visibly even skin tone and restore velvet softness.","originalPrice":2400,"discountPrice":1699,"discountPercent":29,"rating":4.88,"reviewCount":136,"images":["https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_Nalpamaradi_Tailam_1_3bfa28f5-b34f-4a32-b6ec-97bf14785a52.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_Nalpamaradi_Tailam_1_107d9a87-6acf-4bab-a97c-5dd655c23a07.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/nalpamaradi_tailam_75ml.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_Nalpamaradi_Tailam_2_6037737e-8fbd-486a-b2ff-c8fef7b0bca5.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_Nalpamaradi_Tailam_1_3bfa28f5-b34f-4a32-b6ec-97bf14785a52.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_Nalpamaradi_Tailam_1_107d9a87-6acf-4bab-a97c-5dd655c23a07.jpg?width=1200","colorImages":{"Botanical Amber":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_Nalpamaradi_Tailam_1_3bfa28f5-b34f-4a32-b6ec-97bf14785a52.jpg?width=1200"},"colorHoverImages":{"Botanical Amber":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_Nalpamaradi_Tailam_1_107d9a87-6acf-4bab-a97c-5dd655c23a07.jpg?width=1200"},"colorGalleries":{"Botanical Amber":["https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_Nalpamaradi_Tailam_1_3bfa28f5-b34f-4a32-b6ec-97bf14785a52.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_Nalpamaradi_Tailam_1_107d9a87-6acf-4bab-a97c-5dd655c23a07.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/nalpamaradi_tailam_75ml.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_Nalpamaradi_Tailam_2_6037737e-8fbd-486a-b2ff-c8fef7b0bca5.jpg?width=1200"]},"sizes":["200ml Bottle"],"colors":[{"name":"Botanical Amber","hex":"#B45309","image":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_Nalpamaradi_Tailam_1_3bfa28f5-b34f-4a32-b6ec-97bf14785a52.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Kottakkal, Kerala","highlights":["Traditional bridal haldi glow ritual","100% vegan botanical cold infusion"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isNewArrival":true,"isBudgetFriendly":true,"sku":"VY-BEAUTY-06","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-beauty-07 | VY-BEAUTY-07 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-beauty-07',
    'beauty',
    'Pure A2 Ghee & 24K Gold Leaf Deep Nourishing Body Butter (200g)',
    1499,
    18,
    'VY-BEAUTY-07',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-beauty-07","name":"Pure A2 Ghee & 24K Gold Leaf Deep Nourishing Body Butter (200g)","brand":"Vaidya Pure Beauty","category":"beauty","subCategory":"Body & Fragrance","tagline":"Whipped shea, kokum butter, and 100-times-washed Shata Dhauta Ghrita","description":"Delivers 48-hour plush moisture barrier repair scented with delicate Mysore sandalwood and neroli blossoms.","originalPrice":2199,"discountPrice":1499,"discountPercent":32,"rating":4.9,"reviewCount":98,"images":["https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_d27d4241-962d-4636-9644-e794fa031528.webp?width=1200","https://cdn.shopify.com/s/files/1/0232/1317/8957/files/2_f80bb94b-b6aa-42b4-99df-0739b468ff9d.webp?width=1200","https://cdn.shopify.com/s/files/1/0232/1317/8957/files/3_efa1a39c-33e0-45c4-ab17-badd43d98d40.webp?width=1200","https://cdn.shopify.com/s/files/1/0232/1317/8957/files/4_81698db2-14b4-4a71-b309-81a838c6b9ad.webp?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_d27d4241-962d-4636-9644-e794fa031528.webp?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0232/1317/8957/files/2_f80bb94b-b6aa-42b4-99df-0739b468ff9d.webp?width=1200","colorImages":{"Ivory Gold":"https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_d27d4241-962d-4636-9644-e794fa031528.webp?width=1200"},"colorHoverImages":{"Ivory Gold":"https://cdn.shopify.com/s/files/1/0232/1317/8957/files/2_f80bb94b-b6aa-42b4-99df-0739b468ff9d.webp?width=1200"},"colorGalleries":{"Ivory Gold":["https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_d27d4241-962d-4636-9644-e794fa031528.webp?width=1200","https://cdn.shopify.com/s/files/1/0232/1317/8957/files/2_f80bb94b-b6aa-42b4-99df-0739b468ff9d.webp?width=1200","https://cdn.shopify.com/s/files/1/0232/1317/8957/files/3_efa1a39c-33e0-45c4-ab17-badd43d98d40.webp?width=1200","https://cdn.shopify.com/s/files/1/0232/1317/8957/files/4_81698db2-14b4-4a71-b309-81a838c6b9ad.webp?width=1200"]},"badge":"24K Gold Leaf","sizes":["200g Jar"],"colors":[{"name":"Ivory Gold","hex":"#FEF3C7","image":"https://cdn.shopify.com/s/files/1/0232/1317/8957/files/1_d27d4241-962d-4636-9644-e794fa031528.webp?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Dehradun, Uttarakhand","highlights":["Non-sticky fast absorption","Enriched with Kokum & Almond butter"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBudgetFriendly":true,"sku":"VY-BEAUTY-07","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-beauty-08 | VY-BEAUTY-08 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-beauty-08',
    'beauty',
    'Bhringraj, Amla & Hibiscus Intensive Hair Vitality Tailam (200ml)',
    1199,
    18,
    'VY-BEAUTY-08',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-beauty-08","name":"Bhringraj, Amla & Hibiscus Intensive Hair Vitality Tailam (200ml)","brand":"Vaidya Pure Ayurveda","category":"beauty","subCategory":"Haircare","tagline":"Slow-cooked in brass vessels over 18 hours to fortify roots and lustre","description":"Formulated with fresh organic Bhringraj leaves, cold-pressed Virgin Coconut oil, Brahmi, and Red Hibiscus petals to reduce hairfall and nourish dry scalps.","originalPrice":1750,"discountPrice":1199,"discountPercent":31,"rating":4.91,"reviewCount":189,"images":["https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_ANTIHAIR_FALL_OIL_1_cb0376f8-4e93-4023-9a65-19ac5fa749a8.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/anti_hairfall_oil_150ml.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_ANTIHAIR_FALL_OIL_1_jpg_6406e228-02ca-45d6-aae0-cccf639bc9a4.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/anti_hairfall_oil_75ml.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_ANTIHAIR_FALL_OIL_1_cb0376f8-4e93-4023-9a65-19ac5fa749a8.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/anti_hairfall_oil_150ml.jpg?width=1200","colorImages":{"Herbal Emerald":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_ANTIHAIR_FALL_OIL_1_cb0376f8-4e93-4023-9a65-19ac5fa749a8.jpg?width=1200"},"colorHoverImages":{"Herbal Emerald":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/anti_hairfall_oil_150ml.jpg?width=1200"},"colorGalleries":{"Herbal Emerald":["https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_ANTIHAIR_FALL_OIL_1_cb0376f8-4e93-4023-9a65-19ac5fa749a8.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/anti_hairfall_oil_150ml.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_ANTIHAIR_FALL_OIL_1_jpg_6406e228-02ca-45d6-aae0-cccf639bc9a4.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/anti_hairfall_oil_75ml.jpg?width=1200"]},"sizes":["200ml Apothecary Bottle"],"colors":[{"name":"Herbal Emerald","hex":"#065F46","image":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_ANTIHAIR_FALL_OIL_1_cb0376f8-4e93-4023-9a65-19ac5fa749a8.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Thrissur, Kerala","highlights":["Zero mineral oil or synthetic dye","Includes precision root applicator"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBudgetFriendly":true,"sku":"VY-BEAUTY-08","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-beauty-09 | VY-BEAUTY-09 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-beauty-09',
    'beauty',
    'Mitti First Rain & Baked Earth Artisanal Kannauj Attar (15ml)',
    2450,
    18,
    'VY-BEAUTY-09',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-beauty-09","name":"Mitti First Rain & Baked Earth Artisanal Kannauj Attar (15ml)","brand":"Sugandhi Kannauj","category":"beauty","subCategory":"Luxury Fragrance","tagline":"Alcohol-free botanical perfume capturing petrichor monsoon rain on parched earth","description":"Hydro-distilled from sun-baked Ganges clay discs into pure Mysore sandalwood oil base—an iconic 400-year-old GI-recognized fragrance craft of Kannauj.","originalPrice":3600,"discountPrice":2450,"discountPercent":32,"rating":4.97,"reviewCount":164,"images":["https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681552.webp?width=1200","https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681553.webp?width=1200","https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681554.jpg?width=1200","https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681562.png?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681552.webp?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681553.webp?width=1200","colorImages":{"Petrichor Gold":"https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681552.webp?width=1200"},"colorHoverImages":{"Petrichor Gold":"https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681553.webp?width=1200"},"colorGalleries":{"Petrichor Gold":["https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681552.webp?width=1200","https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681553.webp?width=1200","https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681554.jpg?width=1200","https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681562.png?width=1200"]},"badge":"Kannauj Heritage","sizes":["15ml Crystal Roll-On & Dipstick"],"colors":[{"name":"Petrichor Gold","hex":"#92400E","image":"https://cdn.shopify.com/s/files/1/1036/0119/files/attar-first-rain-attar-1224681552.webp?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Kannauj, Uttar Pradesh","highlights":["0% alcohol pure oil concentration","Unisex skin-warming petrichor notes"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isTrending":true,"isBudgetFriendly":true,"sku":"VY-BEAUTY-09","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-elec-05 | VY-ELEC-05 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-elec-05',
    'electronics',
    'Uplift Crafted Bamboo & Aluminium Bookshelf Stereo Speakers',
    17999,
    18,
    'VY-ELEC-05',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-elec-05","name":"Uplift Crafted Bamboo & Aluminium Bookshelf Stereo Speakers","brand":"Vyora Sound Atelier","category":"electronics","subCategory":"Audio & Speakers","tagline":"Matched stereo pair with solid bamboo baffles and Bluetooth 5.3 optical input","description":"Studio-grade stereo separation engineered in sustainable FSC-certified bamboo cabinets with woven acoustic grille cloth and dedicated bass/treble analog dials.","originalPrice":24999,"discountPrice":17999,"discountPercent":28,"rating":4.94,"reviewCount":58,"images":["https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_01.png?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_02.png?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_03.png?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/aqx3suiwh2ajg11wb18wgkm9lu40qhvh__03399.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_01.png?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_02.png?width=1200","colorImages":{"Natural Bamboo & Charcoal":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_01.png?width=1200"},"colorHoverImages":{"Natural Bamboo & Charcoal":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_02.png?width=1200"},"colorGalleries":{"Natural Bamboo & Charcoal":["https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_01.png?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_02.png?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_03.png?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/aqx3suiwh2ajg11wb18wgkm9lu40qhvh__03399.jpg?width=1200"]},"badge":"Audiophile Stereo","sizes":["60W Stereo Bookshelf Pair"],"colors":[{"name":"Natural Bamboo & Charcoal","hex":"#27272A","image":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA027-SB_HR_Product_01.png?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Acoustic Labs, Bengaluru","highlights":["Bluetooth 5.3 + RCA + Aux inputs","Warm audiophile wooden cabinet resonance"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isNewArrival":true,"isBudgetFriendly":false,"sku":"VY-ELEC-05","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-elec-06 | VY-ELEC-06 | direct (ARCHIVED) -- Overlaps existing Hybrid ANC Headphones in electronics
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-elec-06',
    'electronics',
    'Rebel Over-Ear Hybrid ANC Wireless Studio Headphones',
    7499,
    18,
    'VY-ELEC-06',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-elec-06","name":"Rebel Over-Ear Hybrid ANC Wireless Studio Headphones","brand":"Vyora Sound","category":"electronics","subCategory":"Earbuds & Headphones","tagline":"40mm Hi-Res drivers, plush memory-foam earcups, and 50-hour ANC battery","description":"Immerse in concert-hall clarity whether flying across cities or working from quiet studies. Features wood-accented earcups, multipoint dual-device pairing, and USB-C rapid charge.","originalPrice":11999,"discountPrice":7499,"discountPercent":38,"rating":4.9,"reviewCount":132,"images":["https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_01_f3c225e4-d072-4454-bb7f-0faa3b3723a5.jpg?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_02_29e9f65b-6f52-489b-a092-c682216c429e.jpg?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_03_9741653a-d0e9-451b-984a-cd0f9505e907.jpg?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_04_4fce4043-d447-421d-9e0a-b1037f5eeeda.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_01_f3c225e4-d072-4454-bb7f-0faa3b3723a5.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_02_29e9f65b-6f52-489b-a092-c682216c429e.jpg?width=1200","colorImages":{"Obsidian & Walnut Trim":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_01_f3c225e4-d072-4454-bb7f-0faa3b3723a5.jpg?width=1200"},"colorHoverImages":{"Obsidian & Walnut Trim":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_02_29e9f65b-6f52-489b-a092-c682216c429e.jpg?width=1200"},"colorGalleries":{"Obsidian & Walnut Trim":["https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_01_f3c225e4-d072-4454-bb7f-0faa3b3723a5.jpg?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_02_29e9f65b-6f52-489b-a092-c682216c429e.jpg?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_03_9741653a-d0e9-451b-984a-cd0f9505e907.jpg?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_04_4fce4043-d447-421d-9e0a-b1037f5eeeda.jpg?width=1200"]},"badge":"50H Battery ANC","sizes":["Adjustable Over-Ear + Travel Case"],"colors":[{"name":"Obsidian & Walnut Trim","hex":"#1C1917","image":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JH152-CE_WEB_Features_01_f3c225e4-d072-4454-bb7f-0faa3b3723a5.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Bengaluru Design Studio","highlights":["Hybrid Active Noise Cancellation + Transparency mode","Foldable metal headband"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBestseller":true,"isBudgetFriendly":false,"sku":"VY-ELEC-06","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-elec-07 | VY-ELEC-07 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-elec-07',
    'electronics',
    'Stir-It-Up Solid Bamboo Belt-Drive Bluetooth Vinyl Turntable',
    21999,
    18,
    'VY-ELEC-07',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-elec-07","name":"Stir-It-Up Solid Bamboo Belt-Drive Bluetooth Vinyl Turntable","brand":"Vyora Sound Atelier","category":"electronics","subCategory":"Audio & Speakers","tagline":"Audio-Technica replaceable stylus, solid alloy platter, and wireless streaming","description":"Rediscover classic vinyl warmth on a sculpted solid bamboo plinth. Pairs wirelessly with any Bluetooth speaker or connects directly to hi-fi amplifiers via built-in pre-amp.","originalPrice":29999,"discountPrice":21999,"discountPercent":27,"rating":4.97,"reviewCount":47,"images":["https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Marley_StirItUpWireless-GT2XL_1000x1000__75063__75648__98344.png?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_1__52694__21963__02148.jpg?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Stir-It-Up-Wireless---Social-__88642__09354__78202.jpg?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Stir-It-Up-Wireless--Get-Together-2XL__42270__31484__40207.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Marley_StirItUpWireless-GT2XL_1000x1000__75063__75648__98344.png?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_1__52694__21963__02148.jpg?width=1200","colorImages":{"Honey Bamboo & Gunmetal":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Marley_StirItUpWireless-GT2XL_1000x1000__75063__75648__98344.png?width=1200"},"colorHoverImages":{"Honey Bamboo & Gunmetal":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_1__52694__21963__02148.jpg?width=1200"},"colorGalleries":{"Honey Bamboo & Gunmetal":["https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Marley_StirItUpWireless-GT2XL_1000x1000__75063__75648__98344.png?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_1__52694__21963__02148.jpg?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Stir-It-Up-Wireless---Social-__88642__09354__78202.jpg?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Stir-It-Up-Wireless--Get-Together-2XL__42270__31484__40207.jpg?width=1200"]},"badge":"Collector Edition","sizes":["33/45 RPM Belt-Drive"],"colors":[{"name":"Honey Bamboo & Gunmetal","hex":"#B45309","image":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Marley_StirItUpWireless-GT2XL_1000x1000__75063__75648__98344.png?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Acoustic Labs, Bengaluru","highlights":["Genuine Audio-Technica MM cartridge","Built-in switchable phono pre-amp"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBudgetFriendly":false,"featured":true,"model3dUrl":"/models/turntable-record-player.glb","sku":"VY-ELEC-07","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-elec-08 | VY-ELEC-08 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-elec-08',
    'electronics',
    'PowerVault Qi2 10000mAh Magnetic Wireless MagSafe Powerbank',
    2699,
    18,
    'VY-ELEC-08',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-elec-08","name":"PowerVault Qi2 10000mAh Magnetic Wireless MagSafe Powerbank","brand":"Vyora Gear","category":"electronics","subCategory":"Chargers & Accessories","tagline":"Pocket-slim 15W Qi2 magnetic snap charger with integrated aluminum kickstand","description":"Effortless cable-free power for travel and long festive celebrations. Snaps magnetically onto MagSafe phones while supporting 22.5W bi-directional USB-C PD fast charging.","originalPrice":4499,"discountPrice":2699,"discountPercent":40,"rating":4.86,"reviewCount":149,"images":["https://cdn.shopify.com/s/files/1/0997/6284/files/Image_20260704_114013_842-removebg-preview.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/Image_20260704_114013_928-removebg-preview.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/Frame_163_result.webp?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/Frame_162_result.webp?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0997/6284/files/Image_20260704_114013_842-removebg-preview.png?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0997/6284/files/Image_20260704_114013_928-removebg-preview.png?width=1200","colorImages":{"champagne Titanium":"https://cdn.shopify.com/s/files/1/0997/6284/files/Image_20260704_114013_842-removebg-preview.png?width=1200"},"colorHoverImages":{"champagne Titanium":"https://cdn.shopify.com/s/files/1/0997/6284/files/Image_20260704_114013_928-removebg-preview.png?width=1200"},"colorGalleries":{"champagne Titanium":["https://cdn.shopify.com/s/files/1/0997/6284/files/Image_20260704_114013_842-removebg-preview.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/Image_20260704_114013_928-removebg-preview.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/Frame_163_result.webp?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/Frame_162_result.webp?width=1200"]},"badge":"Qi2 Certified","sizes":["10,000 mAh Flight-Safe"],"colors":[{"name":"champagne Titanium","hex":"#A8A29E","image":"https://cdn.shopify.com/s/files/1/0997/6284/files/Image_20260704_114013_842-removebg-preview.png?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Pune & Bengaluru Tech Hub","highlights":["Built-in fold-out viewing stand","Digital LED battery percentage indicator"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isTrending":true,"isBudgetFriendly":false,"sku":"VY-ELEC-08","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-elec-09 | VY-ELEC-09 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-elec-09',
    'electronics',
    'Endeavour Pro Rugged Titanium-Bezel AMOLED GPS Smartwatch',
    5999,
    18,
    'VY-ELEC-09',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-elec-09","name":"Endeavour Pro Rugged Titanium-Bezel AMOLED GPS Smartwatch","brand":"Vyora Tech Luxe","category":"electronics","subCategory":"Smartwatches","tagline":"Dual-band GPS, compass altimeter, 5ATM water resistance, and 14-day battery","description":"Built for Sahyadri treks and executive boardrooms alike. High-brightness 1000-nit AMOLED sapphire-coated glass with comprehensive heart-rate, HRV, and sleep analytics.","originalPrice":9999,"discountPrice":5999,"discountPercent":40,"rating":4.91,"reviewCount":86,"images":["https://cdn.shopify.com/s/files/1/0997/6284/files/2_341f92d3-2df9-479b-b738-4935fead73ec.webp?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/Artboard_2_result_2.webp?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/Artboard_1_2_result_1.webp?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/Artboard_2_2_result_1.webp?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0997/6284/files/2_341f92d3-2df9-479b-b738-4935fead73ec.webp?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0997/6284/files/Artboard_2_result_2.webp?width=1200","colorImages":{"Graphite Slate":"https://cdn.shopify.com/s/files/1/0997/6284/files/2_341f92d3-2df9-479b-b738-4935fead73ec.webp?width=1200"},"colorHoverImages":{"Graphite Slate":"https://cdn.shopify.com/s/files/1/0997/6284/files/Artboard_2_result_2.webp?width=1200"},"colorGalleries":{"Graphite Slate":["https://cdn.shopify.com/s/files/1/0997/6284/files/2_341f92d3-2df9-479b-b738-4935fead73ec.webp?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/Artboard_2_result_2.webp?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/Artboard_1_2_result_1.webp?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/files/Artboard_2_2_result_1.webp?width=1200"]},"badge":"Built-In GPS","sizes":["47mm Titanium Alloy Case"],"colors":[{"name":"Graphite Slate","hex":"#334155","image":"https://cdn.shopify.com/s/files/1/0997/6284/files/2_341f92d3-2df9-479b-b738-4935fead73ec.webp?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Bengaluru Tech Park","highlights":["5ATM swimproof engineering","Bluetooth calling + SOS beacon"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isNewArrival":true,"isBudgetFriendly":false,"sku":"VY-ELEC-09","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-home-05 | VY-HOME-05 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-home-05',
    'home',
    'Shankh 5-Wick Hand-Etched Solid Brass Aarti & Festive Diya',
    2150,
    18,
    'VY-HOME-05',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-home-05","name":"Shankh 5-Wick Hand-Etched Solid Brass Aarti & Festive Diya","brand":"Hastakala Guild","category":"home","subCategory":"Home Decor & Accents","tagline":"755-gram heirloom solid peetal oil lamp carved with auspicious conch motif","description":"Sand-cast and hand-chiseled by master brass artisans of Moradabad. Casts a radiant five-flame golden glow across puja altars and festive living spaces.","originalPrice":3400,"discountPrice":2150,"discountPercent":37,"rating":4.95,"reviewCount":141,"images":["https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_A.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_E.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_C.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_D.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_A.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_E.jpg?width=1200","colorImages":{"Antique Brass":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_A.jpg?width=1200"},"colorHoverImages":{"Antique Brass":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_E.jpg?width=1200"},"colorGalleries":{"Antique Brass":["https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_A.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_E.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_C.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_D.jpg?width=1200"]},"badge":"Pure Solid Brass","sizes":["9.5 Inch Height (755g)"],"colors":[{"name":"Antique Brass","hex":"#D4AF37","image":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-008-334_A.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Moradabad, Uttar Pradesh","highlights":["Heavyweight 755g solid virgin brass","Heat-insulated sculpted pedestal"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBestseller":true,"isBudgetFriendly":true,"sku":"VY-HOME-05","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-home-06 | VY-HOME-06 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-home-06',
    'home',
    'Warli Hand-Painted Terracotta Chai Kulhads & Sheesham Tray Set',
    1399,
    18,
    'VY-HOME-06',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-home-06","name":"Warli Hand-Painted Terracotta Chai Kulhads & Sheesham Tray Set","brand":"Saharanpur Craft","category":"home","subCategory":"Tableware & Dining","tagline":"Set of 4 glazed earthen kulhad cups with folk Warli art","description":"Elevate your evening masala chai ritual with kiln-fired terracotta kulhads hand-painted by Maharashtra tribal Warli artists. Food-safe lead-free inner glaze.","originalPrice":2200,"discountPrice":1399,"discountPercent":36,"rating":4.88,"reviewCount":97,"images":["https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-005-325_a_db6e51b1-a9bb-4935-9b4f-d1bfc3239162.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-005-325_B_5ef40b09-5493-48a3-8173-ab1b3bbf7c1b.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-005-325_C_cbec348e-a469-47f9-a3bb-aba604ce9ad0.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-005-325_D_63868b7a-ae3f-45aa-b3a8-ada4d5104ac1.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-005-325_a_db6e51b1-a9bb-4935-9b4f-d1bfc3239162.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-005-325_B_5ef40b09-5493-48a3-8173-ab1b3bbf7c1b.jpg?width=1200","colorImages":{"Earthen Terracotta":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-005-325_a_db6e51b1-a9bb-4935-9b4f-d1bfc3239162.jpg?width=1200"},"colorHoverImages":{"Earthen Terracotta":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-005-325_B_5ef40b09-5493-48a3-8173-ab1b3bbf7c1b.jpg?width=1200"},"colorGalleries":{"Earthen Terracotta":["https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-005-325_a_db6e51b1-a9bb-4935-9b4f-d1bfc3239162.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-005-325_B_5ef40b09-5493-48a3-8173-ab1b3bbf7c1b.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-005-325_C_cbec348e-a469-47f9-a3bb-aba604ce9ad0.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-005-325_D_63868b7a-ae3f-45aa-b3a8-ada4d5104ac1.jpg?width=1200"]},"badge":"Maharashtra Craft","sizes":["Set of 4 Cups (180ml each)"],"colors":[{"name":"Earthen Terracotta","hex":"#C2410C","image":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-005-325_a_db6e51b1-a9bb-4935-9b4f-d1bfc3239162.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Palghar, Maharashtra & Khurja","highlights":["Authentic Warli tribal brushwork","Lead-free food-safe interior glaze"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBudgetFriendly":true,"sku":"VY-HOME-06","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-home-07 | VY-HOME-07 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-home-07',
    'home',
    'Sanganeri Indigo Block-Print 300TC King Cotton Bedsheet Set',
    2399,
    18,
    'VY-HOME-07',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-home-07","name":"Sanganeri Indigo Block-Print 300TC King Cotton Bedsheet Set","brand":"Sanganer Weaves","category":"home","subCategory":"Bedsheets & Blankets","tagline":"108 x 108 inch super-king pure cotton bedsheet with 2 quilted pillow covers","description":"Generously sized to tuck effortlessly under thick luxury mattresses. Hand-stamped in soothing botanical indigo motifs that stay vibrant wash after wash.","originalPrice":3999,"discountPrice":2399,"discountPercent":40,"rating":4.92,"reviewCount":176,"images":["https://cdn.shopify.com/s/files/1/0700/2986/9296/files/12-3708028912176960_l.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/kbs11113-3428616820511770_l.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/kbs11115-3428616987516406_l.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/kbs11114-3428616633572450_l.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/12-3708028912176960_l.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/kbs11113-3428616820511770_l.jpg?width=1200","colorImages":{"Dabu Indigo Blue":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/12-3708028912176960_l.jpg?width=1200"},"colorHoverImages":{"Dabu Indigo Blue":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/kbs11113-3428616820511770_l.jpg?width=1200"},"colorGalleries":{"Dabu Indigo Blue":["https://cdn.shopify.com/s/files/1/0700/2986/9296/files/12-3708028912176960_l.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/kbs11113-3428616820511770_l.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/kbs11115-3428616987516406_l.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/kbs11114-3428616633572450_l.jpg?width=1200"]},"badge":"300 Thread Count","sizes":["King (108 x 108 in) + 2 Pillow Covers"],"colors":[{"name":"Dabu Indigo Blue","hex":"#1E3A8A","image":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/12-3708028912176960_l.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Sanganer, Jaipur","highlights":["100% breathable long-staple cotton","Colorfast natural indigo pigment"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBestseller":true,"isBudgetFriendly":true,"sku":"VY-HOME-07","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-home-08 | VY-HOME-08 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-home-08',
    'home',
    'Artisanal Mouth-Blown Glass & Brass Bedside Water Carafe Set',
    1699,
    18,
    'VY-HOME-08',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-home-08","name":"Artisanal Mouth-Blown Glass & Brass Bedside Water Carafe Set","brand":"Vyora Living","category":"home","subCategory":"Tableware & Dining","tagline":"Ribbed crystal-clear carafe with matching tumbler lid for bedside & study","description":"Minimalist Indian modern design where the matching drinking tumbler nests seamlessly atop the carafe neck to keep water pure overnight.","originalPrice":2600,"discountPrice":1699,"discountPercent":35,"rating":4.87,"reviewCount":63,"images":["https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_00_1b21bd81-1340-4b83-bb9a-9cd1c18033d8.webp?width=1200","https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_01_c664524d-56ac-4ecd-9834-4db0b65f67e5.webp?width=1200","https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_02_981a377d-b264-4b61-aa48-20ef969d73fa.webp?width=1200","https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_03.webp?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_00_1b21bd81-1340-4b83-bb9a-9cd1c18033d8.webp?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_01_c664524d-56ac-4ecd-9834-4db0b65f67e5.webp?width=1200","colorImages":{"Smoky Amber Clear":"https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_00_1b21bd81-1340-4b83-bb9a-9cd1c18033d8.webp?width=1200"},"colorHoverImages":{"Smoky Amber Clear":"https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_01_c664524d-56ac-4ecd-9834-4db0b65f67e5.webp?width=1200"},"colorGalleries":{"Smoky Amber Clear":["https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_00_1b21bd81-1340-4b83-bb9a-9cd1c18033d8.webp?width=1200","https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_01_c664524d-56ac-4ecd-9834-4db0b65f67e5.webp?width=1200","https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_02_981a377d-b264-4b61-aa48-20ef969d73fa.webp?width=1200","https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_03.webp?width=1200"]},"sizes":["950 ml Carafe + 250 ml Tumbler"],"colors":[{"name":"Smoky Amber Clear","hex":"#D6D3D1","image":"https://cdn.shopify.com/s/files/1/0831/2556/7787/files/GSTEA3284_00_1b21bd81-1340-4b83-bb9a-9cd1c18033d8.webp?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Firozabad Glass Studio","highlights":["Lead-free borosilicate glass","Space-saving interlocking tumbler lid"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isNewArrival":true,"isBudgetFriendly":true,"sku":"VY-HOME-08","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-home-09 | VY-HOME-09 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-home-09',
    'home',
    'Handwoven Cotton Cord & Wrought Iron Hanging Pendant Lantern',
    2999,
    18,
    'VY-HOME-09',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-home-09","name":"Handwoven Cotton Cord & Wrought Iron Hanging Pendant Lantern","brand":"Saharanpur Craft","category":"home","subCategory":"Lamps & Lighting","tagline":"Conical architectural pendant lamp casting warm woven light patterns","description":"Hand-knotted natural unbleached cotton rope wrapped around a powder-coated iron frame—ideal above dining tables, reading nooks, and covered Pune balconies.","originalPrice":4800,"discountPrice":2999,"discountPercent":38,"rating":4.9,"reviewCount":54,"images":["https://cdn.shopify.com/s/files/1/0030/9759/1872/products/cotton-paradise-handwoven-conical-hanging-pendant-lamp-in-cotton-rope-_-iron-14-inch-el-003-279_1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-279_B.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-279_C.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-279_D.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/cotton-paradise-handwoven-conical-hanging-pendant-lamp-in-cotton-rope-_-iron-14-inch-el-003-279_1.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-279_B.jpg?width=1200","colorImages":{"Raw Ecru & Matte Brass":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/cotton-paradise-handwoven-conical-hanging-pendant-lamp-in-cotton-rope-_-iron-14-inch-el-003-279_1.jpg?width=1200"},"colorHoverImages":{"Raw Ecru & Matte Brass":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-279_B.jpg?width=1200"},"colorGalleries":{"Raw Ecru & Matte Brass":["https://cdn.shopify.com/s/files/1/0030/9759/1872/products/cotton-paradise-handwoven-conical-hanging-pendant-lamp-in-cotton-rope-_-iron-14-inch-el-003-279_1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-279_B.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-279_C.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-279_D.jpg?width=1200"]},"badge":"Architectural Decor","sizes":["14-Inch Shade + Ceiling Canopy"],"colors":[{"name":"Raw Ecru & Matte Brass","hex":"#E7E5E4","image":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/cotton-paradise-handwoven-conical-hanging-pendant-lamp-in-cotton-rope-_-iron-14-inch-el-003-279_1.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Moradabad & Jaipur","highlights":["Fits standard E27 warm LED bulbs","Includes 1m adjustable ceiling cord"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isTrending":true,"isBudgetFriendly":false,"sku":"VY-HOME-09","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-foot-04 | VY-FOOT-04 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-foot-04',
    'footwear',
    'Florene Hand-Embroidered Pearl & Cutdana Ivory Bridal Juttis',
    2599,
    18,
    'VY-FOOT-04',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-foot-04","name":"Florene Hand-Embroidered Pearl & Cutdana Ivory Bridal Juttis","brand":"Amritsar Jutti Ghar","category":"footwear","subCategory":"Women's Footwear","tagline":"Raw silk ivory upper encrusted with freshwater pearls and plush pillow footbed","description":"Versatile heirloom juttis that pair effortlessly with pastel lehengas, Banarasi sarees, and tailored trousers. Built with double-layer ortho memory cushioning.","originalPrice":3800,"discountPrice":2599,"discountPercent":32,"rating":4.94,"reviewCount":129,"images":["https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0383-a.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0418-a.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0187-1-a.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0393-a.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0383-a.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0418-a.jpg?width=1200","colorImages":{"Pearl Ivory":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0383-a.jpg?width=1200"},"colorHoverImages":{"Pearl Ivory":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0418-a.jpg?width=1200"},"colorGalleries":{"Pearl Ivory":["https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0383-a.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0418-a.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0187-1-a.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0393-a.jpg?width=1200"]},"badge":"Bridal Bestseller","sizes":["UK 3","UK 4","UK 5","UK 6","UK 7","UK 8"],"colors":[{"name":"Pearl Ivory","hex":"#FAF7F5","image":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG0383-a.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Amritsar & Patiala","highlights":["Zero shoe-bite padded heel collar","100% genuine leather outsole"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBestseller":true,"isBudgetFriendly":false,"sku":"VY-FOOT-04","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-foot-05 | VY-FOOT-05 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-foot-05',
    'footwear',
    'Nawab Hand-Woven Peshawari Espresso Leather Men’s Loafers',
    3699,
    18,
    'VY-FOOT-05',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-foot-05","name":"Nawab Hand-Woven Peshawari Espresso Leather Men’s Loafers","brand":"Mojari Karigar","category":"footwear","subCategory":"Men's Footwear","tagline":"Basket-woven full-grain calfskin slip-ons for kurtas, bandhgalas & linen suits","description":"Artisanal lattice-woven leather loafers hand-lasted over 48 hours for supple flexibility, breathable comfort, and timeless Indo-western sophistication.","originalPrice":5400,"discountPrice":3699,"discountPercent":32,"rating":4.91,"reviewCount":77,"images":["https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_fd162067-fda3-413d-a29a-4dd5d8f30d34.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1b6cd9e7-693c-4962-96c9-c80fa83a1fd1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/6_96da2ce2-f136-4721-97d0-11026c27aae6.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_cdad5f17-2881-4958-8c8d-819bccbe45b4.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_fd162067-fda3-413d-a29a-4dd5d8f30d34.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1b6cd9e7-693c-4962-96c9-c80fa83a1fd1.jpg?width=1200","colorImages":{"Burnished Tan":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_fd162067-fda3-413d-a29a-4dd5d8f30d34.jpg?width=1200"},"colorHoverImages":{"Burnished Tan":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1b6cd9e7-693c-4962-96c9-c80fa83a1fd1.jpg?width=1200"},"colorGalleries":{"Burnished Tan":["https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_fd162067-fda3-413d-a29a-4dd5d8f30d34.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1b6cd9e7-693c-4962-96c9-c80fa83a1fd1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/6_96da2ce2-f136-4721-97d0-11026c27aae6.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_cdad5f17-2881-4958-8c8d-819bccbe45b4.jpg?width=1200"]},"badge":"Hand-Woven Leather","sizes":["UK 7","UK 8","UK 9","UK 10","UK 11"],"colors":[{"name":"Burnished Tan","hex":"#9A3412","image":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_fd162067-fda3-413d-a29a-4dd5d8f30d34.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Agra & Jodhpur","highlights":["Anti-slip TPR grip insert on leather sole","Breathable calfskin lining"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isNewArrival":true,"isBudgetFriendly":false,"sku":"VY-FOOT-05","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-foot-06 | VY-FOOT-06 | direct (ARCHIVED) -- Remapped-image duplicate: live "Zari Champagne Metallic Block Heels" (vyo-foot-03) already uses this product's primary image
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-foot-06',
    'footwear',
    'Athena Zari & Mirror-Work Festive Block Tower Heels',
    3499,
    18,
    'VY-FOOT-06',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-foot-06","name":"Athena Zari & Mirror-Work Festive Block Tower Heels","brand":"Vyora Contemporary","category":"footwear","subCategory":"Women's Footwear","tagline":"3-inch sculpted block heel with cushioned arch support and hand embroidery","description":"Dance from mehendi afternoon to reception midnight without heel fatigue. Engineered with wide stability base and intricate golden resham mirror work.","originalPrice":5200,"discountPrice":3499,"discountPercent":33,"rating":4.88,"reviewCount":84,"images":["https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomesticcover_11zon.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomestic-1_11zon.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomestic-2_11zon.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomestic-3_11zon.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomesticcover_11zon.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomestic-1_11zon.jpg?width=1200","colorImages":{"Champagne Gold":"https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomesticcover_11zon.jpg?width=1200"},"colorHoverImages":{"Champagne Gold":"https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomestic-1_11zon.jpg?width=1200"},"colorGalleries":{"Champagne Gold":["https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomesticcover_11zon.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomestic-1_11zon.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomestic-2_11zon.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomestic-3_11zon.jpg?width=1200"]},"badge":"Comfort Heels","sizes":["Euro 36","Euro 37","Euro 38","Euro 39","Euro 40"],"colors":[{"name":"Champagne Gold","hex":"#D4AF37","image":"https://cdn.shopify.com/s/files/1/0215/3436/files/Athenatowerheelsdomesticcover_11zon.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Mumbai Footwear Studio","highlights":["3-inch balanced ergonomic block heel","Latex arch pillow footbed"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isTrending":true,"isBudgetFriendly":false,"sku":"VY-FOOT-06","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-foot-07 | VY-FOOT-07 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-foot-07',
    'footwear',
    'Tangerine Resham & Raffia Handcrafted Resort Sliders',
    2199,
    18,
    'VY-FOOT-07',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-foot-07","name":"Tangerine Resham & Raffia Handcrafted Resort Sliders","brand":"Vyora Contemporary","category":"footwear","subCategory":"Women's Footwear","tagline":"Wide embroidered upper strap on featherlight contoured footbed","description":"Vibrant artisanal slip-on sliders crafted for brunch outings, resort getaways, and festive errands.","originalPrice":3400,"discountPrice":2199,"discountPercent":35,"rating":4.85,"reviewCount":68,"images":["https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_orange_domestic_cover.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_Orange_domestic_cover_11zon.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/KareenaLuckyOrangedomesticcover.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_Orange_domestic_-_1_11zon.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_orange_domestic_cover.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_Orange_domestic_cover_11zon.jpg?width=1200","colorImages":{"Marigold Tangerine":"https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_orange_domestic_cover.jpg?width=1200"},"colorHoverImages":{"Marigold Tangerine":"https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_Orange_domestic_cover_11zon.jpg?width=1200"},"colorGalleries":{"Marigold Tangerine":["https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_orange_domestic_cover.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_Orange_domestic_cover_11zon.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/KareenaLuckyOrangedomesticcover.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_Orange_domestic_-_1_11zon.jpg?width=1200"]},"sizes":["Euro 36","Euro 37","Euro 38","Euro 39","Euro 40"],"colors":[{"name":"Marigold Tangerine","hex":"#EA580C","image":"https://cdn.shopify.com/s/files/1/0215/3436/files/Lucky_orange_domestic_cover.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Noida & Jaipur","highlights":["Slip-resistant textured sole","Soft vegan suede inner strap"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBudgetFriendly":true,"sku":"VY-FOOT-07","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-foot-08 | VY-FOOT-08 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-foot-08',
    'footwear',
    'Indigo & Suede Artisanal Hand-Detailed Everyday Sneakers',
    3999,
    18,
    'VY-FOOT-08',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-foot-08","name":"Indigo & Suede Artisanal Hand-Detailed Everyday Sneakers","brand":"Vyora Contemporary","category":"footwear","subCategory":"Artisan Sneakers","tagline":"Soft suede panels with subtle Indian craft embroidery and cloud EVA cupsole","description":"Contemporary street-luxury sneakers marrying subtle Indian textile detailing with ultra-cushioned all-day walking ergonomics.","originalPrice":5800,"discountPrice":3999,"discountPercent":31,"rating":4.9,"reviewCount":61,"images":["https://cdn.shopify.com/s/files/1/0215/3436/files/YellowLogodomesticcover_11zon.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/Yellow_Logo_domestic_-_1_11zon.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/YellowLogodomestic-2_11zon.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/YellowLogodomestic-3_11zon.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0215/3436/files/YellowLogodomesticcover_11zon.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0215/3436/files/Yellow_Logo_domestic_-_1_11zon.jpg?width=1200","colorImages":{"Sandstone Suede":"https://cdn.shopify.com/s/files/1/0215/3436/files/YellowLogodomesticcover_11zon.jpg?width=1200"},"colorHoverImages":{"Sandstone Suede":"https://cdn.shopify.com/s/files/1/0215/3436/files/Yellow_Logo_domestic_-_1_11zon.jpg?width=1200"},"colorGalleries":{"Sandstone Suede":["https://cdn.shopify.com/s/files/1/0215/3436/files/YellowLogodomesticcover_11zon.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/Yellow_Logo_domestic_-_1_11zon.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/YellowLogodomestic-2_11zon.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/YellowLogodomestic-3_11zon.jpg?width=1200"]},"badge":"Contemporary Craft","sizes":["Euro 36","Euro 37","Euro 38","Euro 39","Euro 40","Euro 41"],"colors":[{"name":"Sandstone Suede","hex":"#D6D3D1","image":"https://cdn.shopify.com/s/files/1/0215/3436/files/YellowLogodomesticcover_11zon.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Mumbai Design Atelier","highlights":["Removable high-rebound memory insole","Extra pair of waxed cotton laces"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isNewArrival":true,"isBudgetFriendly":false,"sku":"VY-FOOT-08","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-bags-04 | VY-BAGS-04 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-bags-04',
    'bags',
    'Amara Ruby & Emerald Beaded Crescent Bridal Clutch',
    3799,
    18,
    'VY-BAGS-04',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-bags-04","name":"Amara Ruby & Emerald Beaded Crescent Bridal Clutch","brand":"Vyora Accessories","category":"bags","subCategory":"Handbags & Clutches","tagline":"Sculptural minaudière clutch hand-embellished with glass beads and chain strap","description":"Hand-embroidered over 36 hours by Old Delhi karigars, featuring jewel-toned beadwork and a detachable gold-link shoulder chain.","originalPrice":5900,"discountPrice":3799,"discountPercent":36,"rating":4.94,"reviewCount":51,"images":["https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.24_PM_b22159ae-9e00-4d64-a3a9-5778ed3a4cb3.png?width=1200","https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.29_PM_6b971a2d-6959-48c6-8c3d-53ca014f97b4.png?width=1200","https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.18_PM_527ae143-d3fd-4830-a9a1-c9cdea94fb07.png?width=1200","https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.33_PM_93001a47-5660-4bc0-9bc6-d0e7337d4961.png?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.24_PM_b22159ae-9e00-4d64-a3a9-5778ed3a4cb3.png?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.29_PM_6b971a2d-6959-48c6-8c3d-53ca014f97b4.png?width=1200","colorImages":{"Ruby & Emerald Jewel":"https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.24_PM_b22159ae-9e00-4d64-a3a9-5778ed3a4cb3.png?width=1200"},"colorHoverImages":{"Ruby & Emerald Jewel":"https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.29_PM_6b971a2d-6959-48c6-8c3d-53ca014f97b4.png?width=1200"},"colorGalleries":{"Ruby & Emerald Jewel":["https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.24_PM_b22159ae-9e00-4d64-a3a9-5778ed3a4cb3.png?width=1200","https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.29_PM_6b971a2d-6959-48c6-8c3d-53ca014f97b4.png?width=1200","https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.18_PM_527ae143-d3fd-4830-a9a1-c9cdea94fb07.png?width=1200","https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.33_PM_93001a47-5660-4bc0-9bc6-d0e7337d4961.png?width=1200"]},"badge":"Bridal Couture","sizes":["8.5 x 5.5 inches"],"colors":[{"name":"Ruby & Emerald Jewel","hex":"#991B1B","image":"https://cdn.shopify.com/s/files/1/0687/7193/8531/files/Screenshot_2025-11-18_at_3.02.24_PM_b22159ae-9e00-4d64-a3a9-5778ed3a4cb3.png?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Shahjahanabad, Delhi","highlights":["Detachable brass link chain","Satin-lined interior fits Pro Max phones"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isNewArrival":true,"isBudgetFriendly":false,"sku":"VY-BAGS-04","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-bags-05 | VY-BAGS-05 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-bags-05',
    'bags',
    'Hain Vintage Distressed Leather 16-Inch Laptop Backpack',
    7499,
    18,
    'VY-BAGS-05',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-bags-05","name":"Hain Vintage Distressed Leather 16-Inch Laptop Backpack","brand":"Kolkata Tannery Heritage","category":"bags","subCategory":"Travel & Duffles","tagline":"Executive commuter & travel backpack with trolley sleeve and padded tech vault","description":"Built for discerning professionals in Pune, Mumbai, and Bengaluru. Crafted from supple distressed buffalo leather that develops a rich patina over years of use.","originalPrice":11500,"discountPrice":7499,"discountPercent":35,"rating":4.93,"reviewCount":64,"images":["https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_4.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_1.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_2.jpg?width=1200","colorImages":{"Saddle Brown":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_1.jpg?width=1200"},"colorHoverImages":{"Saddle Brown":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_2.jpg?width=1200"},"colorGalleries":{"Saddle Brown":["https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_4.jpg?width=1200"]},"badge":"Executive Leather","sizes":["Fits up to 16-inch MacBook"],"colors":[{"name":"Saddle Brown","hex":"#78350F","image":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/B-7745-DARKBROWN_1.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Kolkata, West Bengal","highlights":["Luggage pass-through strap","Dedicated cushioned laptop sleeve"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isTrending":true,"isBudgetFriendly":false,"sku":"VY-BAGS-05","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-bags-06 | VY-BAGS-06 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-bags-06',
    'bags',
    'Mirage Artisanal Studded Leather Everyday Sling Bag',
    2899,
    18,
    'VY-BAGS-06',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-bags-06","name":"Mirage Artisanal Studded Leather Everyday Sling Bag","brand":"Kolkata Tannery Heritage","category":"bags","subCategory":"Handbags & Clutches","tagline":"Compact travel-friendly leather sling with hand-antiqued brass rivets","description":"Lightweight hands-free luxury for gallery visits, shopping strolls, and café afternoons.","originalPrice":4600,"discountPrice":2899,"discountPercent":37,"rating":4.87,"reviewCount":45,"images":["https://cdn.shopify.com/s/files/1/0731/4312/4251/files/1_879978ea-cfcf-4148-8e10-e0dee56b5e55.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/2_02f6e0ef-984c-4b89-aaed-a49010b827c0.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/3_891b3a6e-6d9b-4c05-911d-86cc6e6a3727.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/4_365a4788-d92f-4d81-8ccc-33619f2f94f9.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/1_879978ea-cfcf-4148-8e10-e0dee56b5e55.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/2_02f6e0ef-984c-4b89-aaed-a49010b827c0.jpg?width=1200","colorImages":{"Olive Tan":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/1_879978ea-cfcf-4148-8e10-e0dee56b5e55.jpg?width=1200"},"colorHoverImages":{"Olive Tan":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/2_02f6e0ef-984c-4b89-aaed-a49010b827c0.jpg?width=1200"},"colorGalleries":{"Olive Tan":["https://cdn.shopify.com/s/files/1/0731/4312/4251/files/1_879978ea-cfcf-4148-8e10-e0dee56b5e55.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/2_02f6e0ef-984c-4b89-aaed-a49010b827c0.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/3_891b3a6e-6d9b-4c05-911d-86cc6e6a3727.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/4_365a4788-d92f-4d81-8ccc-33619f2f94f9.jpg?width=1200"]},"sizes":["8 x 6 x 2.5 inches"],"colors":[{"name":"Olive Tan","hex":"#57534E","image":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/1_879978ea-cfcf-4148-8e10-e0dee56b5e55.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Kolkata, West Bengal","highlights":["YKK solid brass zippers","Adjustable leather strap"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBudgetFriendly":false,"sku":"VY-BAGS-06","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-toys-03 | VY-TOYS-03 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-toys-03',
    'toys',
    'Montessori Natural Birchwood Foldable Rainbow Climber Triangle',
    5999,
    18,
    'VY-TOYS-03',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-toys-03","name":"Montessori Natural Birchwood Foldable Rainbow Climber Triangle","brand":"Karnataka Toy Guild","category":"toys","subCategory":"Educational & Wooden Toys","tagline":"Organic water-based rainbow rungs fostering gross motor balance indoors","description":"Sanded to satin smoothness with child-safe non-toxic dyes. Folds flat in seconds for effortless urban apartment storage.","originalPrice":8999,"discountPrice":5999,"discountPercent":33,"rating":4.95,"reviewCount":42,"images":["https://cdn.shopify.com/s/files/1/0696/9637/files/3_326f6036-1c52-4d87-ae42-f8f4bdcc7f90.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/Piklerandslider.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/piklerslider.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/1_1f6f1c10-1f42-41e7-bcc0-6fc563d704f6.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0696/9637/files/3_326f6036-1c52-4d87-ae42-f8f4bdcc7f90.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0696/9637/files/Piklerandslider.jpg?width=1200","colorImages":{"Natural Birch & Rainbow":"https://cdn.shopify.com/s/files/1/0696/9637/files/3_326f6036-1c52-4d87-ae42-f8f4bdcc7f90.jpg?width=1200"},"colorHoverImages":{"Natural Birch & Rainbow":"https://cdn.shopify.com/s/files/1/0696/9637/files/Piklerandslider.jpg?width=1200"},"colorGalleries":{"Natural Birch & Rainbow":["https://cdn.shopify.com/s/files/1/0696/9637/files/3_326f6036-1c52-4d87-ae42-f8f4bdcc7f90.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/Piklerandslider.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/piklerslider.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/1_1f6f1c10-1f42-41e7-bcc0-6fc563d704f6.jpg?width=1200"]},"badge":"Montessori Certified","sizes":["Foldable Indoor Frame (1–5 Yrs)"],"colors":[{"name":"Natural Birch & Rainbow","hex":"#F59E0B","image":"https://cdn.shopify.com/s/files/1/0696/9637/files/3_326f6036-1c52-4d87-ae42-f8f4bdcc7f90.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Bengaluru & Channapatna","highlights":["ASTM & BIS child-safety compliant","Supports up to 50 kg"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isNewArrival":true,"isBudgetFriendly":false,"sku":"VY-TOYS-03","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-toys-04 | VY-TOYS-04 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-toys-04',
    'toys',
    'Artisan Solid Wood Tumbling & Balancing Blocks Family Game',
    1299,
    18,
    'VY-TOYS-04',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-toys-04","name":"Artisan Solid Wood Tumbling & Balancing Blocks Family Game","brand":"Karnataka Toy Guild","category":"toys","subCategory":"Board Games","tagline":"54 precision-milled hardwood blocks colored with non-toxic botanical stains","description":"Gather three generations for screen-free laughter and steady-hand excitement with smooth natural wooden blocks.","originalPrice":1999,"discountPrice":1299,"discountPercent":35,"rating":4.89,"reviewCount":71,"images":["https://cdn.shopify.com/s/files/1/0696/9637/files/pepabalancing.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/products/PeppaBalancingGame.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/George-balancing_6e05d39f-9ca4-41c5-b24b-43c45e3edd23.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/6_small_dad5001a-d5e5-47e4-bbd1-649553ea23c3.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0696/9637/files/pepabalancing.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0696/9637/products/PeppaBalancingGame.jpg?width=1200","colorImages":{"Multi-Pastel Wood":"https://cdn.shopify.com/s/files/1/0696/9637/files/pepabalancing.jpg?width=1200"},"colorHoverImages":{"Multi-Pastel Wood":"https://cdn.shopify.com/s/files/1/0696/9637/products/PeppaBalancingGame.jpg?width=1200"},"colorGalleries":{"Multi-Pastel Wood":["https://cdn.shopify.com/s/files/1/0696/9637/files/pepabalancing.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/products/PeppaBalancingGame.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/George-balancing_6e05d39f-9ca4-41c5-b24b-43c45e3edd23.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/6_small_dad5001a-d5e5-47e4-bbd1-649553ea23c3.jpg?width=1200"]},"sizes":["54 Hardwood Pieces + Cotton Bag"],"colors":[{"name":"Multi-Pastel Wood","hex":"#10B981","image":"https://cdn.shopify.com/s/files/1/0696/9637/files/pepabalancing.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Channapatna, Karnataka","highlights":["Zero plastic components","Includes drawstring storage bag"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBudgetFriendly":true,"sku":"VY-TOYS-04","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-toys-05 | VY-TOYS-05 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-toys-05',
    'toys',
    '3D Natural Wood Soma Spatial Logic Puzzle Cube',
    949,
    18,
    'VY-TOYS-05',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-toys-05","name":"3D Natural Wood Soma Spatial Logic Puzzle Cube","brand":"Hastakala Gaming","category":"toys","subCategory":"Educational & Wooden Toys","tagline":"9 interlocking geometric hardwood blocks for spatial IQ & desk mindfulness","description":"Equally delightful for curious children and executive study desks—over 240 possible 3D cube solutions crafted in seasoned Indian hardwood.","originalPrice":1499,"discountPrice":949,"discountPercent":37,"rating":4.91,"reviewCount":58,"images":["https://cdn.shopify.com/s/files/1/0696/9637/files/puzzlecube.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/Wooden_puzzlesandgames_ColorfulWoodenPuzzleCubefeaturing9L-ShapedBlocks_4years_shumee5.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/Puzzle.Cube-02.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/Puzzle.Cube-03.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0696/9637/files/puzzlecube.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0696/9637/files/Wooden_puzzlesandgames_ColorfulWoodenPuzzleCubefeaturing9L-ShapedBlocks_4years_shumee5.jpg?width=1200","colorImages":{"Organic Vegetable Hues":"https://cdn.shopify.com/s/files/1/0696/9637/files/puzzlecube.jpg?width=1200"},"colorHoverImages":{"Organic Vegetable Hues":"https://cdn.shopify.com/s/files/1/0696/9637/files/Wooden_puzzlesandgames_ColorfulWoodenPuzzleCubefeaturing9L-ShapedBlocks_4years_shumee5.jpg?width=1200"},"colorGalleries":{"Organic Vegetable Hues":["https://cdn.shopify.com/s/files/1/0696/9637/files/puzzlecube.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/Wooden_puzzlesandgames_ColorfulWoodenPuzzleCubefeaturing9L-ShapedBlocks_4years_shumee5.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/Puzzle.Cube-02.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/Puzzle.Cube-03.jpg?width=1200"]},"badge":"STEM Brain Teaser","sizes":["4 x 4 x 4 Inch Cube"],"colors":[{"name":"Organic Vegetable Hues","hex":"#EF4444","image":"https://cdn.shopify.com/s/files/1/0696/9637/files/puzzlecube.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Mysuru, Karnataka","highlights":["Develops 3D geometry & patience","Organic beeswax polish"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBudgetFriendly":true,"sku":"VY-TOYS-05","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-stat-03 | VY-STAT-03 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-stat-03',
    'stationery',
    'Linen-Bound A5 Hardcover Dot-Grid Connoisseur Notebook',
    999,
    18,
    'VY-STAT-03',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-stat-03","name":"Linen-Bound A5 Hardcover Dot-Grid Connoisseur Notebook","brand":"Kagzi Handmades","category":"stationery","subCategory":"Journals & Diaries","tagline":"Lay-flat Smyth-sewn binding with 120 GSM ivory archival pages","description":"Engineered to open 180° flat on your desk with zero ink ghosting, complete with dual silk ribbon bookmarks and expandable back pocket.","originalPrice":1599,"discountPrice":999,"discountPercent":38,"rating":4.9,"reviewCount":84,"images":["https://cdn.shopify.com/s/files/1/0474/5809/1161/files/1_667e2eca-c53b-468e-b311-1833c0f628ec.jpg?width=1200","https://cdn.shopify.com/s/files/1/0474/5809/1161/files/2_bbbd7f09-f304-42f0-83c5-bb6fa7716f94.jpg?width=1200","https://cdn.shopify.com/s/files/1/0474/5809/1161/files/3_15767ac5-2ac5-4840-8f2d-8d5f4b8f7c22.jpg?width=1200","https://cdn.shopify.com/s/files/1/0474/5809/1161/files/4_50a97173-5a25-4f49-b493-e7de802dc04f.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0474/5809/1161/files/1_667e2eca-c53b-468e-b311-1833c0f628ec.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0474/5809/1161/files/2_bbbd7f09-f304-42f0-83c5-bb6fa7716f94.jpg?width=1200","colorImages":{"Oatmeal Linen":"https://cdn.shopify.com/s/files/1/0474/5809/1161/files/1_667e2eca-c53b-468e-b311-1833c0f628ec.jpg?width=1200"},"colorHoverImages":{"Oatmeal Linen":"https://cdn.shopify.com/s/files/1/0474/5809/1161/files/2_bbbd7f09-f304-42f0-83c5-bb6fa7716f94.jpg?width=1200"},"colorGalleries":{"Oatmeal Linen":["https://cdn.shopify.com/s/files/1/0474/5809/1161/files/1_667e2eca-c53b-468e-b311-1833c0f628ec.jpg?width=1200","https://cdn.shopify.com/s/files/1/0474/5809/1161/files/2_bbbd7f09-f304-42f0-83c5-bb6fa7716f94.jpg?width=1200","https://cdn.shopify.com/s/files/1/0474/5809/1161/files/3_15767ac5-2ac5-4840-8f2d-8d5f4b8f7c22.jpg?width=1200","https://cdn.shopify.com/s/files/1/0474/5809/1161/files/4_50a97173-5a25-4f49-b493-e7de802dc04f.jpg?width=1200"]},"sizes":["A5 (8.3 x 5.8 in · 192 Pages)"],"colors":[{"name":"Oatmeal Linen","hex":"#D6D3D1","image":"https://cdn.shopify.com/s/files/1/0474/5809/1161/files/1_667e2eca-c53b-468e-b311-1833c0f628ec.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Pune & Mumbai Press","highlights":["120 GSM fountain-pen safe ivory stock","180-degree lay-flat binding"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBudgetFriendly":true,"sku":"VY-STAT-03","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-stat-04 | VY-STAT-04 | direct (ARCHIVED) -- Remapped-image duplicate: live "Solid Brass Atelier Fountain Pen & Ink Set" (vyo-stat-02) already uses this product's primary image
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-stat-04',
    'stationery',
    'Hand-Painted Folk Art Wrought-Iron & Wood Desk Organizer',
    1199,
    18,
    'VY-STAT-04',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-stat-04","name":"Hand-Painted Folk Art Wrought-Iron & Wood Desk Organizer","brand":"Saharanpur Craft","category":"stationery","subCategory":"Desk Accessories","tagline":"Artisanal study caddy for fountain pens, letter openers, and spectacles","description":"Brings joyful Indian artistry and tidy organization to home offices and creative studios.","originalPrice":1850,"discountPrice":1199,"discountPercent":35,"rating":4.86,"reviewCount":39,"images":["https://cdn.shopify.com/s/files/1/0030/9759/1872/products/monkey-mischiefs-hand-painted-pen-stand-in-metal-9-inch_1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-007-095_B.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-007-095_C.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-007-095_D.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/monkey-mischiefs-hand-painted-pen-stand-in-metal-9-inch_1.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-007-095_B.jpg?width=1200","colorImages":{"Hand-Painted Ochre":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/monkey-mischiefs-hand-painted-pen-stand-in-metal-9-inch_1.jpg?width=1200"},"colorHoverImages":{"Hand-Painted Ochre":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-007-095_B.jpg?width=1200"},"colorGalleries":{"Hand-Painted Ochre":["https://cdn.shopify.com/s/files/1/0030/9759/1872/products/monkey-mischiefs-hand-painted-pen-stand-in-metal-9-inch_1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-007-095_B.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-007-095_C.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-007-095_D.jpg?width=1200"]},"sizes":["9 x 4 x 5 inches"],"colors":[{"name":"Hand-Painted Ochre","hex":"#D97706","image":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/monkey-mischiefs-hand-painted-pen-stand-in-metal-9-inch_1.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Jodhpur, Rajasthan","highlights":["Scratch-free felt base pads","Hand-painted sealed lacquer finish"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBudgetFriendly":true,"sku":"VY-STAT-04","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-stat-05 | VY-STAT-05 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-stat-05',
    'stationery',
    'Executive Multifunction Leather Folio & Ruled Journal',
    2499,
    18,
    'VY-STAT-05',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-stat-05","name":"Executive Multifunction Leather Folio & Ruled Journal","brand":"Kagzi Handmades","category":"stationery","subCategory":"Journals & Diaries","tagline":"Integrated card slots, pen loop, and replaceable ruled notebook","description":"Crafted from harness leather and heavy cotton canvas for founders, architects, and writers on the move.","originalPrice":3600,"discountPrice":2499,"discountPercent":31,"rating":4.94,"reviewCount":49,"images":["https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon4_1_2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon3_1_2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-ruled-1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multifunction-bonded-tan4.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon4_1_2.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon3_1_2.jpg?width=1200","colorImages":{"Charcoal & Saddle":"https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon4_1_2.jpg?width=1200"},"colorHoverImages":{"Charcoal & Saddle":"https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon3_1_2.jpg?width=1200"},"colorGalleries":{"Charcoal & Saddle":["https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon4_1_2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon3_1_2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-ruled-1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multifunction-bonded-tan4.jpg?width=1200"]},"badge":"Executive Gift","sizes":["A5 Folio"],"colors":[{"name":"Charcoal & Saddle","hex":"#44403C","image":"https://cdn.shopify.com/s/files/1/0593/5706/9369/products/journal-multifunction-bonded-maroon4_1_2.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Gurugram & Jaipur","highlights":["Refillable A5 ruled notebook included","Built-in fountain pen loop"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isNewArrival":true,"isBudgetFriendly":true,"sku":"VY-STAT-05","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-fit-03 | VY-FIT-03 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-fit-03',
    'fitness',
    'Minimalist Bare 6mm Pure Cork & Tree Rubber Asana Mat',
    3199,
    18,
    'VY-FIT-03',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-fit-03","name":"Minimalist Bare 6mm Pure Cork & Tree Rubber Asana Mat","brand":"Yogashala Craft","category":"fitness","subCategory":"Yoga & Pilates","tagline":"Unprinted serene raw cork surface for distraction-free dhyana & vinyasa","description":"100% biodegradable natural cork harvested sustainably without felling oak trees, bonded without toxic PVC or glues.","originalPrice":4800,"discountPrice":3199,"discountPercent":33,"rating":4.92,"reviewCount":54,"images":["https://cdn.shopify.com/s/files/1/1371/3197/products/scoria_websitecoverphoto_xthick_essential_021122.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/scoria-cork-yoga-mat-plain-no-logo-mat_ef6b3ec1-26e1-4607-947f-030ec1a40e3c.png?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/scoria-cork-yoga-mat-thicknesses.png?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/products/Screen_Shot_2019-07-07_at_2.39.35_PM_07eb2900-a0c9-4709-9abe-5aa86ea51be3.png?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/1371/3197/products/scoria_websitecoverphoto_xthick_essential_021122.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/1371/3197/files/scoria-cork-yoga-mat-plain-no-logo-mat_ef6b3ec1-26e1-4607-947f-030ec1a40e3c.png?width=1200","colorImages":{"Raw Sand Cork":"https://cdn.shopify.com/s/files/1/1371/3197/products/scoria_websitecoverphoto_xthick_essential_021122.jpg?width=1200"},"colorHoverImages":{"Raw Sand Cork":"https://cdn.shopify.com/s/files/1/1371/3197/files/scoria-cork-yoga-mat-plain-no-logo-mat_ef6b3ec1-26e1-4607-947f-030ec1a40e3c.png?width=1200"},"colorGalleries":{"Raw Sand Cork":["https://cdn.shopify.com/s/files/1/1371/3197/products/scoria_websitecoverphoto_xthick_essential_021122.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/scoria-cork-yoga-mat-plain-no-logo-mat_ef6b3ec1-26e1-4607-947f-030ec1a40e3c.png?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/scoria-cork-yoga-mat-thicknesses.png?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/products/Screen_Shot_2019-07-07_at_2.39.35_PM_07eb2900-a0c9-4709-9abe-5aa86ea51be3.png?width=1200"]},"sizes":["72 x 24 in · 6mm Thick"],"colors":[{"name":"Raw Sand Cork","hex":"#D6D3D1","image":"https://cdn.shopify.com/s/files/1/1371/3197/products/scoria_websitecoverphoto_xthick_essential_021122.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Kottayam, Kerala","highlights":["Zero PVC, TPE, or synthetic odor","Lays flat instantly on unrolling"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isNewArrival":true,"isBudgetFriendly":false,"sku":"VY-FIT-03","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-fit-04 | VY-FIT-04 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-fit-04',
    'fitness',
    'High-Density Beveled Natural Cork Yoga Brick (Pair)',
    1599,
    18,
    'VY-FIT-04',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-fit-04","name":"High-Density Beveled Natural Cork Yoga Brick (Pair)","brand":"Yogashala Craft","category":"fitness","subCategory":"Yoga Props","tagline":"Solid slip-proof cork stability blocks with ergonomic rounded edges","description":"Unlike flimsy foam blocks that compress under weight, solid cork bricks offer unwavering wrist and hip support in Trikonasana and inversions.","originalPrice":2400,"discountPrice":1599,"discountPercent":33,"rating":4.94,"reviewCount":63,"images":["https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlimYogaBlocksCorkNaturalYogaPropsandGearSustainable_069663d1-0553-4e57-8652-c0c3157b3231.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlim4YogaBlocksCorkNaturalYogaPropsandGearSustainable.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlim5YogaBlocksCorkNaturalYogaPropsandGearSustainable_40eda3a5-5479-463a-8340-6a84661a3ddc.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlim3YogaBlocksCorkNaturalYogaPropsandGearSustainable_f3a1ed3a-18dc-4725-9a71-10b966b906ae.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlimYogaBlocksCorkNaturalYogaPropsandGearSustainable_069663d1-0553-4e57-8652-c0c3157b3231.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlim4YogaBlocksCorkNaturalYogaPropsandGearSustainable.jpg?width=1200","colorImages":{"Natural Cork":"https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlimYogaBlocksCorkNaturalYogaPropsandGearSustainable_069663d1-0553-4e57-8652-c0c3157b3231.jpg?width=1200"},"colorHoverImages":{"Natural Cork":"https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlim4YogaBlocksCorkNaturalYogaPropsandGearSustainable.jpg?width=1200"},"colorGalleries":{"Natural Cork":["https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlimYogaBlocksCorkNaturalYogaPropsandGearSustainable_069663d1-0553-4e57-8652-c0c3157b3231.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlim4YogaBlocksCorkNaturalYogaPropsandGearSustainable.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlim5YogaBlocksCorkNaturalYogaPropsandGearSustainable_40eda3a5-5479-463a-8340-6a84661a3ddc.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlim3YogaBlocksCorkNaturalYogaPropsandGearSustainable_f3a1ed3a-18dc-4725-9a71-10b966b906ae.jpg?width=1200"]},"badge":"Solid Cork Pair","sizes":["Set of 2 Blocks (8.5 x 4.5 x 3 in)"],"colors":[{"name":"Natural Cork","hex":"#C2410C","image":"https://cdn.shopify.com/s/files/1/1371/3197/files/MoonPhasesSlimYogaBlocksCorkNaturalYogaPropsandGearSustainable_069663d1-0553-4e57-8652-c0c3157b3231.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Rishikesh Yoga Guild","highlights":["Rounded comfort palm bevels","Naturally sweat-proof & odor-free"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBudgetFriendly":true,"sku":"VY-FIT-04","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-fit-05 | VY-FIT-05 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-fit-05',
    'fitness',
    'Lotus Sacred Geometry Pro-Grip Cork Yoga & Meditation Mat',
    2999,
    18,
    'VY-FIT-05',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-fit-05","name":"Lotus Sacred Geometry Pro-Grip Cork Yoga & Meditation Mat","brand":"Yogashala Craft","category":"fitness","subCategory":"Yoga & Pilates","tagline":"Precision center-line lotus etching for symmetrical ashtanga alignment","description":"Designed with senior Pune and Mysuru yoga acharyas to guide hand-foot symmetry effortlessly without looking down.","originalPrice":4600,"discountPrice":2999,"discountPercent":35,"rating":4.93,"reviewCount":48,"images":["https://cdn.shopify.com/s/files/1/1371/3197/files/Biggest-X-Large-Cork-Natural-Yoga-Mat-by-Scoria-Non-Toxic-Best-Canada-USA-Sustainable-business.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/scoria-botanicals-cork-yoga-mat-nontoxic-kind-best_1200x_b0f4181c-9fe1-4a04-943e-becb0ea69fd6.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/MatSizes_3_1_d552b8f2-7248-44a3-9891-535d74b490fa.png?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/1371/3197/files/Biggest-X-Large-Cork-Natural-Yoga-Mat-by-Scoria-Non-Toxic-Best-Canada-USA-Sustainable-business.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/1371/3197/files/scoria-botanicals-cork-yoga-mat-nontoxic-kind-best_1200x_b0f4181c-9fe1-4a04-943e-becb0ea69fd6.jpg?width=1200","colorImages":{"Golden Honey Cork":"https://cdn.shopify.com/s/files/1/1371/3197/files/Biggest-X-Large-Cork-Natural-Yoga-Mat-by-Scoria-Non-Toxic-Best-Canada-USA-Sustainable-business.jpg?width=1200"},"colorHoverImages":{"Golden Honey Cork":"https://cdn.shopify.com/s/files/1/1371/3197/files/scoria-botanicals-cork-yoga-mat-nontoxic-kind-best_1200x_b0f4181c-9fe1-4a04-943e-becb0ea69fd6.jpg?width=1200"},"colorGalleries":{"Golden Honey Cork":["https://cdn.shopify.com/s/files/1/1371/3197/files/Biggest-X-Large-Cork-Natural-Yoga-Mat-by-Scoria-Non-Toxic-Best-Canada-USA-Sustainable-business.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/scoria-botanicals-cork-yoga-mat-nontoxic-kind-best_1200x_b0f4181c-9fe1-4a04-943e-becb0ea69fd6.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/MatSizes_3_1_d552b8f2-7248-44a3-9891-535d74b490fa.png?width=1200"]},"sizes":["72 x 26 in Wide · 4.5mm"],"colors":[{"name":"Golden Honey Cork","hex":"#D97706","image":"https://cdn.shopify.com/s/files/1/1371/3197/files/Biggest-X-Large-Cork-Natural-Yoga-Mat-by-Scoria-Non-Toxic-Best-Canada-USA-Sustainable-business.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Mysuru & Rishikesh","highlights":["Extra-wide 26-inch practice deck","Includes canvas yoga carry strap"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBudgetFriendly":false,"sku":"VY-FIT-05","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-essen-03 | VY-ESSEN-03 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-essen-03',
    'essentials',
    'Pampore Saffron & Cinnamon Royal Kashmiri Kehwa Infusion',
    1299,
    18,
    'VY-ESSEN-03',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-essen-03","name":"Pampore Saffron & Cinnamon Royal Kashmiri Kehwa Infusion","brand":"Pampore Royal Crops","category":"essentials","subCategory":"Teas & Infusions","tagline":"Whole green tea leaves blended with Mongra saffron, green cardamom & rose petals","description":"Brew a golden cup of Himalayan warmth in 3 minutes. Digestive, immunity-supporting, and naturally rich in catechins and aromatic spices.","originalPrice":1850,"discountPrice":1299,"discountPercent":30,"rating":4.95,"reviewCount":143,"images":["https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB11476.jpg?width=1200","https://cdn.shopify.com/s/files/1/0067/4978/2119/files/IMG_5483.jpg?width=1200","https://cdn.shopify.com/s/files/1/0067/4978/2119/products/kb0034_2_8f4ddd50-a007-48d3-851e-66e6ee3f510c.webp?width=1200","https://cdn.shopify.com/s/files/1/0067/4978/2119/products/Kehwa3.webp?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB11476.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0067/4978/2119/files/IMG_5483.jpg?width=1200","colorImages":{"Saffron Amber":"https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB11476.jpg?width=1200"},"colorHoverImages":{"Saffron Amber":"https://cdn.shopify.com/s/files/1/0067/4978/2119/files/IMG_5483.jpg?width=1200"},"colorGalleries":{"Saffron Amber":["https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB11476.jpg?width=1200","https://cdn.shopify.com/s/files/1/0067/4978/2119/files/IMG_5483.jpg?width=1200","https://cdn.shopify.com/s/files/1/0067/4978/2119/products/kb0034_2_8f4ddd50-a007-48d3-851e-66e6ee3f510c.webp?width=1200","https://cdn.shopify.com/s/files/1/0067/4978/2119/products/Kehwa3.webp?width=1200"]},"badge":"Kashmir Estate","sizes":["150g Tin + 1g Pure Saffron"],"colors":[{"name":"Saffron Amber","hex":"#D97706","image":"https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB11476.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Pampore & Srinagar, J&K","highlights":["Zero artificial flavoring","Makes 75+ fragrant cups"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBestseller":true,"isBudgetFriendly":true,"sku":"VY-ESSEN-03","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-essen-04 | VY-ESSEN-04 | direct (ARCHIVED) -- Overlaps existing A2 Gir Cow Bilona Ashwagandha Cultured Ghee in essentials
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-essen-04',
    'essentials',
    'Ashwagandha-Infused Vedic Cultured A2 Gir Cow Ghee (250g)',
    1450,
    18,
    'VY-ESSEN-04',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-essen-04","name":"Ashwagandha-Infused Vedic Cultured A2 Gir Cow Ghee (250g)","brand":"Gir Gaushala Organics","category":"essentials","subCategory":"Ayurvedic Pantry & Spices","tagline":"Adaptogenic Nagori Ashwagandha roots slow-infused into Bilona A2 cow ghee","description":"Formulated for restful sleep, stamina, and ojas vitality. Take one warm teaspoon at bedtime or drizzle over khichdi and rotis.","originalPrice":1950,"discountPrice":1450,"discountPercent":26,"rating":4.94,"reviewCount":89,"images":["https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeIngredient.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeListing-01.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeListing-02.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeBOP1.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeIngredient.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeListing-01.jpg?width=1200","colorImages":{"Golden Herb Ghee":"https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeIngredient.jpg?width=1200"},"colorHoverImages":{"Golden Herb Ghee":"https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeListing-01.jpg?width=1200"},"colorGalleries":{"Golden Herb Ghee":["https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeIngredient.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeListing-01.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeListing-02.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeBOP1.jpg?width=1200"]},"badge":"Small-Batch Vedic","sizes":["250g Apothecary Glass Jar"],"colors":[{"name":"Golden Herb Ghee","hex":"#CA8A04","image":"https://cdn.shopify.com/s/files/1/2598/1404/files/AshwagandhaGheeIngredient.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Bhagyashree Farm, Maharashtra","highlights":["Lab-tested zero heavy metals or antibiotics","Wood-pressed & slow-simmered"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isNewArrival":true,"isBudgetFriendly":true,"sku":"VY-ESSEN-04","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-essen-05 | VY-ESSEN-05 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-essen-05',
    'essentials',
    'Unprocessed Wild Forest Multiflora Raw Honey (500g)',
    799,
    18,
    'VY-ESSEN-05',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-essen-05","name":"Unprocessed Wild Forest Multiflora Raw Honey (500g)","brand":"Gir Gaushala Organics","category":"essentials","subCategory":"Ayurvedic Pantry & Spices","tagline":"Single-harvest raw nectar collected ethically from Sahyadri & Western Ghats","description":"Never heated or micro-filtered—retaining 100% of live wildflower pollen, natural enzymes, and complex floral depth.","originalPrice":1150,"discountPrice":799,"discountPercent":31,"rating":4.92,"reviewCount":162,"images":["https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Ingredients.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Listing_TBIF_DOM-01.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Ingredients.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Listing_TBIF_DOM-01.jpg?width=1200","colorImages":{"Wildflower Amber":"https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Ingredients.jpg?width=1200"},"colorHoverImages":{"Wildflower Amber":"https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Listing_TBIF_DOM-01.jpg?width=1200"},"colorGalleries":{"Wildflower Amber":["https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Ingredients.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Listing_TBIF_DOM-01.jpg?width=1200"]},"badge":"NMR Purity Tested","sizes":["500g Glass Jar"],"colors":[{"name":"Wildflower Amber","hex":"#92400E","image":"https://cdn.shopify.com/s/files/1/2598/1404/files/Forest_Honey_Ingredients.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Sahyadri Hills, Maharashtra","highlights":["Zero added sugar or C4 syrup","Rich in natural bee pollen & antioxidants"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBudgetFriendly":true,"sku":"VY-ESSEN-05","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-gift-03 | VY-GIFT-03 | direct (ARCHIVED) -- Remapped-image duplicate: live "Serene Sanctuary Spa & Botanical Gift Box" (vyo-gift-02) already uses this product's primary image
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-gift-03',
    'gifting',
    'Arva Maya Luxury Ayurvedic Self-Care & Glow Coffret',
    3799,
    18,
    'VY-GIFT-03',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-gift-03","name":"Arva Maya Luxury Ayurvedic Self-Care & Glow Coffret","brand":"Vyora Royal Gifting","category":"gifting","subCategory":"Wellness & Beauty Boxes","tagline":"4 signature Ayurvedic skincare & hydrosol treasures in an illustrated box","description":"An indulgent bridal shower, anniversary, or festive self-care gift featuring Kumkumadi elixir, Kannauj rose mist, saffron gel, and handmade botanical soap.","originalPrice":5400,"discountPrice":3799,"discountPercent":30,"rating":4.96,"reviewCount":62,"images":["https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.3-scaled.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.1-scaled.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.4-scaled.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva_Maya_-_The_Magical_Gift_Box.2_8f0389e1-9444-4f04-9c41-53fb942b7d23.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.3-scaled.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.1-scaled.jpg?width=1200","colorImages":{"Emerald Botanical Gold":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.3-scaled.jpg?width=1200"},"colorHoverImages":{"Emerald Botanical Gold":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.1-scaled.jpg?width=1200"},"colorGalleries":{"Emerald Botanical Gold":["https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.3-scaled.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.1-scaled.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.4-scaled.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva_Maya_-_The_Magical_Gift_Box.2_8f0389e1-9444-4f04-9c41-53fb942b7d23.jpg?width=1200"]},"badge":"Bridal Trousseau Gift","sizes":["4-Piece Luxury Ritual Box"],"colors":[{"name":"Emerald Botanical Gold","hex":"#065F46","image":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/Arva-Maya-The-Magical-Gift-Box.3-scaled.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Kerala & Uttar Pradesh","highlights":["100% natural Ayurvedic formulations","Reusable rigid keepsake box"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isNewArrival":true,"isBudgetFriendly":false,"sku":"VY-GIFT-03","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-gift-04 | VY-GIFT-04 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-gift-04',
    'gifting',
    'Nawab Heritage Attar & Extrait Perfume Discovery Coffret',
    2299,
    18,
    'VY-GIFT-04',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-gift-04","name":"Nawab Heritage Attar & Extrait Perfume Discovery Coffret","brand":"Nawab Attar Khana","category":"gifting","subCategory":"Wellness & Beauty Boxes","tagline":"Set of 5 handcrafted fragrances spanning Oudh, Mitti, Mogra, Rose & Vetiver","description":"A sensory journey through five centuries of Kannauj perfumery—ideal for gifting fragrance connoisseurs across India.","originalPrice":3400,"discountPrice":2299,"discountPercent":32,"rating":4.93,"reviewCount":91,"images":["https://cdn.shopify.com/s/files/1/1036/0119/files/6_2.png?width=1200","https://cdn.shopify.com/s/files/1/1036/0119/files/2_5.png?width=1200","https://cdn.shopify.com/s/files/1/1036/0119/files/1_5.png?width=1200","https://cdn.shopify.com/s/files/1/1036/0119/files/3_6.png?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/1036/0119/files/6_2.png?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/1036/0119/files/2_5.png?width=1200","colorImages":{"Royal Burgundy & Gold":"https://cdn.shopify.com/s/files/1/1036/0119/files/6_2.png?width=1200"},"colorHoverImages":{"Royal Burgundy & Gold":"https://cdn.shopify.com/s/files/1/1036/0119/files/2_5.png?width=1200"},"colorGalleries":{"Royal Burgundy & Gold":["https://cdn.shopify.com/s/files/1/1036/0119/files/6_2.png?width=1200","https://cdn.shopify.com/s/files/1/1036/0119/files/2_5.png?width=1200","https://cdn.shopify.com/s/files/1/1036/0119/files/1_5.png?width=1200","https://cdn.shopify.com/s/files/1/1036/0119/files/3_6.png?width=1200"]},"badge":"5-Scent Coffret","sizes":["5 x 8ml Travel Flacons"],"colors":[{"name":"Royal Burgundy & Gold","hex":"#5B112B","image":"https://cdn.shopify.com/s/files/1/1036/0119/files/6_2.png?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Kannauj, Uttar Pradesh","highlights":["Unisex artisanal scent wardrobe","Flight cabin friendly sizes"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBudgetFriendly":true,"sku":"VY-GIFT-04","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-gift-05 | VY-GIFT-05 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-gift-05',
    'gifting',
    'Hand-Carved Kashmiri Walnut Wood Chinar Keepsake Jewellery Box',
    3999,
    18,
    'VY-GIFT-05',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-gift-05","name":"Hand-Carved Kashmiri Walnut Wood Chinar Keepsake Jewellery Box","brand":"Vyora Royal Gifting","category":"gifting","subCategory":"Heirloom Keepsakes","tagline":"Velvet-lined seasoned walnut wood chest hand-chiseled with Chinar foliage","description":"Carved over 10 days by master woodworkers of Srinagar using traditional naqashi chisels—an unforgettable wedding or milestone gift.","originalPrice":5800,"discountPrice":3999,"discountPercent":31,"rating":4.98,"reviewCount":46,"images":["https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867.jpg?width=1200","https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867_2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867_3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867_4.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867_2.jpg?width=1200","colorImages":{"Seasoned Kashmiri Walnut":"https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867.jpg?width=1200"},"colorHoverImages":{"Seasoned Kashmiri Walnut":"https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867_2.jpg?width=1200"},"colorGalleries":{"Seasoned Kashmiri Walnut":["https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867.jpg?width=1200","https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867_2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867_3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867_4.jpg?width=1200"]},"badge":"GI Tagged Kashmiri Wood","sizes":["8 x 8 x 3.5 Inches"],"colors":[{"name":"Seasoned Kashmiri Walnut","hex":"#451A03","image":"https://cdn.shopify.com/s/files/1/0067/4978/2119/files/KB2867.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Srinagar, Jammu & Kashmir","highlights":["Royal crimson velvet ring & necklace dividers","GI-recognized Kashmiri walnut wood carving"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBudgetFriendly":false,"featured":true,"sku":"VY-GIFT-05","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-bags-07 | VY-BAGS-07 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-bags-07',
    'bags',
    'Calcutta Saddle Leather Cushioned 15-Inch Laptop Folio Sleeve',
    3699,
    16,
    'VY-BAGS-07',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-bags-07","name":"Calcutta Saddle Leather Cushioned 15-Inch Laptop Folio Sleeve","brand":"Kolkata Tannery Heritage","category":"bags","subCategory":"Travel & Work Bags","tagline":"Vegetable-tanned pull-up leather sleeve with antique brass YKK zip and suede lining","description":"Hand-cut from full-grain pull-up saddle leather that develops a rich burnished patina over years of studio and boardroom travel. Padded micro-suede interior safeguards 14-inch and 15-inch laptops with a front slip pocket for chargers and notebooks.","originalPrice":5499,"discountPrice":3699,"discountPercent":33,"rating":4.92,"reviewCount":64,"images":["https://cdn.shopify.com/s/files/1/0731/4312/4251/files/12_0c0a6bb7-a56b-40be-a017-218a76919c29.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A2537.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A2538.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A2540.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/12_0c0a6bb7-a56b-40be-a017-218a76919c29.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A2537.jpg?width=1200","colorImages":{"Burnished Cognac":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/12_0c0a6bb7-a56b-40be-a017-218a76919c29.jpg?width=1200"},"colorHoverImages":{"Burnished Cognac":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A2537.jpg?width=1200"},"colorGalleries":{"Burnished Cognac":["https://cdn.shopify.com/s/files/1/0731/4312/4251/files/12_0c0a6bb7-a56b-40be-a017-218a76919c29.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A2537.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A2538.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A2540.jpg?width=1200"]},"badge":"Executive Leather","sizes":["Fits 14\" – 15.6\" Laptops"],"colors":[{"name":"Burnished Cognac","hex":"#854D0E","image":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/12_0c0a6bb7-a56b-40be-a017-218a76919c29.jpg?width=1200"}],"inStock":true,"stockQuantity":16,"artisanOrigin":"Kolkata Leather Guild, West Bengal","highlights":["Full-grain vegetable-tanned leather","Shock-absorbent fleece laptop compartment"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isNewArrival":true,"featured":true,"sku":"VY-BAGS-07","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-bags-08 | VY-BAGS-08 | direct (ARCHIVED) -- Remapped-image duplicate: live "Jaipur Canvas & Saddle Leather Work Tote" (vyo-bags-03) already uses this product's primary image
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-bags-08',
    'bags',
    'Heritage Weave Full-Grain Leather Architect Messenger Satchel',
    6299,
    14,
    'VY-BAGS-08',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-bags-08","name":"Heritage Weave Full-Grain Leather Architect Messenger Satchel","brand":"Kolkata Tannery Heritage","category":"bags","subCategory":"Travel & Work Bags","tagline":"Hand-woven leather front flap messenger with brass buckles and shoulder pad","description":"Designed for daily commutes and cabin travel, this structured leather messenger satchel pairs hand-interlaced basketweave leather panels with dual gusset compartments, organizer slots, and a detachable padded crossbody strap.","originalPrice":8999,"discountPrice":6299,"discountPercent":30,"rating":4.94,"reviewCount":53,"images":["https://cdn.shopify.com/s/files/1/0731/4312/4251/files/16_fd913f53-c576-4f46-8d4f-0eeb4baea643.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A1902.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A1903.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A1905.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/16_fd913f53-c576-4f46-8d4f-0eeb4baea643.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A1902.jpg?width=1200","colorImages":{"Vintage Espresso":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/16_fd913f53-c576-4f46-8d4f-0eeb4baea643.jpg?width=1200"},"colorHoverImages":{"Vintage Espresso":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A1902.jpg?width=1200"},"colorGalleries":{"Vintage Espresso":["https://cdn.shopify.com/s/files/1/0731/4312/4251/files/16_fd913f53-c576-4f46-8d4f-0eeb4baea643.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A1902.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A1903.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A1905.jpg?width=1200"]},"badge":"Hand-Woven Flap","sizes":["15.5 x 11.5 x 4 inches"],"colors":[{"name":"Vintage Espresso","hex":"#451A03","image":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/16_fd913f53-c576-4f46-8d4f-0eeb4baea643.jpg?width=1200"}],"inStock":true,"stockQuantity":14,"artisanOrigin":"Kolkata Leather Guild, West Bengal","highlights":["Hand-woven leather basketweave front flap","Solid antique brass buckles & trolley strap"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBestseller":true,"isTrending":true,"sku":"VY-BAGS-08","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-toys-06 | VY-TOYS-06 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-toys-06',
    'toys',
    'Channapatna Wooden Rotate & Turn Community Helpers Puzzle Duo',
    1149,
    22,
    'VY-TOYS-06',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-toys-06","name":"Channapatna Wooden Rotate & Turn Community Helpers Puzzle Duo","brand":"Karnataka Toy Guild","category":"toys","subCategory":"Educational & Wooden Toys","tagline":"Tactile rotating beechwood character blocks finished with organic botanical dyes","description":"Crafted for curious toddlers to twist, match, and discover everyday professions while strengthening fine motor coordination and storytelling vocabulary.","originalPrice":1699,"discountPrice":1149,"discountPercent":32,"rating":4.92,"reviewCount":63,"images":["https://cdn.shopify.com/s/files/1/0696/9637/files/1Professionsflippingblockswebsiteimages.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/2Professionsflippingblockswebsiteimages.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/3Professionsflippingblockswebsiteimages.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/4Professionsflippingblockswebsiteimages.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0696/9637/files/1Professionsflippingblockswebsiteimages.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0696/9637/files/2Professionsflippingblockswebsiteimages.jpg?width=1200","colorImages":{"Natural Wood & Botanicals":"https://cdn.shopify.com/s/files/1/0696/9637/files/1Professionsflippingblockswebsiteimages.jpg?width=1200"},"colorHoverImages":{"Natural Wood & Botanicals":"https://cdn.shopify.com/s/files/1/0696/9637/files/2Professionsflippingblockswebsiteimages.jpg?width=1200"},"colorGalleries":{"Natural Wood & Botanicals":["https://cdn.shopify.com/s/files/1/0696/9637/files/1Professionsflippingblockswebsiteimages.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/2Professionsflippingblockswebsiteimages.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/3Professionsflippingblockswebsiteimages.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/4Professionsflippingblockswebsiteimages.jpg?width=1200"]},"badge":"Toddler Favorite","sizes":["Set of 2 Rotating Towers (1+ Yrs)"],"colors":[{"name":"Natural Wood & Botanicals","hex":"#D97706","image":"https://cdn.shopify.com/s/files/1/0696/9637/files/1Professionsflippingblockswebsiteimages.jpg?width=1200"}],"inStock":true,"stockQuantity":22,"artisanOrigin":"Channapatna, Karnataka","highlights":["100% splinter-free rounded hardwood","Non-toxic child-safe water lacquer"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBestseller":true,"isTrending":true,"sku":"VY-TOYS-06","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-toys-07 | VY-TOYS-07 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-toys-07',
    'toys',
    'Modular Solid Birchwood Indoor Swedish Wall Play Gym',
    10999,
    9,
    'VY-TOYS-07',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-toys-07","name":"Modular Solid Birchwood Indoor Swedish Wall Play Gym","brand":"Karnataka Toy Guild","category":"toys","subCategory":"Educational & Wooden Toys","tagline":"Heirloom wall-mounted wooden climbing ladder and gymnastic bar for active playrooms","description":"Transforms compact children's bedrooms into an inspiring gross-motor adventure zone. Precision-crafted from kiln-dried birch and beechwood with smooth natural oil finish.","originalPrice":14999,"discountPrice":10999,"discountPercent":27,"rating":4.96,"reviewCount":34,"images":["https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimagesmain_1d84c75f-a2f2-4052-9254-cf12dafb366e.png?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimages1_dfce961c-e121-413d-a689-3141049a3485.png?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimages2_e761fbf6-06ca-4065-9d26-68b126f05ead.png?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimagesmain_1d84c75f-a2f2-4052-9254-cf12dafb366e.png?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimages1_dfce961c-e121-413d-a689-3141049a3485.png?width=1200","colorImages":{"Blonde Birchwood":"https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimagesmain_1d84c75f-a2f2-4052-9254-cf12dafb366e.png?width=1200"},"colorHoverImages":{"Blonde Birchwood":"https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimages1_dfce961c-e121-413d-a689-3141049a3485.png?width=1200"},"colorGalleries":{"Blonde Birchwood":["https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimagesmain_1d84c75f-a2f2-4052-9254-cf12dafb366e.png?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimages1_dfce961c-e121-413d-a689-3141049a3485.png?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimages2_e761fbf6-06ca-4065-9d26-68b126f05ead.png?width=1200"]},"badge":"Playroom Heirloom","sizes":["Wall-Mounted Frame (3+ Yrs)"],"colors":[{"name":"Blonde Birchwood","hex":"#E7E5E4","image":"https://cdn.shopify.com/s/files/1/0696/9637/files/withoutringjunglegymwebsiteimagesmain_1d84c75f-a2f2-4052-9254-cf12dafb366e.png?width=1200"}],"inStock":true,"stockQuantity":9,"artisanOrigin":"Bengaluru Craft Studio, Karnataka","highlights":["Load tested to 60 kg capacity","Includes complete wall-anchoring hardware"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","featured":true,"isNewArrival":true,"sku":"VY-TOYS-07","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-toys-08 | VY-TOYS-08 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-toys-08',
    'toys',
    'Prehistoric Valley 48-Piece Illustrated Jumbo Floor Puzzle',
    849,
    25,
    'VY-TOYS-08',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-toys-08","name":"Prehistoric Valley 48-Piece Illustrated Jumbo Floor Puzzle","brand":"Hastakala Gaming","category":"toys","subCategory":"Board Games","tagline":"Extra-thick recycled greyboard floor puzzle with soy-ink illustrations","description":"Hand-illustrated dinosaur habitat puzzle engineered with chunky easy-grip pieces that build visual memory, patience, and collaborative play.","originalPrice":1299,"discountPrice":849,"discountPercent":35,"rating":4.9,"reviewCount":79,"images":["https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzleimagestransp.png?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzlewebsiteimages5.png?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzlewebsiteimages2.png?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzlewebsiteimages3.png?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzleimagestransp.png?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzlewebsiteimages5.png?width=1200","colorImages":{"Forest Terracotta":"https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzleimagestransp.png?width=1200"},"colorHoverImages":{"Forest Terracotta":"https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzlewebsiteimages5.png?width=1200"},"colorGalleries":{"Forest Terracotta":["https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzleimagestransp.png?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzlewebsiteimages5.png?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzlewebsiteimages2.png?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzlewebsiteimages3.png?width=1200"]},"badge":"Soy-Ink Printed","sizes":["48 Jumbo Pieces (24 x 18 in)"],"colors":[{"name":"Forest Terracotta","hex":"#B45309","image":"https://cdn.shopify.com/s/files/1/0696/9637/files/dinopuzzleimagestransp.png?width=1200"}],"inStock":true,"stockQuantity":25,"artisanOrigin":"Bengaluru, Karnataka","highlights":["100% recycled high-density board","Matte anti-glare soy-based inks"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBestseller":true,"isBudgetFriendly":true,"sku":"VY-TOYS-08","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-stat-06 | VY-STAT-06 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-stat-06',
    'stationery',
    'Bloom Botanical Gold-Foiled Hardcover Ruled Journal',
    799,
    24,
    'VY-STAT-06',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-stat-06","name":"Bloom Botanical Gold-Foiled Hardcover Ruled Journal","brand":"Kagzi Handmades","category":"stationery","subCategory":"Journals & Diaries","tagline":"100 GSM natural shade archival paper with matte botanical cover and gold foil","description":"Designed for daily reflections, poetry, and studio notes, bound in a durable matte laminated hardcover with rounded corners and satin bookmark.","originalPrice":1199,"discountPrice":799,"discountPercent":33,"rating":4.91,"reviewCount":77,"images":["https://cdn.shopify.com/s/files/1/0445/4003/5222/files/16_806b9852-fef9-47a4-b8f6-6d2e859a88d5.jpg?width=1200","https://cdn.shopify.com/s/files/1/0445/4003/5222/files/7_79a20540-0080-4f06-929e-185a6d7050e1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0445/4003/5222/files/34.jpg?width=1200","https://cdn.shopify.com/s/files/1/0445/4003/5222/files/45.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0445/4003/5222/files/16_806b9852-fef9-47a4-b8f6-6d2e859a88d5.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0445/4003/5222/files/7_79a20540-0080-4f06-929e-185a6d7050e1.jpg?width=1200","colorImages":{"Blush Botanical":"https://cdn.shopify.com/s/files/1/0445/4003/5222/files/16_806b9852-fef9-47a4-b8f6-6d2e859a88d5.jpg?width=1200"},"colorHoverImages":{"Blush Botanical":"https://cdn.shopify.com/s/files/1/0445/4003/5222/files/7_79a20540-0080-4f06-929e-185a6d7050e1.jpg?width=1200"},"colorGalleries":{"Blush Botanical":["https://cdn.shopify.com/s/files/1/0445/4003/5222/files/16_806b9852-fef9-47a4-b8f6-6d2e859a88d5.jpg?width=1200","https://cdn.shopify.com/s/files/1/0445/4003/5222/files/7_79a20540-0080-4f06-929e-185a6d7050e1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0445/4003/5222/files/34.jpg?width=1200","https://cdn.shopify.com/s/files/1/0445/4003/5222/files/45.jpg?width=1200"]},"badge":"Gold Foil Edition","sizes":["A5 Hardcover · 192 Ruled Pages"],"colors":[{"name":"Blush Botanical","hex":"#FDA4AF","image":"https://cdn.shopify.com/s/files/1/0445/4003/5222/files/16_806b9852-fef9-47a4-b8f6-6d2e859a88d5.jpg?width=1200"}],"inStock":true,"stockQuantity":24,"artisanOrigin":"Bengaluru & Jaipur Press","highlights":["100 GSM bleed-resistant ivory stock","Gold-foiled hardbound spine"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isTrending":true,"featured":true,"sku":"VY-STAT-06","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-stat-07 | VY-STAT-07 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-stat-07',
    'stationery',
    'Serene Sage Mindful Gratitude & Daily Planner Notebook',
    849,
    20,
    'VY-STAT-07',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-stat-07","name":"Serene Sage Mindful Gratitude & Daily Planner Notebook","brand":"Kagzi Handmades","category":"stationery","subCategory":"Journals & Diaries","tagline":"Undated daily mindfulness & Ruled studio notebook with lay-flat binding","description":"Combines structured morning intention layouts with generous ruled pages on acid-free paper sourced from FSC-certified mills.","originalPrice":1299,"discountPrice":849,"discountPercent":35,"rating":4.89,"reviewCount":52,"images":["https://cdn.shopify.com/s/files/1/0445/4003/5222/files/22_e6ace11e-8aea-4e8e-aafa-839102f912c3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0445/4003/5222/files/1_6eec5e51-4a13-48e0-be3f-d9fc5b385887.jpg?width=1200","https://cdn.shopify.com/s/files/1/0445/4003/5222/files/42.jpg?width=1200","https://cdn.shopify.com/s/files/1/0445/4003/5222/files/43.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0445/4003/5222/files/22_e6ace11e-8aea-4e8e-aafa-839102f912c3.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0445/4003/5222/files/1_6eec5e51-4a13-48e0-be3f-d9fc5b385887.jpg?width=1200","colorImages":{"Serene Sage":"https://cdn.shopify.com/s/files/1/0445/4003/5222/files/22_e6ace11e-8aea-4e8e-aafa-839102f912c3.jpg?width=1200"},"colorHoverImages":{"Serene Sage":"https://cdn.shopify.com/s/files/1/0445/4003/5222/files/1_6eec5e51-4a13-48e0-be3f-d9fc5b385887.jpg?width=1200"},"colorGalleries":{"Serene Sage":["https://cdn.shopify.com/s/files/1/0445/4003/5222/files/22_e6ace11e-8aea-4e8e-aafa-839102f912c3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0445/4003/5222/files/1_6eec5e51-4a13-48e0-be3f-d9fc5b385887.jpg?width=1200","https://cdn.shopify.com/s/files/1/0445/4003/5222/files/42.jpg?width=1200","https://cdn.shopify.com/s/files/1/0445/4003/5222/files/43.jpg?width=1200"]},"badge":"Mindful Desk","sizes":["A5 Hardcover · 192 Pages"],"colors":[{"name":"Serene Sage","hex":"#6EE7B7","image":"https://cdn.shopify.com/s/files/1/0445/4003/5222/files/22_e6ace11e-8aea-4e8e-aafa-839102f912c3.jpg?width=1200"}],"inStock":true,"stockQuantity":20,"artisanOrigin":"Pune & Mumbai Press","highlights":["Thread-sewn lay-flat spine","Expandable inner keepsake pocket"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isNewArrival":true,"isBudgetFriendly":true,"sku":"VY-STAT-07","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-stat-08 | VY-STAT-08 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-stat-08',
    'stationery',
    'Wanderlust Illustrated Linen-Spine Travelogue & Sketchbook',
    999,
    19,
    'VY-STAT-08',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-stat-08","name":"Wanderlust Illustrated Linen-Spine Travelogue & Sketchbook","brand":"Kagzi Handmades","category":"stationery","subCategory":"Journals & Diaries","tagline":"Heavyweight 120 GSM cartridge-grade pages for travel memoirs and watercolors","description":"Capture train journeys, heritage architecture sketches, and culinary discoveries in an heirloom linen-spine travelogue.","originalPrice":1499,"discountPrice":999,"discountPercent":33,"rating":4.94,"reviewCount":61,"images":["https://cdn.shopify.com/s/files/1/0045/6061/7507/files/101-lpb-travel_baf568e2-fba4-4902-a605-3a32336ffc35.webp?width=1200","https://cdn.shopify.com/s/files/1/0045/6061/7507/files/2-lpb_20da7f27-0b1f-425c-bee0-eb6c55889128.webp?width=1200","https://cdn.shopify.com/s/files/1/0045/6061/7507/files/3-lpb_2b66a31e-8051-4894-bd3a-bb13d94dd72a.webp?width=1200","https://cdn.shopify.com/s/files/1/0045/6061/7507/files/4-lpb_e808bc75-505e-4af0-8ee3-76590cafcf3b.webp?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0045/6061/7507/files/101-lpb-travel_baf568e2-fba4-4902-a605-3a32336ffc35.webp?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0045/6061/7507/files/2-lpb_20da7f27-0b1f-425c-bee0-eb6c55889128.webp?width=1200","colorImages":{"Terracotta Postcard":"https://cdn.shopify.com/s/files/1/0045/6061/7507/files/101-lpb-travel_baf568e2-fba4-4902-a605-3a32336ffc35.webp?width=1200"},"colorHoverImages":{"Terracotta Postcard":"https://cdn.shopify.com/s/files/1/0045/6061/7507/files/2-lpb_20da7f27-0b1f-425c-bee0-eb6c55889128.webp?width=1200"},"colorGalleries":{"Terracotta Postcard":["https://cdn.shopify.com/s/files/1/0045/6061/7507/files/101-lpb-travel_baf568e2-fba4-4902-a605-3a32336ffc35.webp?width=1200","https://cdn.shopify.com/s/files/1/0045/6061/7507/files/2-lpb_20da7f27-0b1f-425c-bee0-eb6c55889128.webp?width=1200","https://cdn.shopify.com/s/files/1/0045/6061/7507/files/3-lpb_2b66a31e-8051-4894-bd3a-bb13d94dd72a.webp?width=1200","https://cdn.shopify.com/s/files/1/0045/6061/7507/files/4-lpb_e808bc75-505e-4af0-8ee3-76590cafcf3b.webp?width=1200"]},"badge":"Travel Collector","sizes":["B5 Travelogue · 160 Pages"],"colors":[{"name":"Terracotta Postcard","hex":"#C2410C","image":"https://cdn.shopify.com/s/files/1/0045/6061/7507/files/101-lpb-travel_baf568e2-fba4-4902-a605-3a32336ffc35.webp?width=1200"}],"inStock":true,"stockQuantity":19,"artisanOrigin":"New Delhi Studio","highlights":["120 GSM archival sketching & writing pages","Satin ribbon marker & ticket pouch"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBestseller":true,"sku":"VY-STAT-08","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-fit-06 | VY-FIT-06 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-fit-06',
    'fitness',
    'Handwoven Organic GOTS Cotton Restorative Savasana Yoga Blanket',
    2399,
    17,
    'VY-FIT-06',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-fit-06","name":"Handwoven Organic GOTS Cotton Restorative Savasana Yoga Blanket","brand":"Yogashala Craft","category":"fitness","subCategory":"Yoga Props","tagline":"Heavyweight breathable organic cotton weave for Iyengar shoulder-stand & savasana warmth","description":"Tightly woven on traditional looms from GOTS-certified unbleached organic cotton—folds into firm, supportive bolsters for Pranayama and restorative yoga.","originalPrice":3499,"discountPrice":2399,"discountPercent":31,"rating":4.95,"reviewCount":59,"images":["https://cdn.shopify.com/s/files/1/1371/3197/files/1_355cd410-1cb6-4e85-8f25-20dd63447c4a.png?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/organic-yoga-blanket-Scoria-Yoga-Blanket-Restorative_21f92483-5ea9-4bb1-adf8-43335a4f4601.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/5_4221642e-97a0-4d84-bd46-89795dbb2139.png?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/Thick-Cotton-Yoga-Blanket-6-WEB-SCORIA-Yoga-Organic-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/1371/3197/files/1_355cd410-1cb6-4e85-8f25-20dd63447c4a.png?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/1371/3197/files/organic-yoga-blanket-Scoria-Yoga-Blanket-Restorative_21f92483-5ea9-4bb1-adf8-43335a4f4601.jpg?width=1200","colorImages":{"Unbleached Kora Cotton":"https://cdn.shopify.com/s/files/1/1371/3197/files/1_355cd410-1cb6-4e85-8f25-20dd63447c4a.png?width=1200"},"colorHoverImages":{"Unbleached Kora Cotton":"https://cdn.shopify.com/s/files/1/1371/3197/files/organic-yoga-blanket-Scoria-Yoga-Blanket-Restorative_21f92483-5ea9-4bb1-adf8-43335a4f4601.jpg?width=1200"},"colorGalleries":{"Unbleached Kora Cotton":["https://cdn.shopify.com/s/files/1/1371/3197/files/1_355cd410-1cb6-4e85-8f25-20dd63447c4a.png?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/organic-yoga-blanket-Scoria-Yoga-Blanket-Restorative_21f92483-5ea9-4bb1-adf8-43335a4f4601.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/5_4221642e-97a0-4d84-bd46-89795dbb2139.png?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/Thick-Cotton-Yoga-Blanket-6-WEB-SCORIA-Yoga-Organic-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200"]},"badge":"GOTS Organic Cotton","sizes":["80 x 60 Inches · 1.6 kg"],"colors":[{"name":"Unbleached Kora Cotton","hex":"#E7E5E4","image":"https://cdn.shopify.com/s/files/1/1371/3197/files/1_355cd410-1cb6-4e85-8f25-20dd63447c4a.png?width=1200"}],"inStock":true,"stockQuantity":17,"artisanOrigin":"Pune Iyengar Prop Makers & Karur","highlights":["Firm fold holds shape under body weight","Machine-washable pre-shrunk organic cotton"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","featured":true,"isTrending":true,"sku":"VY-FIT-06","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-fit-07 | VY-FIT-07 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-fit-07',
    'fitness',
    'Crescent Pleated Buckwheat-Hull Zafu Dhyana Meditation Cushion',
    2699,
    15,
    'VY-FIT-07',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-fit-07","name":"Crescent Pleated Buckwheat-Hull Zafu Dhyana Meditation Cushion","brand":"Yogashala Craft","category":"fitness","subCategory":"Yoga Props","tagline":"Ergonomic pelvic-tilt crescent cushion filled with organic buckwheat hulls","description":"Elevates hips naturally in Sukhasana and Padmasana to keep the lumbar spine effortlessly upright during extended meditation sessions.","originalPrice":3999,"discountPrice":2699,"discountPercent":33,"rating":4.97,"reviewCount":82,"images":["https://cdn.shopify.com/s/files/1/1371/3197/files/COVER-Sage-Green-HQ-14-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/COVER-2-Sage-Green-HQ-14-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/Sage-Green-Web-8-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear_1a2b70a2-2bad-44f3-a9fd-53ab7ee185f4.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/Sage-Green-Web-2-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear_ee30d829-d22e-42ec-b881-b0ad8fc4e544.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/1371/3197/files/COVER-Sage-Green-HQ-14-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/1371/3197/files/COVER-2-Sage-Green-HQ-14-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200","colorImages":{"Forest Sage":"https://cdn.shopify.com/s/files/1/1371/3197/files/COVER-Sage-Green-HQ-14-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200"},"colorHoverImages":{"Forest Sage":"https://cdn.shopify.com/s/files/1/1371/3197/files/COVER-2-Sage-Green-HQ-14-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200"},"colorGalleries":{"Forest Sage":["https://cdn.shopify.com/s/files/1/1371/3197/files/COVER-Sage-Green-HQ-14-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/COVER-2-Sage-Green-HQ-14-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/Sage-Green-Web-8-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear_1a2b70a2-2bad-44f3-a9fd-53ab7ee185f4.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/Sage-Green-Web-2-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear_ee30d829-d22e-42ec-b881-b0ad8fc4e544.jpg?width=1200"]},"badge":"Dhyana Ergonomic","sizes":["16 x 12 x 5.5 Inches"],"colors":[{"name":"Forest Sage","hex":"#4D7C0F","image":"https://cdn.shopify.com/s/files/1/1371/3197/files/COVER-Sage-Green-HQ-14-SCORIA-Meditation-Cushion-Zafu-Pleats-Adjustable-Natural-Organic-Certified-GOTS-Cotton-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200"}],"inStock":true,"stockQuantity":15,"artisanOrigin":"Pune & Rishikesh","highlights":["Removable washable organic cotton outer cover","Built-in carry handle & adjustable loft zipper"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBestseller":true,"featured":true,"sku":"VY-FIT-07","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-fit-08 | VY-FIT-08 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-fit-08',
    'fitness',
    'Raw Flax Linen Rectangular Pranayama & Restorative Yoga Bolster',
    2999,
    14,
    'VY-FIT-08',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-fit-08","name":"Raw Flax Linen Rectangular Pranayama & Restorative Yoga Bolster","brand":"Yogashala Craft","category":"fitness","subCategory":"Yoga Props","tagline":"Firm spine-opening rectangular bolster for Supta Baddha Konasana & chest expansion","description":"Stuffed with clean organic cotton batting for balanced medium-firm thoracic support during deep breathwork and restorative evening flows.","originalPrice":4499,"discountPrice":2999,"discountPercent":33,"rating":4.94,"reviewCount":47,"images":["https://cdn.shopify.com/s/files/1/1371/3197/files/MAIN-Compact-Linen-Small-Bolster-12-HQ-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/MAIN-2-Compact-Linen-Small-Bolster-12-HQ-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/Compact-Linen-Small-Bolster-1-WEB-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/Compact-Linen-Small-Bolster-6-WEB-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/1371/3197/files/MAIN-Compact-Linen-Small-Bolster-12-HQ-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/1371/3197/files/MAIN-2-Compact-Linen-Small-Bolster-12-HQ-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200","colorImages":{"Raw Flax Linen":"https://cdn.shopify.com/s/files/1/1371/3197/files/MAIN-Compact-Linen-Small-Bolster-12-HQ-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200"},"colorHoverImages":{"Raw Flax Linen":"https://cdn.shopify.com/s/files/1/1371/3197/files/MAIN-2-Compact-Linen-Small-Bolster-12-HQ-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200"},"colorGalleries":{"Raw Flax Linen":["https://cdn.shopify.com/s/files/1/1371/3197/files/MAIN-Compact-Linen-Small-Bolster-12-HQ-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/MAIN-2-Compact-Linen-Small-Bolster-12-HQ-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/Compact-Linen-Small-Bolster-1-WEB-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/Compact-Linen-Small-Bolster-6-WEB-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200"]},"badge":"Pranayama Prop","sizes":["24 x 11 x 6 Inches"],"colors":[{"name":"Raw Flax Linen","hex":"#D6D3D1","image":"https://cdn.shopify.com/s/files/1/1371/3197/files/MAIN-Compact-Linen-Small-Bolster-12-HQ-20-SCORIA-Yoga-Bolster-Organic-Adjustable-Natural-Certified-GOTS-Cotton-Restorative-Best-USA-Canada-Sustainable-Yoga-Meditation-Props-Gear.jpg?width=1200"}],"inStock":true,"stockQuantity":14,"artisanOrigin":"Pune Wellness Guild, Maharashtra","highlights":["Breathable raw linen removable zip cover","Reinforced end-strap carry handles"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isNewArrival":true,"sku":"VY-FIT-08","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-essen-06 | VY-ESSEN-06 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-essen-06',
    'essentials',
    'Stone-Ground Heirloom Khapli Emmer Wheat Wholegrain Flour (2 kg)',
    649,
    32,
    'VY-ESSEN-06',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-essen-06","name":"Stone-Ground Heirloom Khapli Emmer Wheat Wholegrain Flour (2 kg)","brand":"Gir Gaushala Organics","category":"essentials","subCategory":"Ayurvedic Pantry & Spices","tagline":"Ancient low-gluten Maharashtra Khapli wheat slow-milled on low-RPM chakkis","description":"Cultivated on regenerative family farms in Maharashtra without chemical pesticides and stone-ground fresh in small batches for soft, nutty, high-fiber phulkas.","originalPrice":899,"discountPrice":649,"discountPercent":28,"rating":4.94,"reviewCount":184,"images":["https://cdn.shopify.com/s/files/1/2598/1404/files/Khapli_Atta_Ingredients_2kg.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/Khapli_Atta_Listing-08.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/KhapliAttaListing-05.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/KhapliAttaListing-03.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/2598/1404/files/Khapli_Atta_Ingredients_2kg.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/2598/1404/files/Khapli_Atta_Listing-08.jpg?width=1200","colorImages":{"Wholegrain Harvest":"https://cdn.shopify.com/s/files/1/2598/1404/files/Khapli_Atta_Ingredients_2kg.jpg?width=1200"},"colorHoverImages":{"Wholegrain Harvest":"https://cdn.shopify.com/s/files/1/2598/1404/files/Khapli_Atta_Listing-08.jpg?width=1200"},"colorGalleries":{"Wholegrain Harvest":["https://cdn.shopify.com/s/files/1/2598/1404/files/Khapli_Atta_Ingredients_2kg.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/Khapli_Atta_Listing-08.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/KhapliAttaListing-05.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/KhapliAttaListing-03.jpg?width=1200"]},"badge":"Ancient Grain","sizes":["2 kg Vacuum-Sealed Pack"],"colors":[{"name":"Wholegrain Harvest","hex":"#D97706","image":"https://cdn.shopify.com/s/files/1/2598/1404/files/Khapli_Atta_Ingredients_2kg.jpg?width=1200"}],"inStock":true,"stockQuantity":32,"artisanOrigin":"Solapur & Pune Belt, Maharashtra","highlights":["Naturally low glycemic index ancient emmer wheat","Cold-milled on traditional stone chakki"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isTrending":true,"isBestseller":true,"sku":"VY-ESSEN-06","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-essen-07 | VY-ESSEN-07 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-essen-07',
    'essentials',
    'Wood-Pressed Lakdi-Ghani Black Mustard Kachi Ghani Oil (1 Litre)',
    549,
    26,
    'VY-ESSEN-07',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-essen-07","name":"Wood-Pressed Lakdi-Ghani Black Mustard Kachi Ghani Oil (1 Litre)","brand":"Gir Gaushala Organics","category":"essentials","subCategory":"Ayurvedic Pantry & Spices","tagline":"Single-press heirloom Rajasthan black mustard oil in protective amber glass","description":"Extracted below 40°C on babul-wood kolhus without chemical solvents or refining—preserving pungent allyl isothiocyanate aroma and heart-healthy monounsaturated fats.","originalPrice":750,"discountPrice":549,"discountPercent":27,"rating":4.91,"reviewCount":96,"images":["https://cdn.shopify.com/s/files/1/2598/1404/files/MustardOilListingDOMTBIF_Artboard1-01.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/Mustard_Oil_Listing_DOM_TBIF_Artboard_1_copy_d82e0a34-b617-4a1c-9269-a1d7de127c17.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/Mustard_Oil_Listing_DOM_TBIF_Artboard_1_copy_8.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/Mustard_Oil_Listing_DOM_TBIF_Artboard_1_copy_4.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/2598/1404/files/MustardOilListingDOMTBIF_Artboard1-01.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/2598/1404/files/Mustard_Oil_Listing_DOM_TBIF_Artboard_1_copy_d82e0a34-b617-4a1c-9269-a1d7de127c17.jpg?width=1200","colorImages":{"Cold-Pressed Gold":"https://cdn.shopify.com/s/files/1/2598/1404/files/MustardOilListingDOMTBIF_Artboard1-01.jpg?width=1200"},"colorHoverImages":{"Cold-Pressed Gold":"https://cdn.shopify.com/s/files/1/2598/1404/files/Mustard_Oil_Listing_DOM_TBIF_Artboard_1_copy_d82e0a34-b617-4a1c-9269-a1d7de127c17.jpg?width=1200"},"colorGalleries":{"Cold-Pressed Gold":["https://cdn.shopify.com/s/files/1/2598/1404/files/MustardOilListingDOMTBIF_Artboard1-01.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/Mustard_Oil_Listing_DOM_TBIF_Artboard_1_copy_d82e0a34-b617-4a1c-9269-a1d7de127c17.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/Mustard_Oil_Listing_DOM_TBIF_Artboard_1_copy_8.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/Mustard_Oil_Listing_DOM_TBIF_Artboard_1_copy_4.jpg?width=1200"]},"badge":"Lakdi Ghani Pure","sizes":["1 Litre Glass Bottle"],"colors":[{"name":"Cold-Pressed Gold","hex":"#CA8A04","image":"https://cdn.shopify.com/s/files/1/2598/1404/files/MustardOilListingDOMTBIF_Artboard1-01.jpg?width=1200"}],"inStock":true,"stockQuantity":26,"artisanOrigin":"Alwar & Pune Organic Farms","highlights":["100% unrefined single-origin mustard seeds","Zero hexane or synthetic preservatives"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBudgetFriendly":true,"sku":"VY-ESSEN-07","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-essen-08 | VY-ESSEN-08 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-essen-08',
    'essentials',
    'GI-Tagged Buddha''s Gift Aromatic Kalanamak Heirloom Rice (2 kg)',
    799,
    21,
    'VY-ESSEN-08',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-essen-08","name":"GI-Tagged Buddha's Gift Aromatic Kalanamak Heirloom Rice (2 kg)","brand":"Pampore Royal Crops","category":"essentials","subCategory":"Ayurvedic Pantry & Spices","tagline":"Ancient Terai black-husked fragrant rice rich in iron, zinc, and antioxidants","description":"Revered since the Buddhist era for its intoxicating pandan-like aroma, fluffy texture, and naturally low glycemic index.","originalPrice":1099,"discountPrice":799,"discountPercent":27,"rating":4.95,"reviewCount":78,"images":["https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_Listing_Low_GI_Rice_2kg_Claims.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_Listing-04.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_Listing_Low_GI_Rice_2kg_Claims.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_Listing-04.jpg?width=1200","colorImages":{"Ivory Grain":"https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_Listing_Low_GI_Rice_2kg_Claims.jpg?width=1200"},"colorHoverImages":{"Ivory Grain":"https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_Listing-04.jpg?width=1200"},"colorGalleries":{"Ivory Grain":["https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_Listing_Low_GI_Rice_2kg_Claims.jpg?width=1200","https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_Listing-04.jpg?width=1200"]},"badge":"GI Heritage Rice","sizes":["2 kg Cotton-Pouch Pack"],"colors":[{"name":"Ivory Grain","hex":"#F5F5F4","image":"https://cdn.shopify.com/s/files/1/2598/1404/files/Low_GI_Rice_Listing_Low_GI_Rice_2kg_Claims.jpg?width=1200"}],"inStock":true,"stockQuantity":21,"artisanOrigin":"Siddharthnagar, Uttar Pradesh","highlights":["GI-certified heirloom Kalanamak harvest","Naturally rich in micronutrients & aroma"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","featured":true,"isNewArrival":true,"sku":"VY-ESSEN-08","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-gift-06 | VY-GIFT-06 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-gift-06',
    'gifting',
    'Utsav Gold-Foiled Luxe Home Sanctuary & Diffuser Gift Trunk',
    3199,
    20,
    'VY-GIFT-06',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-gift-06","name":"Utsav Gold-Foiled Luxe Home Sanctuary & Diffuser Gift Trunk","brand":"Vyora Royal Gifting","category":"gifting","subCategory":"Festive & Wedding Hampers","tagline":"Curated home fragrance reed diffuser, soy candle, and botanical hand-care suite","description":"Presented in an architectural gold-embossed festive keepsake box with satin ribbon—crafted for Diwali gifting, weddings, and milestone housewarmings.","originalPrice":4499,"discountPrice":3199,"discountPercent":29,"rating":4.96,"reviewCount":88,"images":["https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-10_d3e73aad-3593-47b3-9c99-e22c1bfcbbd5.jpg?width=1200","https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-11.jpg?width=1200","https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-12.jpg?width=1200","https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-13.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-10_d3e73aad-3593-47b3-9c99-e22c1bfcbbd5.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-11.jpg?width=1200","colorImages":{"Champagne & Crimson":"https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-10_d3e73aad-3593-47b3-9c99-e22c1bfcbbd5.jpg?width=1200"},"colorHoverImages":{"Champagne & Crimson":"https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-11.jpg?width=1200"},"colorGalleries":{"Champagne & Crimson":["https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-10_d3e73aad-3593-47b3-9c99-e22c1bfcbbd5.jpg?width=1200","https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-11.jpg?width=1200","https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-12.jpg?width=1200","https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-13.jpg?width=1200"]},"badge":"Festive Bestseller","sizes":["5-Piece Luxe Keepsake Trunk"],"colors":[{"name":"Champagne & Crimson","hex":"#9F1239","image":"https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-10_d3e73aad-3593-47b3-9c99-e22c1bfcbbd5.jpg?width=1200"}],"inStock":true,"stockQuantity":20,"artisanOrigin":"Indore & Pune Atelier","highlights":["100% vegan paraben-free botanical blends","Includes wax-sealed personalized greeting card"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isTrending":true,"isBestseller":true,"sku":"VY-GIFT-06","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-gift-07 | VY-GIFT-07 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-gift-07',
    'gifting',
    'Shubh Aarambh Festive Candle & Aromatic Bath Indulgence Hamper',
    2099,
    28,
    'VY-GIFT-07',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-gift-07","name":"Shubh Aarambh Festive Candle & Aromatic Bath Indulgence Hamper","brand":"Vyora Royal Gifting","category":"gifting","subCategory":"Festive & Wedding Hampers","tagline":"Hand-poured botanical soy candle paired with luxury bath & body elixirs","description":"Thoughtfully assembled in an ornate Indian festive gift box—an effortless expression of gratitude for clients, hosts, and loved ones.","originalPrice":2999,"discountPrice":2099,"discountPercent":30,"rating":4.92,"reviewCount":67,"images":["https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-01.jpg?width=1200","https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-02.jpg?width=1200","https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-03.jpg?width=1200","https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-04.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-01.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-02.jpg?width=1200","colorImages":{"Warm Marigold Gold":"https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-01.jpg?width=1200"},"colorHoverImages":{"Warm Marigold Gold":"https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-02.jpg?width=1200"},"colorGalleries":{"Warm Marigold Gold":["https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-01.jpg?width=1200","https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-02.jpg?width=1200","https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-03.jpg?width=1200","https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-04.jpg?width=1200"]},"badge":"Ready-to-Gift","sizes":["4-Piece Festive Gift Set"],"colors":[{"name":"Warm Marigold Gold","hex":"#D97706","image":"https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Warm-Wishes-ListingImage-Diwali-2026-01.jpg?width=1200"}],"inStock":true,"stockQuantity":28,"artisanOrigin":"Indore & Mumbai","highlights":["Hand-poured lead-free cotton wick candle","Gold-foiled festive gift sleeve"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBudgetFriendly":true,"sku":"VY-GIFT-07","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-gift-08 | VY-GIFT-08 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-gift-08',
    'gifting',
    'Madurai Jasmine & Sakura Blossom Home Ritual Gift Coffret',
    2699,
    21,
    'VY-GIFT-08',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-gift-08","name":"Madurai Jasmine & Sakura Blossom Home Ritual Gift Coffret","brand":"Vyora Royal Gifting","category":"gifting","subCategory":"Wellness & Beauty Boxes","tagline":"Night-blooming Indian mogra jasmine room mist, diffuser, and hand ritual set","description":"Evokes moonlit temple courtyards in bloom—an exquisite bridal trousseau, anniversary, or hostess gift box.","originalPrice":3799,"discountPrice":2699,"discountPercent":29,"rating":4.95,"reviewCount":54,"images":["https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-01.jpg?width=1200","https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-03.jpg?width=1200","https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-04.jpg?width=1200","https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-05.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-01.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-03.jpg?width=1200","colorImages":{"Petal Ivory & Rose":"https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-01.jpg?width=1200"},"colorHoverImages":{"Petal Ivory & Rose":"https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-03.jpg?width=1200"},"colorGalleries":{"Petal Ivory & Rose":["https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-01.jpg?width=1200","https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-03.jpg?width=1200","https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-04.jpg?width=1200","https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-05.jpg?width=1200"]},"badge":"Jasmine Edition","sizes":["4-Piece Floral Home Box"],"colors":[{"name":"Petal Ivory & Rose","hex":"#F43F5E","image":"https://cdn.shopify.com/s/files/1/0039/7308/7330/files/Sakura_Jasmine-ListingImage-2026-01.jpg?width=1200"}],"inStock":true,"stockQuantity":21,"artisanOrigin":"Madurai & Indore","highlights":["Infused with steam-distilled Indian jasmine","Botanical rigid collector's gift box"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isNewArrival":true,"featured":true,"sku":"VY-GIFT-08","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-men-04 | VY-MEN-04 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-men-04',
    'fashion',
    'Terracotta Lightweight Men''s Bomber Jacket',
    3799,
    16,
    'VY-MEN-04',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-men-04","name":"Terracotta Lightweight Men's Bomber Jacket","brand":"Vyora Contemporary","category":"fashion","subCategory":"Men's Jackets","tagline":"An easy layering piece with a clean modern shape","description":"A lightweight zip-front bomber with a stand collar, practical side pockets, and softly gathered cuffs and hem. Layer it over a tee or shirt for cool evenings and travel.","originalPrice":5499,"discountPrice":3799,"discountPercent":31,"rating":4.8,"reviewCount":26,"images":["https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=1200&q=85"],"primaryImage":"https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=1200&q=85","badge":"New Season","sizes":["S","M","L","XL","XXL"],"colors":[{"name":"Terracotta","hex":"#B96E54"}],"inStock":true,"stockQuantity":16,"fabricDetails":"Lightweight woven shell with a smooth lining","highlights":["Zip-front closure","Functional side pockets","Comfortable gathered cuffs and hem"],"isNewArrival":true,"sku":"VY-MEN-04","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-men-05 | VY-MEN-05 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-men-05',
    'footwear',
    'Crimson Court Low-Top Performance Sneakers',
    4499,
    18,
    'VY-MEN-05',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-men-05","name":"Crimson Court Low-Top Performance Sneakers","brand":"Vyora Sport","category":"footwear","subCategory":"Men's Footwear","tagline":"A lightweight lace-up sneaker with a bold court-inspired look","description":"A low-top lace-up sneaker with a cushioned sole and a clean athletic profile. Built for everyday casual wear, weekend walks, and relaxed street styling.","originalPrice":5999,"discountPrice":4499,"discountPercent":25,"rating":4.8,"reviewCount":37,"images":["https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=1200&q=85"],"primaryImage":"https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=1200&q=85","badge":"Street Essential","sizes":["EU 40","EU 41","EU 42","EU 43","EU 44"],"colors":[{"name":"Crimson Red","hex":"#B91C1C"}],"inStock":true,"stockQuantity":18,"highlights":["Cushioned everyday sole","Secure lace-up fit","Low-top versatile profile"],"isNewArrival":true,"sku":"VY-MEN-05","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-men-06 | VY-MEN-06 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-men-06',
    'fashion',
    'Heritage Chronograph Leather-Strap Watch',
    3299,
    14,
    'VY-MEN-06',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-men-06","name":"Heritage Chronograph Leather-Strap Watch","brand":"Vyora Accessories","category":"fashion","subCategory":"Men's Accessories","tagline":"A polished chronograph-inspired accent with a warm leather strap","description":"A classic round-dial watch styled with a polished metal case and a warm brown leather strap. A considered finishing touch for everyday tailoring and occasion wear.","originalPrice":4999,"discountPrice":3299,"discountPercent":34,"rating":4.7,"reviewCount":22,"images":["https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=1200&q=85"],"primaryImage":"https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=1200&q=85","badge":"Finishing Touch","colors":[{"name":"Brown Leather","hex":"#6B3F2A"}],"inStock":true,"stockQuantity":14,"highlights":["Round chronograph-inspired dial","Brown leather strap","Versatile polished finish"],"isNewArrival":true,"sku":"VY-MEN-06","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-men-07 | VY-MEN-07 | direct (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-men-07',
    'fashion',
    'Men''s Tailored Slim-Fit Black Trousers',
    2399,
    18,
    'VY-MEN-07',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-men-07","name":"Men's Tailored Slim-Fit Black Trousers","brand":"Vyora Tailoring","category":"fashion","subCategory":"Men's Trousers","tagline":"A polished, easy-to-style trouser for work and occasion wear","description":"Slim-fit black trousers with a clean tailored leg and a comfortable mid-rise shape. Pair them with a crisp shirt for the office or a relaxed tee for an understated evening look.","originalPrice":3499,"discountPrice":2399,"discountPercent":31,"rating":4.7,"reviewCount":19,"images":["https://images.unsplash.com/photo-1624835567150-0c530a20d8cc?auto=format&fit=crop&w=1200&q=85"],"primaryImage":"https://images.unsplash.com/photo-1624835567150-0c530a20d8cc?auto=format&fit=crop&w=1200&q=85","badge":"Tailored Essential","sizes":["30","32","34","36","38"],"colors":[{"name":"Black","hex":"#222222"}],"inStock":true,"stockQuantity":18,"fabricDetails":"Cotton-blend suiting fabric","highlights":["Slim tailored leg","Comfortable mid-rise fit","Easy office-to-evening styling"],"isNewArrival":true,"sku":"VY-MEN-07","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-fash-01 | VY-HIST-FASH-01 | remapped from vyo-fash-01 (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-fash-01',
    'fashion',
    'Varanasi Raw Silk Zari Embroidered Sherwani Set',
    19999,
    14,
    'VY-HIST-FASH-01',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-fash-01","name":"Varanasi Raw Silk Zari Embroidered Sherwani Set","brand":"Vyora Heritage Couture","category":"fashion","subCategory":"Men's Ethnic Wear","tagline":"Hand-loomed Mulberry silk adorned with antique dabka and zardozi work","description":"An ode to imperial Mughal artistry, this deep burgundy raw silk sherwani features intricate hand-embroidered dabka work along the mandarin collar, placket, and cuffs. Comes tailored with churidar trousers and a tissue stole with resham borders.","originalPrice":28999,"discountPrice":19999,"discountPercent":31,"rating":4.9,"reviewCount":84,"images":["https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_b392cb31-0b3a-4403-8f72-43706e3ea228.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_66a392b9-3af3-4fa3-b253-5c4b26de665a.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_12e3a674-85bb-4560-b97d-e9b229286209.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_65e3689e-e20e-417c-abd4-767781159e89.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_b392cb31-0b3a-4403-8f72-43706e3ea228.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_66a392b9-3af3-4fa3-b253-5c4b26de665a.jpg?width=1200","colorImages":{"Wine Burgundy":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_b392cb31-0b3a-4403-8f72-43706e3ea228.jpg?width=1200","Royal Ivory":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_3.jpg?width=1200","Midnight Navy":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-5599-7237-T306-01.jpg?width=1200"},"badge":"Heritage Handloom","sizes":["38 (S)","40 (M)","42 (L)","44 (XL)","46 (XXL)"],"colors":[{"name":"Wine Burgundy","hex":"#5B112B","image":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_b392cb31-0b3a-4403-8f72-43706e3ea228.jpg?width=1200"},{"name":"Royal Ivory","hex":"#FDFBF7","image":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_3.jpg?width=1200"},{"name":"Midnight Navy","hex":"#1E293B","image":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-5599-7237-T306-01.jpg?width=1200"}],"inStock":true,"stockQuantity":14,"artisanOrigin":"Varanasi Weavers Guild, Uttar Pradesh","fabricDetails":"100% Pure Katan Raw Silk with metallic copper zari thread","dimensions":"Sherwani Length: 44 inches · Churidar Length: 42 inches","weight":"1.4 kg (Set)","careInstructions":["Strictly Dry Clean Only","Store in muslin cloth wrapper","Iron with low heat steam"],"highlights":["Pure handloom silk certified by Silk Mark India","Includes matching pleated tissue dupatta","Handcrafted brass buttons with mother of pearl inlay","Tailored fit with comfort satin lining"],"warranty":"Lifetime Handloom Zari Authenticity Guarantee","returnPolicy":"7-Day Doorstep Reverse Pickup & Free Replacement","qaList":[{"id":"qa-1","question":"Does the sherwani set include pants and stole?","answer":"Yes, it is a complete 3-piece set comprising the tailored raw silk sherwani, cotton-silk churidar pants, and coordinating embroidered tissue stole.","askedBy":"Devendra P.","date":"18 Oct 2026"}],"frequentlyBoughtTogetherIds":["vyo-hist-foot-01","vyo-hist-jewel-01"],"featured":true,"isBestseller":true,"colorHoverImages":{"Wine Burgundy":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_66a392b9-3af3-4fa3-b253-5c4b26de665a.jpg?width=1200","Royal Ivory":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_2_51e0f5c8-e49f-4b9e-8c2b-0534489f282f.jpg?width=1200","Midnight Navy":"https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-5599-7237-T306-02.jpg?width=1200"},"colorGalleries":{"Wine Burgundy":["https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_b392cb31-0b3a-4403-8f72-43706e3ea228.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_66a392b9-3af3-4fa3-b253-5c4b26de665a.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_12e3a674-85bb-4560-b97d-e9b229286209.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/file_65e3689e-e20e-417c-abd4-767781159e89.jpg?width=1200"],"Royal Ivory":["https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_2_51e0f5c8-e49f-4b9e-8c2b-0534489f282f.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_4.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-7018-C101_5.jpg?width=1200"],"Midnight Navy":["https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-5599-7237-T306-01.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-5599-7237-T306-02.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-5599-7237-T306-03.jpg?width=1200","https://cdn.shopify.com/s/files/1/0496/1003/1256/files/KA-5599-7237-T306-04.jpg?width=1200"]},"sku":"VY-HIST-FASH-01","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-fash-07 | VY-HIST-FASH-07 | remapped from vyo-fash-07 (ARCHIVED) -- Overlaps existing Kashi Pure Katan Silk Banarasi Saree in fashion
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-fash-07',
    'fashion',
    'Kashi Pure Katan Silk Zari Shikaargah Banarasi Saree',
    23999,
    9,
    'VY-HIST-FASH-07',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-fash-07","name":"Kashi Pure Katan Silk Zari Shikaargah Banarasi Saree","brand":"Vyora Heritage Looms","category":"fashion","subCategory":"Sarees & Weaves","tagline":"GI-tagged Varanasi kadhua weave in pure mulberry katan silk with antique gold zari","description":"Woven over 21 days on traditional Varanasi pit-looms, this heirloom Katan silk Banarasi saree showcases intricate kadhua floral jaal and royal pallu borders. Accompanied by an unstitched pure silk zari-bordered blouse piece and Silk Mark certificate.","originalPrice":34500,"discountPrice":23999,"discountPercent":30,"rating":4.97,"reviewCount":128,"images":["https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree15.jpg?width=1200","https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree70.jpg?width=1200","https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree69.jpg?width=1200","https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree16.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree15.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree70.jpg?width=1200","colorImages":{"Sindoor Crimson":"https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree15.jpg?width=1200","Panna Emerald":"https://cdn.shopify.com/s/files/1/1224/2138/files/17DarkGreenPKSRoopaSonaGoldZariEmbossWeaveJaalSareeTILFI2279.jpg?width=1200"},"colorHoverImages":{"Sindoor Crimson":"https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree70.jpg?width=1200","Panna Emerald":"https://cdn.shopify.com/s/files/1/1224/2138/files/17DarkGreenPKSRoopaSonaGoldZariEmbossWeaveJaalSareeTILFI2257.jpg?width=1200"},"colorGalleries":{"Sindoor Crimson":["https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree15.jpg?width=1200","https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree70.jpg?width=1200","https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree69.jpg?width=1200","https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree16.jpg?width=1200"],"Panna Emerald":["https://cdn.shopify.com/s/files/1/1224/2138/files/17DarkGreenPKSRoopaSonaGoldZariEmbossWeaveJaalSareeTILFI2279.jpg?width=1200","https://cdn.shopify.com/s/files/1/1224/2138/files/17DarkGreenPKSRoopaSonaGoldZariEmbossWeaveJaalSareeTILFI2257.jpg?width=1200","https://cdn.shopify.com/s/files/1/1224/2138/files/17DarkGreenPKSRoopaSonaGoldZariEmbossWeaveJaalSareeTILFI2271.jpg?width=1200","https://cdn.shopify.com/s/files/1/1224/2138/files/17DarkGreenPKSRoopaSonaGoldZariEmbossWeaveJaalSareeTILFI2255.jpg?width=1200"]},"badge":"Silk Mark Certified","sizes":["5.5m Saree + 0.9m Unstitched Blouse"],"colors":[{"name":"Sindoor Crimson","hex":"#991B1B","image":"https://cdn.shopify.com/s/files/1/1224/2138/products/SKAKJRD10056Red_Hera_PureKatanSilkKadwaGoldRoseBootaJanglaSaree15.jpg?width=1200"},{"name":"Panna Emerald","hex":"#065F46","image":"https://cdn.shopify.com/s/files/1/1224/2138/files/17DarkGreenPKSRoopaSonaGoldZariEmbossWeaveJaalSareeTILFI2279.jpg?width=1200"}],"inStock":true,"stockQuantity":9,"artisanOrigin":"Madanpura Loom Cluster, Varanasi","fabricDetails":"100% Pure Mulberry Katan Silk with Tested Zari","dimensions":"Length: 6.4 meters (including blouse piece) · Width: 45 inches","weight":"780 g","careInstructions":["Dry Clean Only","Refold every 3 months in pure cotton mulmul cloth"],"highlights":["Authentic Kadhua technique with zero float threads on reverse","Includes official Silk Mark India hologram tag","Rich zari pallu with traditional Banarasi tassels","Passed 3-stage loom master inspection"],"warranty":"Lifetime Silk Purity & Zari Authenticity Certificate","returnPolicy":"7-Day Insured Doorstep Reverse Pickup","frequentlyBoughtTogetherIds":["vyo-hist-jewel-01","vyo-hist-bags-02"],"featured":true,"isBestseller":true,"isTrending":true,"sku":"VY-HIST-FASH-07","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-fash-02 | VY-HIST-FASH-02 | remapped from vyo-fash-02 (ARCHIVED) -- Swapped/remapped image duplicate: live "Jaipur Zardozi Organza Bridal Lehenga" (vyo-fash-03) already uses this product's primary image
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-fash-02',
    'fashion',
    'Gulabi Rose Petal Banarasi Organza Lehenga',
    29500,
    8,
    'VY-HIST-FASH-02',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-fash-02","name":"Gulabi Rose Petal Banarasi Organza Lehenga","brand":"Vyora Bridal Atelier","category":"fashion","subCategory":"Women's Ethnic Wear","tagline":"Tissue organza woven with real silver meenakari booti and gota patti borders","description":"Evoking the blooming rose gardens of Udaipur, this lightweight organza lehenga is detailed with intricate badla wirework, resham floral jaal, and an artisan-crafted scalloped blouse.","originalPrice":42000,"discountPrice":29500,"discountPercent":30,"rating":4.95,"reviewCount":112,"images":["https://cdn.shopify.com/s/files/1/2542/7564/files/3_efd2de2d-6d00-4028-ada4-76c4aec272af.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/2_a972645b-7053-4a43-a8ec-08d1e9061e09.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/1_9b5cd805-7417-4f6d-9115-15a2b7c520fb.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/4_7858e465-e095-4859-a374-f521b65bee59.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/2542/7564/files/3_efd2de2d-6d00-4028-ada4-76c4aec272af.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/2542/7564/files/2_a972645b-7053-4a43-a8ec-08d1e9061e09.jpg?width=1200","colorImages":{"Rose Quartz":"https://cdn.shopify.com/s/files/1/2542/7564/files/3_efd2de2d-6d00-4028-ada4-76c4aec272af.jpg?width=1200","Blush Champagne":"https://cdn.shopify.com/s/files/1/2542/7564/files/2_8ea4c18b-2f29-4698-9d03-b06868541ed1.jpg?width=1200"},"badge":"Exclusive Couture","sizes":["XS (32)","S (34)","M (36)","L (38)","Custom Fit"],"colors":[{"name":"Rose Quartz","hex":"#E11D48","image":"https://cdn.shopify.com/s/files/1/2542/7564/files/3_efd2de2d-6d00-4028-ada4-76c4aec272af.jpg?width=1200"},{"name":"Blush Champagne","hex":"#F3ECE7","image":"https://cdn.shopify.com/s/files/1/2542/7564/files/2_8ea4c18b-2f29-4698-9d03-b06868541ed1.jpg?width=1200"}],"inStock":true,"stockQuantity":8,"artisanOrigin":"Kotwara & Varanasi Artisans","fabricDetails":"Pure Pure Kora Organza & Chanderi Tissue with Silk Lining","dimensions":"Lehenga Gher: 6.5 meters · Blouse fabric: 1 meter","weight":"1.8 kg","careInstructions":["Dry Clean Only","Air dry in shade","Do not perfume directly"],"highlights":["Handcrafted Gota Patti borders from Jaipur","Lightweight construction for effortless movement","Includes unstitched blouse piece with designer neckline template","Double layered can-can volume flare"],"warranty":"Certificate of Authentic Silk Mark included","returnPolicy":"7-Day Return with free concierge pickup","frequentlyBoughtTogetherIds":["vyo-hist-jewel-01","vyo-hist-foot-02"],"featured":true,"isBestseller":true,"colorHoverImages":{"Rose Quartz":"https://cdn.shopify.com/s/files/1/2542/7564/files/2_a972645b-7053-4a43-a8ec-08d1e9061e09.jpg?width=1200","Blush Champagne":"https://cdn.shopify.com/s/files/1/2542/7564/files/3_a46fbe5a-0a3e-438d-931d-20f1bec19723.jpg?width=1200"},"colorGalleries":{"Rose Quartz":["https://cdn.shopify.com/s/files/1/2542/7564/files/3_efd2de2d-6d00-4028-ada4-76c4aec272af.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/2_a972645b-7053-4a43-a8ec-08d1e9061e09.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/1_9b5cd805-7417-4f6d-9115-15a2b7c520fb.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/4_7858e465-e095-4859-a374-f521b65bee59.jpg?width=1200"],"Blush Champagne":["https://cdn.shopify.com/s/files/1/2542/7564/files/2_8ea4c18b-2f29-4698-9d03-b06868541ed1.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/3_a46fbe5a-0a3e-438d-931d-20f1bec19723.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/5_0dbdb523-8f78-4ede-b8e4-b43fc333002c.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/6_6025d49e-8956-4066-b847-384565f7450b.jpg?width=1200"]},"sku":"VY-HIST-FASH-02","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-fash-03 | VY-HIST-FASH-03 | remapped from vyo-fash-03 (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-fash-03',
    'fashion',
    'Chanderi Silk Flared Anarkali with Zari Yoke',
    4999,
    28,
    'VY-HIST-FASH-03',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-fash-03","name":"Chanderi Silk Flared Anarkali with Zari Yoke","brand":"Rangrez Studio","category":"fashion","subCategory":"Kurtis & Suits","tagline":"Handspun Chanderi gossamer fabric with antique copper foil work","description":"A breathable festive silhouette engineered for day-long celebrations. Crafted from lightweight Chanderi silk with hand-tucked kalis, paired with straight cotton silk pants and a woven zari pallu dupatta.","originalPrice":8999,"discountPrice":4999,"discountPercent":44,"rating":4.8,"reviewCount":67,"images":["https://cdn.shopify.com/s/files/1/2542/7564/files/1_de75a08f-c5c2-4dfe-b0fa-8b4283cc3383.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/2_afcc4950-f108-4963-9e20-31a21795a85e.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/3_aaa38235-b37f-48f4-8d3e-ea732179d0ae.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/4_f6e8e9e6-95d6-4318-93b7-9feb0ee3f82d.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/2542/7564/files/1_de75a08f-c5c2-4dfe-b0fa-8b4283cc3383.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/2542/7564/files/2_afcc4950-f108-4963-9e20-31a21795a85e.jpg?width=1200","colorImages":{"Plum Wine":"https://cdn.shopify.com/s/files/1/2542/7564/files/1_de75a08f-c5c2-4dfe-b0fa-8b4283cc3383.jpg?width=1200","Ochre Mustard":"https://cdn.shopify.com/s/files/1/2542/7564/files/1_104dcc08-6b49-4fe4-aa9f-ab23d406175f.jpg?width=1200","Sage Mint":"https://cdn.shopify.com/s/files/1/2542/7564/files/2_232aaea5-8fec-45dc-897c-73bc436c4130.jpg?width=1200"},"badge":"Festive Must-Have","sizes":["XS","S","M","L","XL","XXL"],"colors":[{"name":"Plum Wine","hex":"#4A0E17","image":"https://cdn.shopify.com/s/files/1/2542/7564/files/1_de75a08f-c5c2-4dfe-b0fa-8b4283cc3383.jpg?width=1200"},{"name":"Ochre Mustard","hex":"#D97706","image":"https://cdn.shopify.com/s/files/1/2542/7564/files/1_104dcc08-6b49-4fe4-aa9f-ab23d406175f.jpg?width=1200"},{"name":"Sage Mint","hex":"#059669","image":"https://cdn.shopify.com/s/files/1/2542/7564/files/2_232aaea5-8fec-45dc-897c-73bc436c4130.jpg?width=1200"}],"inStock":true,"stockQuantity":28,"artisanOrigin":"Chanderi, Madhya Pradesh","fabricDetails":"Handloom Chanderi Cotton-Silk blend with micro-modal lining","dimensions":"Kurta Length: 48 inches · Pant Length: 38 inches","weight":"650 g","careInstructions":["Gentle dry clean or cold hand wash with mild detergent"],"highlights":["32-kali flared cut giving royal swirl","Deep side pockets on both sides of pants","Hand block printed organza border","Concealed nursing/comfort zipper"],"isFlashSale":true,"isTrending":true,"colorHoverImages":{"Plum Wine":"https://cdn.shopify.com/s/files/1/2542/7564/files/2_afcc4950-f108-4963-9e20-31a21795a85e.jpg?width=1200","Ochre Mustard":"https://cdn.shopify.com/s/files/1/2542/7564/files/2_220d4bed-1e2a-4b69-b350-1cafbfab48e6.jpg?width=1200","Sage Mint":"https://cdn.shopify.com/s/files/1/2542/7564/files/1_132dc69e-c63e-4bac-b574-c22232ebd2e6.jpg?width=1200"},"colorGalleries":{"Plum Wine":["https://cdn.shopify.com/s/files/1/2542/7564/files/1_de75a08f-c5c2-4dfe-b0fa-8b4283cc3383.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/2_afcc4950-f108-4963-9e20-31a21795a85e.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/3_aaa38235-b37f-48f4-8d3e-ea732179d0ae.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/4_f6e8e9e6-95d6-4318-93b7-9feb0ee3f82d.jpg?width=1200"],"Ochre Mustard":["https://cdn.shopify.com/s/files/1/2542/7564/files/1_104dcc08-6b49-4fe4-aa9f-ab23d406175f.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/2_220d4bed-1e2a-4b69-b350-1cafbfab48e6.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/3_6e173967-e642-4b77-ab77-b0bc0bcae2bf.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/4_083af45a-d96f-45b1-9dc5-4423f448cd7b.jpg?width=1200"],"Sage Mint":["https://cdn.shopify.com/s/files/1/2542/7564/files/2_232aaea5-8fec-45dc-897c-73bc436c4130.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/1_132dc69e-c63e-4bac-b574-c22232ebd2e6.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/3_32bf537f-d09c-4055-a578-81068a2994d0.jpg?width=1200","https://cdn.shopify.com/s/files/1/2542/7564/files/4_19f860d3-71f0-45e3-b60c-96c8615a6faa.jpg?width=1200"]},"sku":"VY-HIST-FASH-03","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-jewel-01 | VY-HIST-JEWEL-01 | remapped from vyo-jewel-01 (ARCHIVED) -- Self-image duplicate of preserved live product "Maharani Uncut Polki Emerald Choker" (vyo-jewel-01)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-jewel-01',
    'jewellery',
    'Padmavati Royal Polki & Zambian Emerald Choker Set',
    11999,
    12,
    'VY-HIST-JEWEL-01',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-jewel-01","name":"Padmavati Royal Polki & Zambian Emerald Choker Set","brand":"Vyora Royal Jewels","category":"jewellery","subCategory":"Necklace Sets","tagline":"22K Gold Vermeil with uncut synthetic Polki diamonds and natural emerald drops","description":"Drawing inspiration from Rajputana royalty, this architectural choker is handset with sparkling uncut Polki stones in 22-karat gold dipped brass, finished with clusters of emerald green quartz drops and matching chandbali earrings.","originalPrice":18500,"discountPrice":11999,"discountPercent":35,"rating":4.92,"reviewCount":94,"images":["https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_a7e6a730-462b-479e-930d-2bf06e779c3d.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_7e37f66c-057b-456e-ac9a-b5d0011e3db8.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_df354b1d-b2cb-439b-b61e-c8b02ff29457.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_2.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_a7e6a730-462b-479e-930d-2bf06e779c3d.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_7e37f66c-057b-456e-ac9a-b5d0011e3db8.jpg?width=1200","colorImages":{"Emerald & Antique Gold":"https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_a7e6a730-462b-479e-930d-2bf06e779c3d.jpg?width=1200","Ruby Wine & Gold":"https://cdn.shopify.com/s/files/1/0232/5737/files/PRZ3694XC6_0bd94e79-a3a3-4a1d-86b9-fab62434417a.jpg?width=1200"},"badge":"Crafted in Jaipur","sizes":["Adjustable Silk Dori (Universal)"],"colors":[{"name":"Emerald & Antique Gold","hex":"#059669","image":"https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_a7e6a730-462b-479e-930d-2bf06e779c3d.jpg?width=1200"},{"name":"Ruby Wine & Gold","hex":"#991B1B","image":"https://cdn.shopify.com/s/files/1/0232/5737/files/PRZ3694XC6_0bd94e79-a3a3-4a1d-86b9-fab62434417a.jpg?width=1200"}],"inStock":true,"stockQuantity":12,"artisanOrigin":"Johari Bazaar, Jaipur, Rajasthan","fabricDetails":"92.5 Sterling Silver Base with 2.5 Micron 22K Gold Plating","dimensions":"Choker Width: 4.5 cm · Earring Drop: 6.8 cm","weight":"124 g (Choker + Earrings)","careInstructions":["Keep away from perfumes, hairsprays, and moisture","Wipe with soft chamois cloth"],"highlights":["Hallmarked 925 silver base with authenticity card","Includes matching earrings & maang tikka","Adjustable hand-braided golden silk dori thread","Lifetime plating warranty from Vyora"],"warranty":"Lifetime Plating & Stone Retightening Guarantee","returnPolicy":"7-Day Return with Tamper Seal Intact","frequentlyBoughtTogetherIds":["vyo-hist-jewel-02","vyo-hist-fash-02"],"featured":true,"isBestseller":true,"colorHoverImages":{"Emerald & Antique Gold":"https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_7e37f66c-057b-456e-ac9a-b5d0011e3db8.jpg?width=1200","Ruby Wine & Gold":"https://cdn.shopify.com/s/files/1/0232/5737/files/PRZ3694XC.jpg?width=1200"},"colorGalleries":{"Emerald & Antique Gold":["https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_a7e6a730-462b-479e-930d-2bf06e779c3d.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_7e37f66c-057b-456e-ac9a-b5d0011e3db8.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_df354b1d-b2cb-439b-b61e-c8b02ff29457.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/FNX3613X_2.jpg?width=1200"],"Ruby Wine & Gold":["https://cdn.shopify.com/s/files/1/0232/5737/files/PRZ3694XC6_0bd94e79-a3a3-4a1d-86b9-fab62434417a.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/PRZ3694XC.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/files/PRZ3694XC6_2_671db4c9-47b6-4cc7-a1ad-9efc9c0475db.jpg?width=1200"]},"sku":"VY-HIST-JEWEL-01","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-jewel-02 | VY-HIST-JEWEL-02 | remapped from vyo-jewel-02 (ARCHIVED) -- Swapped/remapped image duplicate: live "Navratna 925 Silver Royal Kada" (vyo-jewel-03) already uses this product's primary image
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-jewel-02',
    'jewellery',
    'Temple Arch Lakshmi Navratna Kadas (Pair)',
    4299,
    18,
    'VY-HIST-JEWEL-02',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-jewel-02","name":"Temple Arch Lakshmi Navratna Kadas (Pair)","brand":"Dakshin Heritage","category":"jewellery","subCategory":"Bangles & Bracelets","tagline":"Nakshi hand-carved motifs featuring Goddess Lakshmi seated on a lotus","description":"Solid brass bangles handcrafted using ancient lost-wax casting technique, etched with the 9 auspicious planetary gemstones (Navratna) and intricate South Indian temple engravings.","originalPrice":7200,"discountPrice":4299,"discountPercent":40,"rating":4.88,"reviewCount":46,"images":["https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066119.jpg?width=1200","https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066120.jpg?width=1200","https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066121.jpg?width=1200","https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066122.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066119.jpg?width=1200","badge":"Temple Jewellery","sizes":["2.4 (Small)","2.6 (Medium)","2.8 (Large)"],"colors":[{"name":"Matte Antique Gold","hex":"#C59B27","image":"https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066119.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Madurai & Thrissur Silversmiths","fabricDetails":"Copper-Brass Alloy with Matte Antique 24K Micro-Gold Electroplate","weight":"82 g (Pair)","careInstructions":["Store in zip lock velvet pouch provided"],"highlights":["Screw-lock hinge opening for easy wearing","Hypoallergenic lead and nickel free","Hand-chiseled lotus floral engravings"],"secondaryImage":"https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066120.jpg?width=1200","colorImages":{"Matte Antique Gold":"https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066119.jpg?width=1200"},"colorHoverImages":{"Matte Antique Gold":"https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066120.jpg?width=1200"},"colorGalleries":{"Matte Antique Gold":["https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066119.jpg?width=1200","https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066120.jpg?width=1200","https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066121.jpg?width=1200","https://cdn.shopify.com/s/files/1/0796/1959/files/temple-kada-silver-temple-kada-148601-1128066122.jpg?width=1200"]},"sku":"VY-HIST-JEWEL-02","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-jewel-03 | VY-HIST-JEWEL-03 | remapped from vyo-jewel-03 (ARCHIVED) -- Swapped/remapped image duplicate: live "Hyderabadi Nizami Baroque Pearl Jhumkas" (vyo-jewel-02) already uses this product's primary image
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-jewel-03',
    'jewellery',
    'Nizam Jhumka Earrings with Baroque Pearl Drops',
    3199,
    34,
    'VY-HIST-JEWEL-03',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-jewel-03","name":"Nizam Jhumka Earrings with Baroque Pearl Drops","brand":"Vyora Royal Jewels","category":"jewellery","subCategory":"Earrings","tagline":"Layered filigree domes dripping with freshwater seed pearls","description":"Inspired by the historic Hyderabadi jewel vaults, these double-tier jhumkas combine floral kundan studs with filigree bell domes and clusters of lustrous natural freshwater pearls.","originalPrice":5500,"discountPrice":3199,"discountPercent":42,"rating":4.9,"reviewCount":78,"images":["https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL9678copycopy.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL0467.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL9679copycopy.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL9678copycopy.jpg?width=1200","badge":"Bestseller","sizes":["One Size (7.5 cm drop)"],"colors":[{"name":"Pearl & Champagne Gold","hex":"#FAF6F2","image":"https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL9678copycopy.jpg?width=1200"}],"inStock":true,"stockQuantity":34,"artisanOrigin":"Charminar Pearl Artisans, Hyderabad","fabricDetails":"Cultured Freshwater Pearls & Gold-Toned Alloy","weight":"22 g (Pair)","careInstructions":["Do not expose to alcohol-based perfumes"],"highlights":["Comfort push-back closure with silicone grip","Natural AAA grade seed pearls"],"isFlashSale":true,"secondaryImage":"https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL0467.jpg?width=1200","colorImages":{"Pearl & Champagne Gold":"https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL9678copycopy.jpg?width=1200"},"colorHoverImages":{"Pearl & Champagne Gold":"https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL0467.jpg?width=1200"},"colorGalleries":{"Pearl & Champagne Gold":["https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL9678copycopy.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL0467.jpg?width=1200","https://cdn.shopify.com/s/files/1/0232/5737/products/IMGL9679copycopy.jpg?width=1200"]},"sku":"VY-HIST-JEWEL-03","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-beauty-01 | VY-HIST-BEAUTY-01 | remapped from vyo-beauty-01 (ARCHIVED) -- Self-image duplicate of preserved live product "24K Swarna Kumkumadi Night Elixir" (vyo-beauty-01)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-beauty-01',
    'beauty',
    'Kumkumadi Tailam Miraculous Saffron Glow Elixir (30ml)',
    2299,
    45,
    'VY-HIST-BEAUTY-01',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-beauty-01","name":"Kumkumadi Tailam Miraculous Saffron Glow Elixir (30ml)","brand":"Vaidya Pure Ayurveda","category":"beauty","subCategory":"Skincare","tagline":"Authentic 26-herb Ayurvedic formulation infused with Kashmiri Mogra Saffron","description":"Cold-pressed goat milk and sesame oil infused with Grade-1 Kashmiri saffron, lotus stamen, sandalwood, and licorice. Clinical trials reveal 94% improved radiance and reduction in dark spots within 14 nights.","originalPrice":3200,"discountPrice":2299,"discountPercent":28,"rating":4.93,"reviewCount":310,"images":["https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_KumKumadi_Tailam_Oil_1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_KumKumadi_Tailam_Oil_2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/3_KumKumadi_Tailam_Oil_3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/4_KumKumadi_Tailam_Oil_4.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_KumKumadi_Tailam_Oil_1.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_KumKumadi_Tailam_Oil_2.jpg?width=1200","badge":"100% Ayurvedic Certified","sizes":["30ml Dropper Bottle","50ml Luxury Flacon"],"colors":[{"name":"Golden Saffron","hex":"#EAB308","image":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_KumKumadi_Tailam_Oil_1.jpg?width=1200"}],"inStock":true,"stockQuantity":45,"artisanOrigin":"Vaidyashala, Kottakkal, Kerala","fabricDetails":"100% Natural cold pressed oils & medicinal botanicals","weight":"30 ml / 1.0 fl oz","careInstructions":["Store in cool dark place away from direct sunlight"],"highlights":["Ayush Ministry GMP Certified","Zero mineral oils, parabens, or synthetic fragrance","Rich in antioxidants for overnight cellular regeneration"],"frequentlyBoughtTogetherIds":["vyo-hist-beauty-02","vyo-hist-beauty-03"],"featured":true,"isBestseller":true,"colorImages":{"Golden Saffron":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_KumKumadi_Tailam_Oil_1.jpg?width=1200"},"colorHoverImages":{"Golden Saffron":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_KumKumadi_Tailam_Oil_2.jpg?width=1200"},"colorGalleries":{"Golden Saffron":["https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1_KumKumadi_Tailam_Oil_1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_KumKumadi_Tailam_Oil_2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/3_KumKumadi_Tailam_Oil_3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/4_KumKumadi_Tailam_Oil_4.jpg?width=1200"]},"sku":"VY-HIST-BEAUTY-01","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-beauty-02 | VY-HIST-BEAUTY-02 | remapped from vyo-beauty-02 (ARCHIVED) -- Swapped/remapped image duplicate: live "Pushkar Damask Rose & Vetiver Facial Mist" (vyo-beauty-03) already uses this product's primary image
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-beauty-02',
    'beauty',
    'Kannauj Rose Water & Sandalwood Mist (200ml)',
    899,
    60,
    'VY-HIST-BEAUTY-02',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-beauty-02","name":"Kannauj Rose Water & Sandalwood Mist (200ml)","brand":"Sugandhi Kannauj","category":"beauty","subCategory":"Body & Fragrance","tagline":"Steam-distilled in traditional copper deg-bapka stills from Indian Damask roses","description":"Pure Kannauj hydrosol harvested at dawn when rose oil content peaks. Uplifts skin hydration, tightens pores, and envelops the senses in nostalgic natural luxury.","originalPrice":1499,"discountPrice":899,"discountPercent":40,"rating":4.86,"reviewCount":182,"images":["https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1Rosewater1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_Rosewater_listing_image.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/3_Rosewater_listing_image.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/4_Rosewater_listing_image.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1Rosewater1.jpg?width=1200","badge":"Artisanal Distillation","sizes":["200ml Amber Glass Spray"],"colors":[{"name":"Rose Petal","hex":"#FB7185","image":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1Rosewater1.jpg?width=1200"}],"inStock":true,"stockQuantity":60,"artisanOrigin":"Kannauj Perfumers, Uttar Pradesh","weight":"200 ml","careInstructions":["Refrigerate for an invigorating cool spritz"],"highlights":["Free from chemical preservatives and alcohols","Balances skin pH instantly after cleansing"],"isBudgetFriendly":true,"secondaryImage":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_Rosewater_listing_image.jpg?width=1200","colorImages":{"Rose Petal":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1Rosewater1.jpg?width=1200"},"colorHoverImages":{"Rose Petal":"https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_Rosewater_listing_image.jpg?width=1200"},"colorGalleries":{"Rose Petal":["https://cdn.shopify.com/s/files/1/0618/3246/2410/files/1Rosewater1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/2_Rosewater_listing_image.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/3_Rosewater_listing_image.jpg?width=1200","https://cdn.shopify.com/s/files/1/0618/3246/2410/files/4_Rosewater_listing_image.jpg?width=1200"]},"sku":"VY-HIST-BEAUTY-02","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-beauty-03 | VY-HIST-BEAUTY-03 | remapped from vyo-beauty-03 (ARCHIVED) -- Swapped/remapped image duplicate: live "Kannauj Aged Assam Oudh Extrait de Parfum" (vyo-beauty-02) already uses this product's primary image
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-beauty-03',
    'beauty',
    'Royal Oudh & Amber Extrait de Parfum (50ml)',
    3890,
    15,
    'VY-HIST-BEAUTY-03',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-beauty-03","name":"Royal Oudh & Amber Extrait de Parfum (50ml)","brand":"Nawab Attar Khana","category":"beauty","subCategory":"Luxury Fragrance","tagline":"Assam aged agarwood, spicy cardamom, and velvety Bulgarian rose","description":"A magnetic, long-lasting oriental fragrance formulated with 35% pure fragrance oil concentration. Opens with saffron and pepper, giving way to a heart of Damascus rose and deep smoky Assam oud.","originalPrice":5800,"discountPrice":3890,"discountPercent":33,"rating":4.96,"reviewCount":74,"images":["https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-01_1.webp?width=1200","https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-04.webp?width=1200","https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-02.webp?width=1200","https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-03.webp?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-01_1.webp?width=1200","badge":"Niche Extrait","sizes":["50ml Bottle"],"colors":[{"name":"Smoky Amber","hex":"#78350F","image":"https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-01_1.webp?width=1200"}],"inStock":true,"stockQuantity":15,"artisanOrigin":"Hojai Distillers, Assam","weight":"50 ml / 1.7 oz","careInstructions":["Spray on pulse points"],"highlights":["14+ hours of projection and intoxicating sillage","Magnetic heavy metal flacon with gold emblem"],"secondaryImage":"https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-04.webp?width=1200","colorImages":{"Smoky Amber":"https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-01_1.webp?width=1200"},"colorHoverImages":{"Smoky Amber":"https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-04.webp?width=1200"},"colorGalleries":{"Smoky Amber":["https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-01_1.webp?width=1200","https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-04.webp?width=1200","https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-02.webp?width=1200","https://cdn.shopify.com/s/files/1/1036/0119/files/crimson-03.webp?width=1200"]},"sku":"VY-HIST-BEAUTY-03","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-elec-01 | VY-HIST-ELEC-01 | remapped from vyo-elec-01 (ARCHIVED) -- Self-image duplicate of preserved live product "Malhar Teak & Brass Bluetooth Speaker" (vyo-elec-01)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-elec-01',
    'electronics',
    'Acoustic Soul Teak Wood Retro Bluetooth Speaker',
    9999,
    11,
    'VY-HIST-ELEC-01',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-elec-01","name":"Acoustic Soul Teak Wood Retro Bluetooth Speaker","brand":"Vyora Sound Atelier","category":"electronics","subCategory":"Audio & Speakers","tagline":"Vintage spun-brass horn paired with 40W Neodymium high-fidelity drivers","description":"A mesmerizing visual centerpiece combining 1920s royal sound aesthetics with modern Bluetooth 5.3, lossless FLAC playback, 12-hour rechargeable lithium battery, and analog brass rotary knobs.","originalPrice":14999,"discountPrice":9999,"discountPercent":33,"rating":4.96,"reviewCount":104,"images":["https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_3__32069__45611__33782.jpg?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL-Thumbnail__23088__37138__36508.png?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/side__67159__35146__22586.png?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/top__23930__60873__11486.png?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_3__32069__45611__33782.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL-Thumbnail__23088__37138__36508.png?width=1200","badge":"Masterpiece Audio","sizes":["40W Standard Edition","60W Pro Subwoofer Edition"],"colors":[{"name":"Walnut & Spun Brass","hex":"#451A03","image":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_3__32069__45611__33782.jpg?width=1200"},{"name":"Ebony Black & Gold","hex":"#18181B","image":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA023-SB_HR_Product_01.png?width=1200"}],"inStock":true,"stockQuantity":11,"artisanOrigin":"Acoustic Labs, Bengaluru, Karnataka","fabricDetails":"Solid Teak Cabinet with Hand-Spun Brass Acoustic Horn","dimensions":"12 x 10 x 18 inches","weight":"3.4 kg","careInstructions":["Dust with microfiber cloth","Keep away from direct water splashes"],"highlights":["Rich warm analog acoustic resonance with bass reflex port","Hands-free microphone for crystal clear conference calls","Aux 3.5mm, USB-C fast charging, and micro-SD card slot"],"warranty":"2-Year Manufacturer Replacement Warranty","returnPolicy":"7-Day Hassle-free Returns","frequentlyBoughtTogetherIds":["vyo-hist-elec-02","vyo-hist-home-03"],"featured":true,"isBestseller":true,"colorImages":{"Walnut & Spun Brass":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_3__32069__45611__33782.jpg?width=1200","Ebony Black & Gold":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA023-SB_HR_Product_01.png?width=1200"},"colorHoverImages":{"Walnut & Spun Brass":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL-Thumbnail__23088__37138__36508.png?width=1200","Ebony Black & Gold":"https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA023-CE_HR_Product_01.png?width=1200"},"colorGalleries":{"Walnut & Spun Brass":["https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL_3__32069__45611__33782.jpg?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/Get-Together-2-XL-Thumbnail__23088__37138__36508.png?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/side__67159__35146__22586.png?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/top__23930__60873__11486.png?width=1200"],"Ebony Black & Gold":["https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA023-SB_HR_Product_01.png?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA023-CE_HR_Product_01.png?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA023-SB_HR_Product_02.png?width=1200","https://cdn.shopify.com/s/files/1/0916/7034/8143/files/EM-JA023-CE_HR_Product_02.png?width=1200"]},"sku":"VY-HIST-ELEC-01","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-elec-02 | VY-HIST-ELEC-02 | remapped from vyo-elec-02 (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-elec-02',
    'electronics',
    'Kashmiri Walnut Wood Wireless MagSafe Charging Pad',
    2490,
    27,
    'VY-HIST-ELEC-02',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-elec-02","name":"Kashmiri Walnut Wood Wireless MagSafe Charging Pad","brand":"Vyora Gear","category":"electronics","subCategory":"Chargers & Accessories","tagline":"15W Fast Qi-certified wireless charging pad carved from walnut burl","description":"Elevate your workspace with sustainable natural walnut wood charging pad. Features precision magnetic alignment for iPhone, Apple Watch, and AirPods with overheat and foreign-object protection.","originalPrice":3800,"discountPrice":2490,"discountPercent":34,"rating":4.83,"reviewCount":76,"images":["https://cdn.shopify.com/s/files/1/0747/2359/0424/files/MultibaseProHELLMONEY.webp?width=1200","https://cdn.shopify.com/s/files/1/0747/2359/0424/files/MobilKompatibel_f905d902-9fc8-42e2-82a7-6142d5f73222.gif?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0747/2359/0424/files/MultibaseProHELLMONEY.webp?width=1200","badge":"Minimal Tech","sizes":["3-in-1 Station","Single Stand"],"colors":[{"name":"Deep Walnut","hex":"#3E2723","image":"https://cdn.shopify.com/s/files/1/0747/2359/0424/files/MultibaseProHELLMONEY.webp?width=1200"}],"inStock":true,"stockQuantity":27,"artisanOrigin":"Srinagar & Bengaluru","dimensions":"8 x 4 x 0.6 inches","weight":"240 g","highlights":["Charges Phone + Earbuds + Smartwatch simultaneously","15W peak Qi fast charge delivery"],"warranty":"1-Year Warranty","secondaryImage":"https://cdn.shopify.com/s/files/1/0747/2359/0424/files/MobilKompatibel_f905d902-9fc8-42e2-82a7-6142d5f73222.gif?width=1200","colorImages":{"Deep Walnut":"https://cdn.shopify.com/s/files/1/0747/2359/0424/files/MultibaseProHELLMONEY.webp?width=1200"},"colorHoverImages":{"Deep Walnut":"https://cdn.shopify.com/s/files/1/0747/2359/0424/files/MobilKompatibel_f905d902-9fc8-42e2-82a7-6142d5f73222.gif?width=1200"},"colorGalleries":{"Deep Walnut":["https://cdn.shopify.com/s/files/1/0747/2359/0424/files/MultibaseProHELLMONEY.webp?width=1200","https://cdn.shopify.com/s/files/1/0747/2359/0424/files/MobilKompatibel_f905d902-9fc8-42e2-82a7-6142d5f73222.gif?width=1200"]},"sku":"VY-HIST-ELEC-02","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-elec-03 | VY-HIST-ELEC-03 | remapped from vyo-elec-03 (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-elec-03',
    'electronics',
    'ZenVibe Active Noise Cancelling Wireless Earbuds',
    2999,
    44,
    'VY-HIST-ELEC-03',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-elec-03","name":"ZenVibe Active Noise Cancelling Wireless Earbuds","brand":"Vyora Sound","category":"electronics","subCategory":"Earbuds & Headphones","tagline":"42dB Hybrid ANC with custom Indian classical tuning and 36-hour playback","description":"Engineered for immersive listening in bustling Indian commutes. Features 11mm beryllium composite drivers, environmental noise cancellation (ENC) quad mics for calling, and IPX5 sweat resistance.","originalPrice":4999,"discountPrice":2999,"discountPercent":40,"rating":4.87,"reviewCount":168,"images":["https://cdn.shopify.com/s/files/1/0997/6284/products/Frame10_2723b807-23af-4327-89ed-92ab83b35c10.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/products/Frame11_e10abf55-9bf1-44d5-b1a8-b163469b2757.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/products/Frame13_2c977384-8a98-47c6-8501-46252d82fb64.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/products/Frame14_87230c4c-ed26-4a13-8b17-14b0a32b0cbe.png?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0997/6284/products/Frame10_2723b807-23af-4327-89ed-92ab83b35c10.png?width=1200","badge":"Top Rated Audio","sizes":["Universal In-Ear with 3 Ear-tip sizes"],"colors":[{"name":"Matte Obsidian","hex":"#18181B","image":"https://cdn.shopify.com/s/files/1/0997/6284/products/Frame10_2723b807-23af-4327-89ed-92ab83b35c10.png?width=1200"},{"name":"Silk Ivory","hex":"#FAF7F5","image":"https://cdn.shopify.com/s/files/1/0997/6284/products/2.2_93617aec-0f7e-43b5-aa22-41d67a0701c7.png?width=1200"}],"inStock":true,"stockQuantity":44,"artisanOrigin":"Tech Innovation Hub, Bengaluru","weight":"48 g (with case)","highlights":["42dB Active Noise Cancellation","Fast 10-min charge gives 4 hours play","IPX5 water & sweat proof"],"isTrending":true,"isBudgetFriendly":true,"secondaryImage":"https://cdn.shopify.com/s/files/1/0997/6284/products/Frame11_e10abf55-9bf1-44d5-b1a8-b163469b2757.png?width=1200","colorImages":{"Matte Obsidian":"https://cdn.shopify.com/s/files/1/0997/6284/products/Frame10_2723b807-23af-4327-89ed-92ab83b35c10.png?width=1200","Silk Ivory":"https://cdn.shopify.com/s/files/1/0997/6284/products/2.2_93617aec-0f7e-43b5-aa22-41d67a0701c7.png?width=1200"},"colorHoverImages":{"Matte Obsidian":"https://cdn.shopify.com/s/files/1/0997/6284/products/Frame11_e10abf55-9bf1-44d5-b1a8-b163469b2757.png?width=1200","Silk Ivory":"https://cdn.shopify.com/s/files/1/0997/6284/products/2.5_1e7b51fe-fca2-4f12-a633-2dce0d12130b.png?width=1200"},"colorGalleries":{"Matte Obsidian":["https://cdn.shopify.com/s/files/1/0997/6284/products/Frame10_2723b807-23af-4327-89ed-92ab83b35c10.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/products/Frame11_e10abf55-9bf1-44d5-b1a8-b163469b2757.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/products/Frame13_2c977384-8a98-47c6-8501-46252d82fb64.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/products/Frame14_87230c4c-ed26-4a13-8b17-14b0a32b0cbe.png?width=1200"],"Silk Ivory":["https://cdn.shopify.com/s/files/1/0997/6284/products/2.2_93617aec-0f7e-43b5-aa22-41d67a0701c7.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/products/2.5_1e7b51fe-fca2-4f12-a633-2dce0d12130b.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/products/2.1_f0ac90dd-46d6-4102-aaba-007db3558ceb.png?width=1200","https://cdn.shopify.com/s/files/1/0997/6284/products/2.3_de81a42a-1112-46b7-84f9-c6a7b66bd156.png?width=1200"]},"sku":"VY-HIST-ELEC-03","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-home-01 | VY-HIST-HOME-01 | remapped from vyo-home-01 (ARCHIVED) -- Overlaps existing Moradabad Hand-Hammered Brass Urli in home
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-home-01',
    'home',
    'Moradabad Hand-Hammered Brass Urli with Floral Engravings',
    3499,
    21,
    'VY-HIST-HOME-01',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-home-01","name":"Moradabad Hand-Hammered Brass Urli with Floral Engravings","brand":"Hastakala Guild","category":"home","subCategory":"Home Decor & Accents","tagline":"14-inch heavy brass floating bowl with peacock pedestal base","description":"Handcrafted by generational brass-smiths of the Peetal Nagri (Moradabad). Ideal as a welcoming centerpiece for water with floating marigolds and lit candles at the entryway.","originalPrice":5500,"discountPrice":3499,"discountPercent":36,"rating":4.94,"reviewCount":168,"images":["https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_A_result.webp?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_B_result.webp?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_C_result.webp?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_D_result.webp?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_A_result.webp?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_B_result.webp?width=1200","badge":"100% Solid Brass","sizes":["12 Inch (2.2kg)","14 Inch (3.5kg)","18 Inch Grand (5.8kg)"],"colors":[{"name":"Gleaming Peetal Brass","hex":"#D4AF37","image":"https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_A_result.webp?width=1200"}],"inStock":true,"stockQuantity":21,"artisanOrigin":"Moradabad, Uttar Pradesh","fabricDetails":"Pure Cast Brass with Clear Lacquer Tarnish-Resistant Coating","dimensions":"14 x 14 x 5.5 inches","weight":"3.5 kg","careInstructions":["Clean with soft dry cloth; avoid abrasive scrubbers"],"highlights":["Weighs over 3.5 kilograms of virgin solid brass","Lacquered finish prevents blackening"],"frequentlyBoughtTogetherIds":["vyo-hist-home-03","vyo-hist-beauty-02"],"featured":true,"colorImages":{"Gleaming Peetal Brass":"https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_A_result.webp?width=1200"},"colorHoverImages":{"Gleaming Peetal Brass":"https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_B_result.webp?width=1200"},"colorGalleries":{"Gleaming Peetal Brass":["https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_A_result.webp?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_B_result.webp?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_C_result.webp?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/files/EL-008-423_D_result.webp?width=1200"]},"model3dUrl":"/models/brass_pot_02/brass_pot_02_1k.gltf","sku":"VY-HIST-HOME-01","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-home-02 | VY-HIST-HOME-02 | remapped from vyo-home-02 (ARCHIVED) -- Overlaps existing Mulmul Cotton Dohar in home
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-home-02',
    'home',
    'Jaipuri Hand-Block Printed Cotton Mulmul Dohar Set',
    2199,
    33,
    'VY-HIST-HOME-02',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-home-02","name":"Jaipuri Hand-Block Printed Cotton Mulmul Dohar Set","brand":"Sanganer Weaves","category":"home","subCategory":"Bedsheets & Blankets","tagline":"Triple-layer summer quilt made from 100% organic combed Indian cotton","description":"Printed using natural vegetable dyes and hand-carved teak wood blocks. Featherlight, cloud-soft, and climate-adaptive for pleasant air-conditioned sleep year-round.","originalPrice":3600,"discountPrice":2199,"discountPercent":39,"rating":4.91,"reviewCount":220,"images":["https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_5ef1dd8c-6b7b-4605-bfba-d9e8952bc33a.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_1_aabe2665-943f-4996-b227-6ea8e1a77f7f.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_2_8abefed8-7b59-460c-ba1c-ffdb023884f9.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_3_b62336a6-20bf-40a9-8440-dbe7dcaad1ac.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_5ef1dd8c-6b7b-4605-bfba-d9e8952bc33a.jpg?width=1200","badge":"Organic Cotton","sizes":["Single (60 x 90 in)","King (90 x 108 in)"],"colors":[{"name":"Indigo & Madder Red","hex":"#1E3A8A","image":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_5ef1dd8c-6b7b-4605-bfba-d9e8952bc33a.jpg?width=1200"},{"name":"Rose & Olive Flora","hex":"#E11D48","image":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/ddh2531-614205_l.jpg?width=1200"}],"inStock":true,"stockQuantity":33,"artisanOrigin":"Bagru & Sanganer, Rajasthan","fabricDetails":"100% Organic Mulmul Cotton with brushed flannel inner layer","weight":"1.1 kg","careInstructions":["Machine wash gentle cycle cold with like colors"],"highlights":["Reversible print design with contrast border piping","Gets softer with every single wash"],"isBudgetFriendly":true,"secondaryImage":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_1_aabe2665-943f-4996-b227-6ea8e1a77f7f.jpg?width=1200","colorImages":{"Indigo & Madder Red":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_5ef1dd8c-6b7b-4605-bfba-d9e8952bc33a.jpg?width=1200","Rose & Olive Flora":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/ddh2531-614205_l.jpg?width=1200"},"colorHoverImages":{"Indigo & Madder Red":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_1_aabe2665-943f-4996-b227-6ea8e1a77f7f.jpg?width=1200","Rose & Olive Flora":"https://cdn.shopify.com/s/files/1/0700/2986/9296/files/ddh2533-771617_l.jpg?width=1200"},"colorGalleries":{"Indigo & Madder Red":["https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_5ef1dd8c-6b7b-4605-bfba-d9e8952bc33a.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_1_aabe2665-943f-4996-b227-6ea8e1a77f7f.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_2_8abefed8-7b59-460c-ba1c-ffdb023884f9.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/DH308_3_b62336a6-20bf-40a9-8440-dbe7dcaad1ac.jpg?width=1200"],"Rose & Olive Flora":["https://cdn.shopify.com/s/files/1/0700/2986/9296/files/ddh2531-614205_l.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/ddh2533-771617_l.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/ddh2532-199758_l.jpg?width=1200","https://cdn.shopify.com/s/files/1/0700/2986/9296/files/ddh253-351622_l.jpg?width=1200"]},"sku":"VY-HIST-HOME-02","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-home-03 | VY-HIST-HOME-03 | remapped from vyo-home-03 (ARCHIVED) -- Self-image duplicate of preserved live product "Saharanpur Carved Sheesham Ambient Lamp" (vyo-home-03)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-home-03',
    'home',
    'Sheesham Wood Jali-Carved Aromatherapy Diffuser Lamp',
    1750,
    40,
    'VY-HIST-HOME-03',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-home-03","name":"Sheesham Wood Jali-Carved Aromatherapy Diffuser Lamp","brand":"Saharanpur Craft","category":"home","subCategory":"Lamps & Lighting","tagline":"Warm amber glow casting sacred geometric floral shadows across your room","description":"Carved from single-source reclaimed Indian Rosewood (Sheesham) with a brass oil receptacle. Simply place natural camphor or essential oils for immediate therapeutic tranquility.","originalPrice":2800,"discountPrice":1750,"discountPercent":38,"rating":4.85,"reviewCount":88,"images":["https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-003-061-_a.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-061_B.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-061_C.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-061_D.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-003-061-_a.jpg?width=1200","badge":"Sustainable Wood","sizes":["Medium (8 Inch Height)"],"colors":[{"name":"Natural Honey Rosewood","hex":"#78350F","image":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-003-061-_a.jpg?width=1200"}],"inStock":true,"stockQuantity":40,"artisanOrigin":"Saharanpur Woodworking Guild","dimensions":"5 x 5 x 8 inches","weight":"850 g","highlights":["Includes brass oil bowl and 2 sample artisanal fragrance blends","Warm 2700K Edison amber light source"],"isFlashSale":true,"secondaryImage":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-061_B.jpg?width=1200","colorImages":{"Natural Honey Rosewood":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-003-061-_a.jpg?width=1200"},"colorHoverImages":{"Natural Honey Rosewood":"https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-061_B.jpg?width=1200"},"colorGalleries":{"Natural Honey Rosewood":["https://cdn.shopify.com/s/files/1/0030/9759/1872/products/el-003-061-_a.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-061_B.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-061_C.jpg?width=1200","https://cdn.shopify.com/s/files/1/0030/9759/1872/products/EL-003-061_D.jpg?width=1200"]},"sku":"VY-HIST-HOME-03","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-foot-01 | VY-HIST-FOOT-01 | remapped from vyo-foot-01 (ARCHIVED) -- Swapped/remapped image duplicate: live "Jodhpur Hand-Sewn Tan Leather Mojaris" (vyo-foot-02) already uses this product's primary image
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-foot-01',
    'footwear',
    'Jharokha Zardozi Handcrafted Leather Mojaris',
    2499,
    24,
    'VY-HIST-FOOT-01',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-foot-01","name":"Jharokha Zardozi Handcrafted Leather Mojaris","brand":"Mojari Karigar","category":"footwear","subCategory":"Men's Footwear","tagline":"Genuine vegetable-tanned leather lined with memory foam arch padding","description":"Hand-sewn by master mochis of Jodhpur, these slip-on mojaris feature dense golden metallic threadwork, dabka wires, and beaded motifs. Soft genuine leather molds to the foot after just one day of wear.","originalPrice":3999,"discountPrice":2499,"discountPercent":38,"rating":4.87,"reviewCount":145,"images":["https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9710.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9713.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9705.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG6886-a-a.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9710.jpg?width=1200","badge":"Artisan Hand-stitched","sizes":["UK 6","UK 7","UK 8","UK 9","UK 10","UK 11"],"colors":[{"name":"Sandstone Gold","hex":"#C59B27","image":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9710.jpg?width=1200"},{"name":"Burgundy Velvet","hex":"#5B112B","image":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_2348229a-96fa-41fb-90f6-349cc966d4bd.jpg?width=1200"}],"inStock":true,"stockQuantity":24,"artisanOrigin":"Jodhpur Cobbler Guild, Rajasthan","fabricDetails":"Vegetable Tanned Buffalo Leather sole with Velvet Embroidered Upper","weight":"620 g","careInstructions":["Do not wash with water","Wipe with damp cloth and shoe cream"],"highlights":["Double cushioned insole for zero bite","Anti-skid ribbed leather sole"],"frequentlyBoughtTogetherIds":["vyo-hist-fash-01"],"featured":true,"isBestseller":true,"secondaryImage":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9713.jpg?width=1200","colorImages":{"Sandstone Gold":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9710.jpg?width=1200","Burgundy Velvet":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_2348229a-96fa-41fb-90f6-349cc966d4bd.jpg?width=1200"},"colorHoverImages":{"Sandstone Gold":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9713.jpg?width=1200","Burgundy Velvet":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/6_a90c11fc-449d-496c-a493-b394404a9526.jpg?width=1200"},"colorGalleries":{"Sandstone Gold":["https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9710.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9713.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/DSC_9705.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/IMG6886-a-a.jpg?width=1200"],"Burgundy Velvet":["https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_2348229a-96fa-41fb-90f6-349cc966d4bd.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/6_a90c11fc-449d-496c-a493-b394404a9526.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/8_860a2dfa-1124-4555-8792-59bb4c386440.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_93a94659-a553-45c4-acb2-34966fcbd720.jpg?width=1200"]},"sku":"VY-HIST-FOOT-01","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-foot-02 | VY-HIST-FOOT-02 | remapped from vyo-foot-02 (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-foot-02',
    'footwear',
    'Kolhapuri Braided Strappy Block Heel Sandals',
    2899,
    19,
    'VY-HIST-FOOT-02',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-foot-02","name":"Kolhapuri Braided Strappy Block Heel Sandals","brand":"Vyora Contemporary","category":"footwear","subCategory":"Women's Footwear","tagline":"Traditional Maharashtra braided thong straps on a modern 2.5-inch block heel","description":"A fusion of authentic Kolhapuri braided leather craftsmanship and contemporary ergonomic heels. Perfect pairing for silk sarees, linen trousers, or evening festive lehengas.","originalPrice":4500,"discountPrice":2899,"discountPercent":36,"rating":4.82,"reviewCount":91,"images":["https://cdn.shopify.com/s/files/1/0215/3436/files/3_d9e8e268-1481-4ccc-a4eb-2397f25d8fe1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/FG_04-5-26-031_copy.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/FG_04-5-26-005.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/FG_04-5-26-003_copy.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0215/3436/files/3_d9e8e268-1481-4ccc-a4eb-2397f25d8fe1.jpg?width=1200","badge":"Design Innovation","sizes":["Euro 36 (UK 3)","Euro 37 (UK 4)","Euro 38 (UK 5)","Euro 39 (UK 6)","Euro 40 (UK 7)"],"colors":[{"name":"Caramel Tan","hex":"#92400E","image":"https://cdn.shopify.com/s/files/1/0215/3436/files/3_d9e8e268-1481-4ccc-a4eb-2397f25d8fe1.jpg?width=1200"},{"name":"Rose Metallic","hex":"#BE185D","image":"https://cdn.shopify.com/s/files/1/0215/3436/files/DewyDarlingdomesticcover_11zon.jpg?width=1200"}],"inStock":true,"stockQuantity":19,"artisanOrigin":"Kolhapur & Agra Craftsmen","fabricDetails":"Full-Grain Lambskin Leather with wooden block heel core","dimensions":"Heel Height: 2.5 inches","weight":"480 g","highlights":["Comfort flared block heel ensures stable walking on grass and marble","Hand-twisted leather tassel cords"],"secondaryImage":"https://cdn.shopify.com/s/files/1/0215/3436/files/FG_04-5-26-031_copy.jpg?width=1200","colorImages":{"Caramel Tan":"https://cdn.shopify.com/s/files/1/0215/3436/files/3_d9e8e268-1481-4ccc-a4eb-2397f25d8fe1.jpg?width=1200","Rose Metallic":"https://cdn.shopify.com/s/files/1/0215/3436/files/DewyDarlingdomesticcover_11zon.jpg?width=1200"},"colorHoverImages":{"Caramel Tan":"https://cdn.shopify.com/s/files/1/0215/3436/files/FG_04-5-26-031_copy.jpg?width=1200","Rose Metallic":"https://cdn.shopify.com/s/files/1/0215/3436/files/DewyDarlingdomestic-4_11zon.jpg?width=1200"},"colorGalleries":{"Caramel Tan":["https://cdn.shopify.com/s/files/1/0215/3436/files/3_d9e8e268-1481-4ccc-a4eb-2397f25d8fe1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/FG_04-5-26-031_copy.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/FG_04-5-26-005.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/FG_04-5-26-003_copy.jpg?width=1200"],"Rose Metallic":["https://cdn.shopify.com/s/files/1/0215/3436/files/DewyDarlingdomesticcover_11zon.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/DewyDarlingdomestic-4_11zon.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/DewyDarlingdomestic-2_11zon.jpg?width=1200","https://cdn.shopify.com/s/files/1/0215/3436/files/DewyDarlingdomestic-3_11zon.jpg?width=1200"]},"sku":"VY-HIST-FOOT-02","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-foot-03 | VY-HIST-FOOT-03 | remapped from vyo-foot-03 (ARCHIVED) -- Swapped/remapped image duplicate: live "Zardozi Crimson Bridal Velvet Juttis" (vyo-foot-01) already uses this product's primary image
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-foot-03',
    'footwear',
    'Mirza Royal Embroidered Velvet Juttis for Women',
    1999,
    28,
    'VY-HIST-FOOT-03',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-foot-03","name":"Mirza Royal Embroidered Velvet Juttis for Women","brand":"Amritsar Jutti Ghar","category":"footwear","subCategory":"Women's Footwear","tagline":"Pure silk velvet with antique salma sitara work and pinch-free shoe bite guard","description":"Every bride’s dream pair. Crafted with 100% genuine buffalo leather sole and high-density memory foam inner cushioning so you can dance throughout sangeet night with zero fatigue.","originalPrice":3200,"discountPrice":1999,"discountPercent":37,"rating":4.93,"reviewCount":156,"images":["https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_71738d72-8925-4a8d-bb9c-42eb2d16ceff.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1f9e45ff-4e51-4945-ab6e-b22abdea1d4c.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/5_f445e32d-fad4-460b-a411-4f07f38e6f77.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_a7c8429b-9e8b-48e4-b40e-d0f0b7a955e3.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_71738d72-8925-4a8d-bb9c-42eb2d16ceff.jpg?width=1200","badge":"Wedding Essential","sizes":["UK 3","UK 4","UK 5","UK 6","UK 7","UK 8"],"colors":[{"name":"Deep Crimson Red","hex":"#991B1B","image":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_71738d72-8925-4a8d-bb9c-42eb2d16ceff.jpg?width=1200"},{"name":"Emerald Velvet","hex":"#065F46","image":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_f53c286f-aed5-419c-a942-c6f1bf71a3f6.jpg?width=1200"}],"inStock":true,"stockQuantity":28,"artisanOrigin":"Amritsar, Punjab","weight":"400 g","highlights":["Double layered cushion insole","Salma Sitara hand embroidery"],"isBudgetFriendly":true,"isTrending":true,"secondaryImage":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1f9e45ff-4e51-4945-ab6e-b22abdea1d4c.jpg?width=1200","colorImages":{"Deep Crimson Red":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_71738d72-8925-4a8d-bb9c-42eb2d16ceff.jpg?width=1200","Emerald Velvet":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_f53c286f-aed5-419c-a942-c6f1bf71a3f6.jpg?width=1200"},"colorHoverImages":{"Deep Crimson Red":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1f9e45ff-4e51-4945-ab6e-b22abdea1d4c.jpg?width=1200","Emerald Velvet":"https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1bcb27ea-ea2e-4917-8388-39b6a979cc5d.jpg?width=1200"},"colorGalleries":{"Deep Crimson Red":["https://cdn.shopify.com/s/files/1/0467/1573/2136/files/2_71738d72-8925-4a8d-bb9c-42eb2d16ceff.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1f9e45ff-4e51-4945-ab6e-b22abdea1d4c.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/5_f445e32d-fad4-460b-a411-4f07f38e6f77.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_a7c8429b-9e8b-48e4-b40e-d0f0b7a955e3.jpg?width=1200"],"Emerald Velvet":["https://cdn.shopify.com/s/files/1/0467/1573/2136/files/1_f53c286f-aed5-419c-a942-c6f1bf71a3f6.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/4_1bcb27ea-ea2e-4917-8388-39b6a979cc5d.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/5_f8e8be9d-ee66-4f0e-8c28-d228581866ee.jpg?width=1200","https://cdn.shopify.com/s/files/1/0467/1573/2136/files/3_10f342be-1b26-45af-bc5d-075f643f559f.jpg?width=1200"]},"sku":"VY-HIST-FOOT-03","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-bags-01 | VY-HIST-BAGS-01 | remapped from vyo-bags-01 (ARCHIVED) -- Overlaps existing Royal Bengal Leather Duffle Bag in bags
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-bags-01',
    'bags',
    'Royal Bengal Hand-Burnished Leather Duffle Bag',
    7999,
    16,
    'VY-HIST-BAGS-01',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-bags-01","name":"Royal Bengal Hand-Burnished Leather Duffle Bag","brand":"Kolkata Tannery Heritage","category":"bags","subCategory":"Travel & Duffles","tagline":"Top-grain vegetable tanned buffalo leather with solid brass YKK zippers","description":"An heirloom weekender bag built for decades of globetrotting. Features separate shoe compartment with waterproof lining, padded laptop sleeve, and detachable canvas shoulder strap.","originalPrice":12500,"discountPrice":7999,"discountPercent":36,"rating":4.95,"reviewCount":68,"images":["https://cdn.shopify.com/s/files/1/0731/4312/4251/files/Gemini_Generated_Image_27dbwy27dbwy27db_2_copy.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5012.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5014.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5015.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/Gemini_Generated_Image_27dbwy27dbwy27db_2_copy.jpg?width=1200","badge":"Full Grain Leather","sizes":["45 Litre Cabin Size (20 x 11 x 11 in)"],"colors":[{"name":"Vintage Cognac","hex":"#78350F","image":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/Gemini_Generated_Image_27dbwy27dbwy27db_2_copy.jpg?width=1200"},{"name":"Espresso Brown","hex":"#292524","image":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A3916.jpg?width=1200"}],"inStock":true,"stockQuantity":16,"artisanOrigin":"Kolkata, West Bengal","dimensions":"20 x 11 x 11 inches (Flight Cabin approved)","weight":"1.9 kg","careInstructions":["Condition with leather wax every 6 months"],"highlights":["Separate ventilated shoe compartment","Solid forged antique brass hardware","Fits in airplane overhead bins"],"warranty":"5-Year Stitching & Hardware Warranty","featured":true,"secondaryImage":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5012.jpg?width=1200","colorImages":{"Vintage Cognac":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/Gemini_Generated_Image_27dbwy27dbwy27db_2_copy.jpg?width=1200","Espresso Brown":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A3916.jpg?width=1200"},"colorHoverImages":{"Vintage Cognac":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5012.jpg?width=1200","Espresso Brown":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A3918.jpg?width=1200"},"colorGalleries":{"Vintage Cognac":["https://cdn.shopify.com/s/files/1/0731/4312/4251/files/Gemini_Generated_Image_27dbwy27dbwy27db_2_copy.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5012.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5014.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A5015.jpg?width=1200"],"Espresso Brown":["https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A3916.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A3918.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A3919.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A3920.jpg?width=1200"]},"model3dUrl":"/models/leather-duffel-bag.glb","sku":"VY-HIST-BAGS-01","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-bags-02 | VY-HIST-BAGS-02 | remapped from vyo-bags-02 (ARCHIVED) -- Self-image duplicate of preserved live product "Begum Zardozi Velvet Bridal Potli" (vyo-bags-02)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-bags-02',
    'bags',
    'Handcrafted Zari & Pearl Bridal Potli Bag',
    1599,
    38,
    'VY-HIST-BAGS-02',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-bags-02","name":"Handcrafted Zari & Pearl Bridal Potli Bag","brand":"Vyora Accessories","category":"bags","subCategory":"Handbags & Clutches","tagline":"Silk velvet pouch dripping with seed pearls and heavy braided golden tassel","description":"The crowning touch to your festive outfit. Easily accommodates smartphone, lipstick, keys, and cards with high security drawstring closure and pearl-beaded wrist handle.","originalPrice":2800,"discountPrice":1599,"discountPercent":42,"rating":4.88,"reviewCount":89,"images":["https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE4.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE1.jpg?width=1200","badge":"Festive Accessory","sizes":["8.5 x 8.5 inches"],"colors":[{"name":"Rose Gold Shimmer","hex":"#FB7185","image":"https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE1.jpg?width=1200"},{"name":"Antique Gold","hex":"#D4AF37","image":"https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-GOLD-WITH-HANDLE1-1.jpg?width=1200"}],"inStock":true,"stockQuantity":38,"artisanOrigin":"Old Delhi Zari Artisans","weight":"280 g","highlights":["Fits large modern smartphones easily","Handcrafted pearl handle"],"isBudgetFriendly":true,"secondaryImage":"https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE2.jpg?width=1200","colorImages":{"Rose Gold Shimmer":"https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE1.jpg?width=1200","Antique Gold":"https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-GOLD-WITH-HANDLE1-1.jpg?width=1200"},"colorHoverImages":{"Rose Gold Shimmer":"https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE2.jpg?width=1200","Antique Gold":"https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-GOLD-WITH-HANDLE2-1.jpg?width=1200"},"colorGalleries":{"Rose Gold Shimmer":["https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-BLUSH-WITH-HANDLE4.jpg?width=1200"],"Antique Gold":["https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-GOLD-WITH-HANDLE1-1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-GOLD-WITH-HANDLE2-1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-GOLD-WITH-HANDLE3-1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0687/7193/8531/files/OPAL-POTLI-GOLD-WITH-HANDLE4-1.jpg?width=1200"]},"sku":"VY-HIST-BAGS-02","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-toys-01 | VY-HIST-TOYS-01 | remapped from vyo-toys-01 (ARCHIVED) -- Self-image duplicate of preserved live product "Channapatna Vegetable-Dyed Rainbow Stacker" (vyo-toys-01)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-toys-01',
    'toys',
    'Channapatna Non-Toxic Lacquered Wooden Stacking Toy Set',
    1199,
    40,
    'VY-HIST-TOYS-01',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-toys-01","name":"Channapatna Non-Toxic Lacquered Wooden Stacking Toy Set","brand":"Karnataka Toy Guild","category":"toys","subCategory":"Educational & Wooden Toys","tagline":"Hand-lathed Wrightia tinctoria wood dyed with organic turmeric and indigo","description":"Safe for teething toddlers, 100% natural, and certified GI tagged craft of Channapatna (the Gombegala Ooru). Fosters spatial reasoning, tactile dexterity, and motor coordination.","originalPrice":1800,"discountPrice":1199,"discountPercent":33,"rating":4.96,"reviewCount":94,"images":["https://cdn.shopify.com/s/files/1/0696/9637/files/frogstacker-13.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/wooden-frog-rainbow-stacker-toy-for-girls-and-boys-active-play-gifting-for-ages-1-2-3-4.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/2_d3a60a9d-b73b-4f17-a22a-caae0b86c1b7.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/3_8b74ae79-3ba9-485d-9810-6826147a5da5.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0696/9637/files/frogstacker-13.jpg?width=1200","badge":"GI Tagged Toy","sizes":["7-Piece Pyramid Ring Tower"],"colors":[{"name":"Rainbow Natural Vegetable Dye","hex":"#F59E0B","image":"https://cdn.shopify.com/s/files/1/0696/9637/files/frogstacker-13.jpg?width=1200"}],"inStock":true,"stockQuantity":40,"artisanOrigin":"Channapatna, Karnataka","weight":"480 g","careInstructions":["Wipe clean with dry cloth"],"highlights":["Zero toxic chemicals, lead, or phthalates","Silky smooth curved edges safe for infants"],"isBudgetFriendly":true,"secondaryImage":"https://cdn.shopify.com/s/files/1/0696/9637/files/wooden-frog-rainbow-stacker-toy-for-girls-and-boys-active-play-gifting-for-ages-1-2-3-4.jpg?width=1200","colorImages":{"Rainbow Natural Vegetable Dye":"https://cdn.shopify.com/s/files/1/0696/9637/files/frogstacker-13.jpg?width=1200"},"colorHoverImages":{"Rainbow Natural Vegetable Dye":"https://cdn.shopify.com/s/files/1/0696/9637/files/wooden-frog-rainbow-stacker-toy-for-girls-and-boys-active-play-gifting-for-ages-1-2-3-4.jpg?width=1200"},"colorGalleries":{"Rainbow Natural Vegetable Dye":["https://cdn.shopify.com/s/files/1/0696/9637/files/frogstacker-13.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/wooden-frog-rainbow-stacker-toy-for-girls-and-boys-active-play-gifting-for-ages-1-2-3-4.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/2_d3a60a9d-b73b-4f17-a22a-caae0b86c1b7.jpg?width=1200","https://cdn.shopify.com/s/files/1/0696/9637/files/3_8b74ae79-3ba9-485d-9810-6826147a5da5.jpg?width=1200"]},"sku":"VY-HIST-TOYS-01","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-toys-02 | VY-HIST-TOYS-02 | remapped from vyo-toys-02 (ARCHIVED) -- Self-image duplicate of preserved live product "Amritsar Weighted Sheesham & Boxwood Chess Set" (vyo-toys-02)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-toys-02',
    'toys',
    'Hand-Carved Solid Sheesham & Boxwood Heritage Chess Set',
    2899,
    18,
    'VY-HIST-TOYS-02',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-toys-02","name":"Hand-Carved Solid Sheesham & Boxwood Heritage Chess Set","brand":"Hastakala Gaming","category":"toys","subCategory":"Board Games","tagline":"14-inch folding wooden chess board with magnetic pieces and velvet interior","description":"An intellectual luxury heirloom. Each Staunton piece is hand-turned from weighted Indian Rosewood and Boxwood, featuring green felt bottoms and carved drawer compartments.","originalPrice":4500,"discountPrice":2899,"discountPercent":35,"rating":4.94,"reviewCount":52,"images":["https://cdn.shopify.com/s/files/1/0871/7503/7205/files/dsc7092.jpg?width=1200","https://cdn.shopify.com/s/files/1/0871/7503/7205/files/magneticchesssetwooden_d5a60283-480d-465c-8604-5bc6d87d3edf.jpg?width=1200","https://cdn.shopify.com/s/files/1/0871/7503/7205/files/magnetichess2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0871/7503/7205/files/magneticchessset233.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0871/7503/7205/files/dsc7092.jpg?width=1200","badge":"Artisan Woodwork","sizes":["14 x 14 Inch Board (3 Inch King)"],"colors":[{"name":"Golden Sheesham & Natural Boxwood","hex":"#78350F","image":"https://cdn.shopify.com/s/files/1/0871/7503/7205/files/dsc7092.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Amritsar & Saharanpur","weight":"1.4 kg","highlights":["Magnetic locking pieces for zero slipping during travel","Individual velvet slots for all 32 pieces"],"secondaryImage":"https://cdn.shopify.com/s/files/1/0871/7503/7205/files/magneticchesssetwooden_d5a60283-480d-465c-8604-5bc6d87d3edf.jpg?width=1200","colorImages":{"Golden Sheesham & Natural Boxwood":"https://cdn.shopify.com/s/files/1/0871/7503/7205/files/dsc7092.jpg?width=1200"},"colorHoverImages":{"Golden Sheesham & Natural Boxwood":"https://cdn.shopify.com/s/files/1/0871/7503/7205/files/magneticchesssetwooden_d5a60283-480d-465c-8604-5bc6d87d3edf.jpg?width=1200"},"colorGalleries":{"Golden Sheesham & Natural Boxwood":["https://cdn.shopify.com/s/files/1/0871/7503/7205/files/dsc7092.jpg?width=1200","https://cdn.shopify.com/s/files/1/0871/7503/7205/files/magneticchesssetwooden_d5a60283-480d-465c-8604-5bc6d87d3edf.jpg?width=1200","https://cdn.shopify.com/s/files/1/0871/7503/7205/files/magnetichess2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0871/7503/7205/files/magneticchessset233.jpg?width=1200"]},"sku":"VY-HIST-TOYS-02","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-stat-01 | VY-HIST-STAT-01 | remapped from vyo-stat-01 (ARCHIVED) -- Self-image duplicate of preserved live product "Sanganer Hand-Bound Khadi Cotton Journal" (vyo-stat-01)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-stat-01',
    'stationery',
    'Hand-Bound Leather Grimoire Journal with Deckle Edge Khadi Paper',
    1299,
    35,
    'VY-HIST-STAT-01',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-stat-01","name":"Hand-Bound Leather Grimoire Journal with Deckle Edge Khadi Paper","brand":"Kagzi Handmades","category":"stationery","subCategory":"Journals & Diaries","tagline":"200 unlined pages made from recycled cotton rag and leather wraparound tie","description":"Treasured by artists, poets, and calligraphers. Crafted by Sanganer Kagzi families who once made royal paper for Rajput maharajas. Bleed-resistant for fountain pen and watercolor wash.","originalPrice":1999,"discountPrice":1299,"discountPercent":35,"rating":4.92,"reviewCount":78,"images":["https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-4.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-1.jpg?width=1200","badge":"100% Cotton Rag Paper","sizes":["A5 Size (8 x 6 inches)"],"colors":[{"name":"Antique Distressed Tan","hex":"#78350F","image":"https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-1.jpg?width=1200"}],"inStock":true,"stockQuantity":35,"artisanOrigin":"Sanganer Kagzi Mohalla, Rajasthan","dimensions":"8 x 6 x 1.5 inches","weight":"550 g","highlights":["Zero wood pulp: made from 100% recycled cotton rags","Antiqued brass latch lock"],"isBudgetFriendly":true,"secondaryImage":"https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-2.jpg?width=1200","colorImages":{"Antique Distressed Tan":"https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-1.jpg?width=1200"},"colorHoverImages":{"Antique Distressed Tan":"https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-2.jpg?width=1200"},"colorGalleries":{"Antique Distressed Tan":["https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-2.jpg?width=1200","https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-3.jpg?width=1200","https://cdn.shopify.com/s/files/1/0593/5706/9369/files/journal-multi-2-1-nappa-dori-4.jpg?width=1200"]},"sku":"VY-HIST-STAT-01","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-fit-01 | VY-HIST-FIT-01 | remapped from vyo-fit-01 (ARCHIVED) -- Overlaps existing Organic Cork & Natural Rubber Yoga Mat in fitness
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-fit-01',
    'fitness',
    'Sacred Alignment Organic Cork & Natural Rubber Yoga Mat',
    2699,
    24,
    'VY-HIST-FIT-01',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-fit-01","name":"Sacred Alignment Organic Cork & Natural Rubber Yoga Mat","brand":"Yogashala Craft","category":"fitness","subCategory":"Yoga & Pilates","tagline":"6mm extra thick slip-resistant mat laser-etched with sacred geometry lines","description":"Sweat-activated grip made from antimicrobial Mediterranean cork bark layered over sustainable natural tree rubber. Superior joint cushioning for asana flows, meditation, and sound baths.","originalPrice":4200,"discountPrice":2699,"discountPercent":35,"rating":4.95,"reviewCount":65,"images":["https://cdn.shopify.com/s/files/1/1371/3197/products/CHAKRAS-CORK-YOGA-MAT-SCORIA-BEST-NON-TOXIC-2-updatedALIGNMENT-CORK-NATURAL-YOGA-MAT-SUSTAINABLE-NON-TOXIC-TORONTO-CANADA-YOGA-EXERCISE-SUSTAINABLE_8a6181f0-cdee-4d52-818a-099cdc69f245.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/products/chakras-updated-2-new-scoria-cork-yoga-mat-colourful-color-cork-natural-non-toxic-canada-toronto-usa.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/products/CHAKRAS-ALIGNMENT-CORK-YOGA-MAT-TORONTO-CANADA-CORK-NATURAL-YOGA-MAT-NON-TOXIC-SUSTAINABLE-YOGA-MAT.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/IMG_8136.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/1371/3197/products/CHAKRAS-CORK-YOGA-MAT-SCORIA-BEST-NON-TOXIC-2-updatedALIGNMENT-CORK-NATURAL-YOGA-MAT-SUSTAINABLE-NON-TOXIC-TORONTO-CANADA-YOGA-EXERCISE-SUSTAINABLE_8a6181f0-cdee-4d52-818a-099cdc69f245.jpg?width=1200","badge":"Eco-Friendly & Non-Toxic","sizes":["Extra Long (72 x 26 in · 6mm Thick)"],"colors":[{"name":"Natural Cork Amber","hex":"#D97706","image":"https://cdn.shopify.com/s/files/1/1371/3197/products/CHAKRAS-CORK-YOGA-MAT-SCORIA-BEST-NON-TOXIC-2-updatedALIGNMENT-CORK-NATURAL-YOGA-MAT-SUSTAINABLE-NON-TOXIC-TORONTO-CANADA-YOGA-EXERCISE-SUSTAINABLE_8a6181f0-cdee-4d52-818a-099cdc69f245.jpg?width=1200"}],"inStock":true,"stockQuantity":24,"artisanOrigin":"Kottayam & Rishikesh","weight":"2.6 kg","careInstructions":["Wipe with damp cloth and gentle essential oil spray"],"highlights":["Body alignment laser guidelines for proper posture","Naturally self-cleaning and antibacterial"],"isTrending":true,"secondaryImage":"https://cdn.shopify.com/s/files/1/1371/3197/products/chakras-updated-2-new-scoria-cork-yoga-mat-colourful-color-cork-natural-non-toxic-canada-toronto-usa.jpg?width=1200","colorImages":{"Natural Cork Amber":"https://cdn.shopify.com/s/files/1/1371/3197/products/CHAKRAS-CORK-YOGA-MAT-SCORIA-BEST-NON-TOXIC-2-updatedALIGNMENT-CORK-NATURAL-YOGA-MAT-SUSTAINABLE-NON-TOXIC-TORONTO-CANADA-YOGA-EXERCISE-SUSTAINABLE_8a6181f0-cdee-4d52-818a-099cdc69f245.jpg?width=1200"},"colorHoverImages":{"Natural Cork Amber":"https://cdn.shopify.com/s/files/1/1371/3197/products/chakras-updated-2-new-scoria-cork-yoga-mat-colourful-color-cork-natural-non-toxic-canada-toronto-usa.jpg?width=1200"},"colorGalleries":{"Natural Cork Amber":["https://cdn.shopify.com/s/files/1/1371/3197/products/CHAKRAS-CORK-YOGA-MAT-SCORIA-BEST-NON-TOXIC-2-updatedALIGNMENT-CORK-NATURAL-YOGA-MAT-SUSTAINABLE-NON-TOXIC-TORONTO-CANADA-YOGA-EXERCISE-SUSTAINABLE_8a6181f0-cdee-4d52-818a-099cdc69f245.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/products/chakras-updated-2-new-scoria-cork-yoga-mat-colourful-color-cork-natural-non-toxic-canada-toronto-usa.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/products/CHAKRAS-ALIGNMENT-CORK-YOGA-MAT-TORONTO-CANADA-CORK-NATURAL-YOGA-MAT-NON-TOXIC-SUSTAINABLE-YOGA-MAT.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/files/IMG_8136.jpg?width=1200"]},"sku":"VY-HIST-FIT-01","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-gift-01 | VY-HIST-GIFT-01 | remapped from vyo-gift-01 (ARCHIVED) -- Self-image duplicate of preserved live product "The Royal Heritage Festive Keepsake Trunk" (vyo-gift-01)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-gift-01',
    'gifting',
    'The Royal Shahi Festive Gift Box with Brass Keepsake Trunk',
    4499,
    25,
    'VY-HIST-GIFT-01',
    0,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-gift-01","name":"The Royal Shahi Festive Gift Box with Brass Keepsake Trunk","brand":"Vyora Royal Gifting","category":"gifting","subCategory":"Festive & Wedding Hampers","tagline":"Includes Moradabad brass diya, Kashmiri saffron, organic attar, and dry fruit jars","description":"The epitome of regal hospitality. Encased in a handcrafted velvet-lined brass trunk with personalized gold-foil calligraphy greeting card. Perfect for Diwali, corporate gifting, and luxury wedding welcome favors.","originalPrice":6500,"discountPrice":4499,"discountPercent":30,"rating":4.97,"reviewCount":88,"images":["https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_7578.jpg?width=1200","https://cdn.shopify.com/s/files/1/0474/5809/1161/files/Graphics6.jpg?width=1200","https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_7581.jpg?width=1200","https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_7626.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_7578.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0474/5809/1161/files/Graphics6.jpg?width=1200","badge":"Luxury Hamper","sizes":["Standard Royal Hamper (4 Items)","Imperial Grand Trunk (8 Items)"],"colors":[{"name":"Royal Burgundy Velvet & Brass","hex":"#5B112B","image":"https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_7578.jpg?width=1200"}],"inStock":true,"stockQuantity":25,"artisanOrigin":"Moradabad & Kannauj","dimensions":"14 x 10 x 6 inches Trunk","weight":"2.8 kg","highlights":["Reusable heirloom brass keepsake chest","Includes personalized handwritten gold calligraphy card"],"featured":true,"colorImages":{"Royal Burgundy Velvet & Brass":"https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_7578.jpg?width=1200"},"colorHoverImages":{"Royal Burgundy Velvet & Brass":"https://cdn.shopify.com/s/files/1/0474/5809/1161/files/Graphics6.jpg?width=1200"},"colorGalleries":{"Royal Burgundy Velvet & Brass":["https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_7578.jpg?width=1200","https://cdn.shopify.com/s/files/1/0474/5809/1161/files/Graphics6.jpg?width=1200","https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_7581.jpg?width=1200","https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_7626.jpg?width=1200"]},"sku":"VY-HIST-GIFT-01","isActive":false,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-bags-03 | VY-HIST-BAGS-03 | remapped from vyo-bags-03 (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-bags-03',
    'bags',
    'Twilight Hand-Weave Full-Grain Leather Crossbody Bag',
    4999,
    18,
    'VY-HIST-BAGS-03',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-bags-03","name":"Twilight Hand-Weave Full-Grain Leather Crossbody Bag","brand":"Kolkata Tannery Heritage","category":"bags","subCategory":"Handbags & Clutches","tagline":"Intricately hand-interlaced vegetable-tanned leather with antique brass clasp","description":"Signature basket-weave leather craftsmanship with three organized interior zip compartments and adjustable crossbody shoulder strap.","originalPrice":7800,"discountPrice":4999,"discountPercent":36,"rating":4.92,"reviewCount":73,"images":["https://cdn.shopify.com/s/files/1/0731/4312/4251/files/1_0cd03c09-a31c-4799-9c66-be7daf1465de.png?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A4102_6d008265-91fd-4e38-a5f9-6cd78ac79249.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A4103_01e28725-ec1f-4c70-a15d-89e1e8b1c760.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A4104_c8b896d1-37af-4e1d-a39a-a5c7950a3d93.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/1_0cd03c09-a31c-4799-9c66-be7daf1465de.png?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A4102_6d008265-91fd-4e38-a5f9-6cd78ac79249.jpg?width=1200","colorImages":{"Burnished Cognac":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/1_0cd03c09-a31c-4799-9c66-be7daf1465de.png?width=1200"},"colorHoverImages":{"Burnished Cognac":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A4102_6d008265-91fd-4e38-a5f9-6cd78ac79249.jpg?width=1200"},"colorGalleries":{"Burnished Cognac":["https://cdn.shopify.com/s/files/1/0731/4312/4251/files/1_0cd03c09-a31c-4799-9c66-be7daf1465de.png?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A4102_6d008265-91fd-4e38-a5f9-6cd78ac79249.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A4103_01e28725-ec1f-4c70-a15d-89e1e8b1c760.jpg?width=1200","https://cdn.shopify.com/s/files/1/0731/4312/4251/files/0W8A4104_c8b896d1-37af-4e1d-a39a-a5c7950a3d93.jpg?width=1200"]},"badge":"Hand-Woven Leather","sizes":["10 x 7.5 x 3 inches"],"colors":[{"name":"Burnished Cognac","hex":"#92400E","image":"https://cdn.shopify.com/s/files/1/0731/4312/4251/files/1_0cd03c09-a31c-4799-9c66-be7daf1465de.png?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Kolkata, West Bengal","highlights":["100% genuine vegetable-tanned leather","RFID-shielded card pocket"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBestseller":true,"isBudgetFriendly":false,"sku":"VY-HIST-BAGS-03","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-stat-02 | VY-HIST-STAT-02 | remapped from vyo-stat-02 (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-stat-02',
    'stationery',
    'Saddle-Stitched Tan Leather Pocket Field Journal (Set of 2)',
    1499,
    18,
    'VY-HIST-STAT-02',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-stat-02","name":"Saddle-Stitched Tan Leather Pocket Field Journal (Set of 2)","brand":"Kagzi Handmades","category":"stationery","subCategory":"Journals & Diaries","tagline":"Refillable full-grain leather sleeve with 100 GSM fountain-pen friendly paper","description":"Slip into jacket pockets or handbags to capture fleeting sketches, travel notes, and architectural inspirations.","originalPrice":2200,"discountPrice":1499,"discountPercent":32,"rating":4.93,"reviewCount":66,"images":["https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-8jpg.jpg?width=1200","https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-Coffee-front.jpg?width=1200","https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-Olive-front.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-8jpg.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-1.jpg?width=1200","colorImages":{"Cognac Tan":"https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-8jpg.jpg?width=1200"},"colorHoverImages":{"Cognac Tan":"https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-1.jpg?width=1200"},"colorGalleries":{"Cognac Tan":["https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-8jpg.jpg?width=1200","https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-1.jpg?width=1200","https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-Coffee-front.jpg?width=1200","https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-Olive-front.jpg?width=1200"]},"badge":"Refillable Leather","sizes":["Pocket (5.5 x 3.5 in)"],"colors":[{"name":"Cognac Tan","hex":"#92400E","image":"https://cdn.shopify.com/s/files/1/0593/5706/9369/files/Pocket-Journal-8jpg.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"New Delhi & Jaipur","highlights":["Includes 2 acid-free paper inserts","Elastic brass-ferrule closure"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBestseller":true,"isBudgetFriendly":true,"sku":"VY-HIST-STAT-02","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-fit-02 | VY-HIST-FIT-02 | remapped from vyo-fit-02 (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-fit-02',
    'fitness',
    'Botanical Meadow 6mm Extra-Thick Organic Cork Yoga Mat',
    3499,
    18,
    'VY-HIST-FIT-02',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-fit-02","name":"Botanical Meadow 6mm Extra-Thick Organic Cork Yoga Mat","brand":"Yogashala Craft","category":"fitness","subCategory":"Yoga & Pilates","tagline":"Lush botanical artwork printed with water-based ink on antimicrobial cork","description":"Extra-plush 6mm tree-rubber & cork cushioning engineered for sensitive knees during Surya Namaskar and yin restorative postures.","originalPrice":5200,"discountPrice":3499,"discountPercent":33,"rating":4.96,"reviewCount":72,"images":["https://cdn.shopify.com/s/files/1/1371/3197/files/Botanicals-X-Thick-Cork-Yoga-Mat-Sustainable-Best-Natural-Eco-Friendly-Yoga-Mats-Canada-USA.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/products/scoria-botanicals-cork-yoga-mat-nontoxic-kind-best_04488b31-3f5a-4de2-8682-a8d8bb45ad74.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/products/BOTANICALS-COLOR-COLOURFUL-FLOWERS-TORONTO-CANADA-CORK-NATURAL-YOGA-MAT-NON-TOXIC-SUSTAINABLE-YOGA-MAT_554f43bc-4cb7-447a-bba3-b82e3dafc1a8.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/products/Screen_Shot_2019-06-05_at_6.23.25_PM_24c14058-29e6-4a48-8797-15b17259971e.png?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/1371/3197/files/Botanicals-X-Thick-Cork-Yoga-Mat-Sustainable-Best-Natural-Eco-Friendly-Yoga-Mats-Canada-USA.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/1371/3197/products/scoria-botanicals-cork-yoga-mat-nontoxic-kind-best_04488b31-3f5a-4de2-8682-a8d8bb45ad74.jpg?width=1200","colorImages":{"Botanical Cork":"https://cdn.shopify.com/s/files/1/1371/3197/files/Botanicals-X-Thick-Cork-Yoga-Mat-Sustainable-Best-Natural-Eco-Friendly-Yoga-Mats-Canada-USA.jpg?width=1200"},"colorHoverImages":{"Botanical Cork":"https://cdn.shopify.com/s/files/1/1371/3197/products/scoria-botanicals-cork-yoga-mat-nontoxic-kind-best_04488b31-3f5a-4de2-8682-a8d8bb45ad74.jpg?width=1200"},"colorGalleries":{"Botanical Cork":["https://cdn.shopify.com/s/files/1/1371/3197/files/Botanicals-X-Thick-Cork-Yoga-Mat-Sustainable-Best-Natural-Eco-Friendly-Yoga-Mats-Canada-USA.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/products/scoria-botanicals-cork-yoga-mat-nontoxic-kind-best_04488b31-3f5a-4de2-8682-a8d8bb45ad74.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/products/BOTANICALS-COLOR-COLOURFUL-FLOWERS-TORONTO-CANADA-CORK-NATURAL-YOGA-MAT-NON-TOXIC-SUSTAINABLE-YOGA-MAT_554f43bc-4cb7-447a-bba3-b82e3dafc1a8.jpg?width=1200","https://cdn.shopify.com/s/files/1/1371/3197/products/Screen_Shot_2019-06-05_at_6.23.25_PM_24c14058-29e6-4a48-8797-15b17259971e.png?width=1200"]},"badge":"6mm Plush Cushion","sizes":["72 x 24 in · 6mm Thick"],"colors":[{"name":"Botanical Cork","hex":"#B45309","image":"https://cdn.shopify.com/s/files/1/1371/3197/files/Botanicals-X-Thick-Cork-Yoga-Mat-Sustainable-Best-Natural-Eco-Friendly-Yoga-Mats-Canada-USA.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Rishikesh & Kottayam","highlights":["Includes cotton carry sling strap","Grip increases with perspiration"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBestseller":true,"isBudgetFriendly":false,"sku":"VY-HIST-FIT-02","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-gift-02 | VY-HIST-GIFT-02 | remapped from vyo-gift-02 (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-gift-02',
    'gifting',
    'Sukoon Brass Filter-Coffee Dabara & Artisanal Dry Fruit Hamper',
    3299,
    18,
    'VY-HIST-GIFT-02',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-gift-02","name":"Sukoon Brass Filter-Coffee Dabara & Artisanal Dry Fruit Hamper","brand":"Vyora Royal Gifting","category":"gifting","subCategory":"Festive & Wedding Hampers","tagline":"Includes Kumbakonam brass dabara set, Chikmagalur roast, and spiced nuts","description":"Curated in a gold-foiled keepsake rigid box for housewarmings, corporate appreciation, and festive celebrations.","originalPrice":4800,"discountPrice":3299,"discountPercent":31,"rating":4.95,"reviewCount":74,"images":["https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_8445.jpg?width=1200","https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_8444.jpg?width=1200"],"primaryImage":"https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_8445.jpg?width=1200","secondaryImage":"https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_8444.jpg?width=1200","colorImages":{"Festive Ochre & Brass":"https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_8445.jpg?width=1200"},"colorHoverImages":{"Festive Ochre & Brass":"https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_8444.jpg?width=1200"},"colorGalleries":{"Festive Ochre & Brass":["https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_8445.jpg?width=1200","https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_8444.jpg?width=1200"]},"badge":"Corporate Favorite","sizes":["6-Piece Curated Gift Box"],"colors":[{"name":"Festive Ochre & Brass","hex":"#D4AF37","image":"https://cdn.shopify.com/s/files/1/0474/5809/1161/files/S_P_8445.jpg?width=1200"}],"inStock":true,"stockQuantity":18,"artisanOrigin":"Kumbakonam & Bengaluru","highlights":["Includes custom message calligraphy card","Ready-to-gift luxury box"],"returnPolicy":"7-Day Insured Doorstep Reverse Pickup","isBestseller":true,"isBudgetFriendly":false,"sku":"VY-HIST-GIFT-02","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-men-01 | VY-HIST-MEN-01 | remapped from vyo-men-01 (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-men-01',
    'fashion',
    'Everyday Heavyweight Crew-Neck Cotton T-Shirt',
    1299,
    30,
    'VY-HIST-MEN-01',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-men-01","name":"Everyday Heavyweight Crew-Neck Cotton T-Shirt","brand":"Vyora Everyday","category":"fashion","subCategory":"Men's Casual Wear","tagline":"A clean-cut essential in soft, substantial cotton","description":"A relaxed everyday crew-neck tee cut from breathable cotton jersey, with a durable ribbed collar and an easy straight hem. Style it with denim or tailored trousers.","originalPrice":1999,"discountPrice":1299,"discountPercent":35,"rating":4.7,"reviewCount":28,"images":["https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=1200&q=85"],"primaryImage":"https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=1200&q=85","badge":"Everyday Essential","sizes":["S","M","L","XL","XXL"],"colors":[{"name":"Classic White","hex":"#F8F8F6"}],"inStock":true,"stockQuantity":30,"fabricDetails":"100% cotton jersey","highlights":["Breathable mid-weight cotton","Ribbed crew neckline","Easy-care everyday fit"],"isNewArrival":true,"isBudgetFriendly":true,"sku":"VY-HIST-MEN-01","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-men-02 | VY-HIST-MEN-02 | remapped from vyo-men-02 (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-men-02',
    'fashion',
    'Heritage Fit Cotton Formal Button-Down Shirt',
    1899,
    24,
    'VY-HIST-MEN-02',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-men-02","name":"Heritage Fit Cotton Formal Button-Down Shirt","brand":"Vyora Tailoring","category":"fashion","subCategory":"Men's Shirts","tagline":"A crisp, versatile shirt for work and occasion dressing","description":"A tailored long-sleeve cotton shirt with a neat spread collar and a smooth finish. Designed to pair easily with smart trousers for office days, dinners, and celebrations.","originalPrice":2799,"discountPrice":1899,"discountPercent":32,"rating":4.8,"reviewCount":34,"images":["https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=1200&q=85"],"primaryImage":"https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=1200&q=85","badge":"Smart Casual","sizes":["S","M","L","XL","XXL"],"colors":[{"name":"White","hex":"#F8F8F6"}],"inStock":true,"stockQuantity":24,"fabricDetails":"100% cotton","highlights":["Long-sleeve tailored cut","Classic button-front closure","Easy to dress up or down"],"isTrending":true,"sku":"VY-HIST-MEN-02","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;

  -- vyo-hist-men-03 | VY-HIST-MEN-03 | remapped from vyo-men-03 (ACTIVE)
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    'vyo-hist-men-03',
    'fashion',
    'Three-Wash Straight-Fit Denim Jeans',
    2999,
    20,
    'VY-HIST-MEN-03',
    1,
    10,
    '2027-01-02T00:00:00.000Z',
    $vyo_json${"id":"vyo-hist-men-03","name":"Three-Wash Straight-Fit Denim Jeans","brand":"Vyora Denim Works","category":"fashion","subCategory":"Men's Casual Wear","tagline":"Everyday denim in timeless indigo, blue, and black washes","description":"A versatile straight-fit denim staple with a classic five-pocket design. The durable cotton denim and easy leg shape make it a dependable match for tees, shirts, and knitwear.","originalPrice":4299,"discountPrice":2999,"discountPercent":30,"rating":4.7,"reviewCount":31,"images":["https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=1200&q=85"],"primaryImage":"https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=1200&q=85","badge":"Denim Essential","sizes":["30","32","34","36","38"],"colors":[{"name":"Classic Denim","hex":"#344B64"}],"inStock":true,"stockQuantity":20,"fabricDetails":"Cotton denim","highlights":["Straight-fit leg","Classic five-pocket styling","Versatile everyday denim"],"isBestseller":true,"sku":"VY-HIST-MEN-03","isActive":true,"lowStockThreshold":10,"updatedAt":"2027-01-02T00:00:00.000Z"}$vyo_json$
  )
  ON CONFLICT (id) DO NOTHING;
  END IF;

  -- 11. Post-recovery invariant verification (any failure rolls back entire transaction!)
  SELECT COUNT(*) INTO v_total_products FROM public.products;
  IF v_total_products <> 147 THEN
    RAISE EXCEPTION 'ABORT (POST-CHECK): Expected % total products, found %.', 147, v_total_products;
  END IF;

  SELECT COUNT(*) INTO v_missing_planned
  FROM (VALUES
      ('vyo-fash-04', 'VY-FASH-04'),
      ('vyo-fash-05', 'VY-FASH-05'),
      ('vyo-fash-06', 'VY-FASH-06'),
      ('vyo-jewel-04', 'VY-JEWEL-04'),
      ('vyo-beauty-04', 'VY-BEAUTY-04'),
      ('vyo-elec-04', 'VY-ELEC-04'),
      ('vyo-home-04', 'VY-HOME-04'),
      ('vyo-essen-01', 'VY-ESSEN-01'),
      ('vyo-essen-02', 'VY-ESSEN-02'),
      ('vyo-fash-08', 'VY-FASH-08'),
      ('vyo-fash-09', 'VY-FASH-09'),
      ('vyo-fash-10', 'VY-FASH-10'),
      ('vyo-fash-11', 'VY-FASH-11'),
      ('vyo-fash-12', 'VY-FASH-12'),
      ('vyo-fash-13', 'VY-FASH-13'),
      ('vyo-jewel-05', 'VY-JEWEL-05'),
      ('vyo-jewel-06', 'VY-JEWEL-06'),
      ('vyo-jewel-07', 'VY-JEWEL-07'),
      ('vyo-jewel-08', 'VY-JEWEL-08'),
      ('vyo-jewel-09', 'VY-JEWEL-09'),
      ('vyo-beauty-05', 'VY-BEAUTY-05'),
      ('vyo-beauty-06', 'VY-BEAUTY-06'),
      ('vyo-beauty-07', 'VY-BEAUTY-07'),
      ('vyo-beauty-08', 'VY-BEAUTY-08'),
      ('vyo-beauty-09', 'VY-BEAUTY-09'),
      ('vyo-elec-05', 'VY-ELEC-05'),
      ('vyo-elec-06', 'VY-ELEC-06'),
      ('vyo-elec-07', 'VY-ELEC-07'),
      ('vyo-elec-08', 'VY-ELEC-08'),
      ('vyo-elec-09', 'VY-ELEC-09'),
      ('vyo-home-05', 'VY-HOME-05'),
      ('vyo-home-06', 'VY-HOME-06'),
      ('vyo-home-07', 'VY-HOME-07'),
      ('vyo-home-08', 'VY-HOME-08'),
      ('vyo-home-09', 'VY-HOME-09'),
      ('vyo-foot-04', 'VY-FOOT-04'),
      ('vyo-foot-05', 'VY-FOOT-05'),
      ('vyo-foot-06', 'VY-FOOT-06'),
      ('vyo-foot-07', 'VY-FOOT-07'),
      ('vyo-foot-08', 'VY-FOOT-08'),
      ('vyo-bags-04', 'VY-BAGS-04'),
      ('vyo-bags-05', 'VY-BAGS-05'),
      ('vyo-bags-06', 'VY-BAGS-06'),
      ('vyo-toys-03', 'VY-TOYS-03'),
      ('vyo-toys-04', 'VY-TOYS-04'),
      ('vyo-toys-05', 'VY-TOYS-05'),
      ('vyo-stat-03', 'VY-STAT-03'),
      ('vyo-stat-04', 'VY-STAT-04'),
      ('vyo-stat-05', 'VY-STAT-05'),
      ('vyo-fit-03', 'VY-FIT-03'),
      ('vyo-fit-04', 'VY-FIT-04'),
      ('vyo-fit-05', 'VY-FIT-05'),
      ('vyo-essen-03', 'VY-ESSEN-03'),
      ('vyo-essen-04', 'VY-ESSEN-04'),
      ('vyo-essen-05', 'VY-ESSEN-05'),
      ('vyo-gift-03', 'VY-GIFT-03'),
      ('vyo-gift-04', 'VY-GIFT-04'),
      ('vyo-gift-05', 'VY-GIFT-05'),
      ('vyo-bags-07', 'VY-BAGS-07'),
      ('vyo-bags-08', 'VY-BAGS-08'),
      ('vyo-toys-06', 'VY-TOYS-06'),
      ('vyo-toys-07', 'VY-TOYS-07'),
      ('vyo-toys-08', 'VY-TOYS-08'),
      ('vyo-stat-06', 'VY-STAT-06'),
      ('vyo-stat-07', 'VY-STAT-07'),
      ('vyo-stat-08', 'VY-STAT-08'),
      ('vyo-fit-06', 'VY-FIT-06'),
      ('vyo-fit-07', 'VY-FIT-07'),
      ('vyo-fit-08', 'VY-FIT-08'),
      ('vyo-essen-06', 'VY-ESSEN-06'),
      ('vyo-essen-07', 'VY-ESSEN-07'),
      ('vyo-essen-08', 'VY-ESSEN-08'),
      ('vyo-gift-06', 'VY-GIFT-06'),
      ('vyo-gift-07', 'VY-GIFT-07'),
      ('vyo-gift-08', 'VY-GIFT-08'),
      ('vyo-men-04', 'VY-MEN-04'),
      ('vyo-men-05', 'VY-MEN-05'),
      ('vyo-men-06', 'VY-MEN-06'),
      ('vyo-men-07', 'VY-MEN-07'),
      ('vyo-hist-fash-01', 'VY-HIST-FASH-01'),
      ('vyo-hist-fash-07', 'VY-HIST-FASH-07'),
      ('vyo-hist-fash-02', 'VY-HIST-FASH-02'),
      ('vyo-hist-fash-03', 'VY-HIST-FASH-03'),
      ('vyo-hist-jewel-01', 'VY-HIST-JEWEL-01'),
      ('vyo-hist-jewel-02', 'VY-HIST-JEWEL-02'),
      ('vyo-hist-jewel-03', 'VY-HIST-JEWEL-03'),
      ('vyo-hist-beauty-01', 'VY-HIST-BEAUTY-01'),
      ('vyo-hist-beauty-02', 'VY-HIST-BEAUTY-02'),
      ('vyo-hist-beauty-03', 'VY-HIST-BEAUTY-03'),
      ('vyo-hist-elec-01', 'VY-HIST-ELEC-01'),
      ('vyo-hist-elec-02', 'VY-HIST-ELEC-02'),
      ('vyo-hist-elec-03', 'VY-HIST-ELEC-03'),
      ('vyo-hist-home-01', 'VY-HIST-HOME-01'),
      ('vyo-hist-home-02', 'VY-HIST-HOME-02'),
      ('vyo-hist-home-03', 'VY-HIST-HOME-03'),
      ('vyo-hist-foot-01', 'VY-HIST-FOOT-01'),
      ('vyo-hist-foot-02', 'VY-HIST-FOOT-02'),
      ('vyo-hist-foot-03', 'VY-HIST-FOOT-03'),
      ('vyo-hist-bags-01', 'VY-HIST-BAGS-01'),
      ('vyo-hist-bags-02', 'VY-HIST-BAGS-02'),
      ('vyo-hist-toys-01', 'VY-HIST-TOYS-01'),
      ('vyo-hist-toys-02', 'VY-HIST-TOYS-02'),
      ('vyo-hist-stat-01', 'VY-HIST-STAT-01'),
      ('vyo-hist-fit-01', 'VY-HIST-FIT-01'),
      ('vyo-hist-gift-01', 'VY-HIST-GIFT-01'),
      ('vyo-hist-bags-03', 'VY-HIST-BAGS-03'),
      ('vyo-hist-stat-02', 'VY-HIST-STAT-02'),
      ('vyo-hist-fit-02', 'VY-HIST-FIT-02'),
      ('vyo-hist-gift-02', 'VY-HIST-GIFT-02'),
      ('vyo-hist-men-01', 'VY-HIST-MEN-01'),
      ('vyo-hist-men-02', 'VY-HIST-MEN-02'),
      ('vyo-hist-men-03', 'VY-HIST-MEN-03')
  ) AS planned(id, sku)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.products p
    WHERE p.id = planned.id
      AND LOWER(COALESCE(p.sku, '')) = LOWER(planned.sku)
      AND pg_input_is_valid(p.data_json, 'jsonb')
      AND p.data_json::jsonb->>'id' = planned.id
      AND LOWER(COALESCE(p.data_json::jsonb->>'sku', '')) = LOWER(planned.sku)
      AND COALESCE((p.data_json::jsonb->>'isActive')::boolean, true) = (COALESCE(p.is_active, 1) <> 0)
  );
  IF v_missing_planned > 0 THEN
    RAISE EXCEPTION 'ABORT (POST-CHECK): % planned products failed ID/SKU/JSON/isActive parity check.', v_missing_planned;
  END IF;

  SELECT md5(string_agg(
    concat_ws('|', p.id, p.category, p.name, p.price::text, p.stock::text, COALESCE(p.sku, ''), p.is_active::text, p.low_stock_threshold::text, p.updated_at, p.data_json),
    E'\n' ORDER BY p.id
  ))
  INTO v_post_existing_digest
  FROM public.products p
  WHERE p.id IN ('vyo-bags-01', 'vyo-bags-02', 'vyo-bags-03', 'vyo-beauty-01', 'vyo-beauty-02', 'vyo-beauty-03', 'vyo-elec-01', 'vyo-elec-02', 'vyo-elec-03', 'vyo-ess-01', 'vyo-ess-02', 'vyo-fash-01', 'vyo-fash-02', 'vyo-fash-03', 'vyo-fash-07', 'vyo-fit-01', 'vyo-fit-02', 'vyo-foot-01', 'vyo-foot-02', 'vyo-foot-03', 'vyo-gift-01', 'vyo-gift-02', 'vyo-home-01', 'vyo-home-02', 'vyo-home-03', 'vyo-jewel-01', 'vyo-jewel-02', 'vyo-jewel-03', 'vyo-men-01', 'vyo-men-02', 'vyo-men-03', 'vyo-stat-01', 'vyo-stat-02', 'vyo-toys-01', 'vyo-toys-02');
  IF v_post_existing_digest IS DISTINCT FROM v_pre_existing_digest THEN
    RAISE EXCEPTION 'ABORT (POST-CHECK): Byte-exact digest mismatch on preserved 35 live products!';
  END IF;

  SELECT COUNT(*) INTO v_dup_skus
  FROM (
    SELECT LOWER(sku)
    FROM public.products
    WHERE sku IS NOT NULL AND sku <> ''
    GROUP BY LOWER(sku)
    HAVING COUNT(*) > 1
  ) d;
  IF v_dup_skus > 0 THEN
    RAISE EXCEPTION 'ABORT (POST-CHECK): Found % duplicate case-insensitive SKUs post-insert.', v_dup_skus;
  END IF;

  -- Confirm zero expansion products leaked
  SELECT COUNT(*) INTO v_exp_products FROM public.products WHERE id IN ('vyo-exp-men-025', 'vyo-exp-kids-005', 'vyo-exp-women-014', 'vyo-exp-beauty-001', 'vyo-exp-home-001', 'vyo-exp-fit-001');
  IF v_exp_products > 0 THEN
    RAISE EXCEPTION 'ABORT (POST-CHECK): % excluded expansion products detected.', v_exp_products;
  END IF;

  -- Confirm ALL frequentlyBoughtTogetherIds on inserted rows resolve to an existing row in public.products
  SELECT COUNT(*) INTO v_unresolved_fbt
  FROM public.products p
  CROSS JOIN LATERAL jsonb_array_elements_text(
    CASE
      WHEN jsonb_typeof(p.data_json::jsonb -> 'frequentlyBoughtTogetherIds') = 'array'
        THEN p.data_json::jsonb -> 'frequentlyBoughtTogetherIds'
      ELSE '[]'::jsonb
    END
  ) AS ref_id
  WHERE p.id IN ('vyo-fash-04', 'vyo-fash-05', 'vyo-fash-06', 'vyo-jewel-04', 'vyo-beauty-04', 'vyo-elec-04', 'vyo-home-04', 'vyo-essen-01', 'vyo-essen-02', 'vyo-fash-08', 'vyo-fash-09', 'vyo-fash-10', 'vyo-fash-11', 'vyo-fash-12', 'vyo-fash-13', 'vyo-jewel-05', 'vyo-jewel-06', 'vyo-jewel-07', 'vyo-jewel-08', 'vyo-jewel-09', 'vyo-beauty-05', 'vyo-beauty-06', 'vyo-beauty-07', 'vyo-beauty-08', 'vyo-beauty-09', 'vyo-elec-05', 'vyo-elec-06', 'vyo-elec-07', 'vyo-elec-08', 'vyo-elec-09', 'vyo-home-05', 'vyo-home-06', 'vyo-home-07', 'vyo-home-08', 'vyo-home-09', 'vyo-foot-04', 'vyo-foot-05', 'vyo-foot-06', 'vyo-foot-07', 'vyo-foot-08', 'vyo-bags-04', 'vyo-bags-05', 'vyo-bags-06', 'vyo-toys-03', 'vyo-toys-04', 'vyo-toys-05', 'vyo-stat-03', 'vyo-stat-04', 'vyo-stat-05', 'vyo-fit-03', 'vyo-fit-04', 'vyo-fit-05', 'vyo-essen-03', 'vyo-essen-04', 'vyo-essen-05', 'vyo-gift-03', 'vyo-gift-04', 'vyo-gift-05', 'vyo-bags-07', 'vyo-bags-08', 'vyo-toys-06', 'vyo-toys-07', 'vyo-toys-08', 'vyo-stat-06', 'vyo-stat-07', 'vyo-stat-08', 'vyo-fit-06', 'vyo-fit-07', 'vyo-fit-08', 'vyo-essen-06', 'vyo-essen-07', 'vyo-essen-08', 'vyo-gift-06', 'vyo-gift-07', 'vyo-gift-08', 'vyo-men-04', 'vyo-men-05', 'vyo-men-06', 'vyo-men-07', 'vyo-hist-fash-01', 'vyo-hist-fash-07', 'vyo-hist-fash-02', 'vyo-hist-fash-03', 'vyo-hist-jewel-01', 'vyo-hist-jewel-02', 'vyo-hist-jewel-03', 'vyo-hist-beauty-01', 'vyo-hist-beauty-02', 'vyo-hist-beauty-03', 'vyo-hist-elec-01', 'vyo-hist-elec-02', 'vyo-hist-elec-03', 'vyo-hist-home-01', 'vyo-hist-home-02', 'vyo-hist-home-03', 'vyo-hist-foot-01', 'vyo-hist-foot-02', 'vyo-hist-foot-03', 'vyo-hist-bags-01', 'vyo-hist-bags-02', 'vyo-hist-toys-01', 'vyo-hist-toys-02', 'vyo-hist-stat-01', 'vyo-hist-fit-01', 'vyo-hist-gift-01', 'vyo-hist-bags-03', 'vyo-hist-stat-02', 'vyo-hist-fit-02', 'vyo-hist-gift-02', 'vyo-hist-men-01', 'vyo-hist-men-02', 'vyo-hist-men-03')
    AND NOT EXISTS (SELECT 1 FROM public.products target WHERE target.id = ref_id);
  IF v_unresolved_fbt > 0 THEN
    RAISE EXCEPTION 'ABORT (POST-CHECK): Found % unresolved frequentlyBoughtTogetherIds references.', v_unresolved_fbt;
  END IF;

  -- Confirm ZERO customer/order/wishlist/cart/review/inventory/return rows changed
  SELECT COUNT(*) INTO v_post_cart_count FROM public.cart_items;
  SELECT COUNT(*) INTO v_post_wishlist_count FROM public.wishlists;
  SELECT COUNT(*) INTO v_post_order_count FROM public.orders;
  SELECT COUNT(*) INTO v_post_review_count FROM public.product_reviews;
  SELECT COUNT(*) INTO v_post_inventory_log_count FROM public.inventory_logs;
  SELECT COUNT(*) INTO v_post_return_item_count FROM public.return_items;

  IF v_post_cart_count <> v_pre_cart_count
     OR v_post_wishlist_count <> v_pre_wishlist_count
     OR v_post_order_count <> v_pre_order_count
     OR v_post_review_count <> v_pre_review_count
     OR v_post_inventory_log_count <> v_pre_inventory_log_count
     OR v_post_return_item_count <> v_pre_return_item_count THEN
    RAISE EXCEPTION 'ABORT (POST-CHECK): Dependent customer/order table counts changed during product recovery!';
  END IF;

  SELECT
    COUNT(*) FILTER (WHERE COALESCE(is_active, 1) <> 0),
    COUNT(*) FILTER (WHERE COALESCE(is_active, 1) = 0)
  INTO v_active_products, v_archived_products
  FROM public.products;
  IF v_active_products <> 115
     OR v_archived_products <> 32 THEN
    RAISE EXCEPTION 'ABORT (POST-CHECK): Expected active=%, archived=%, found active=%, archived=%.',
      115, 32,
      v_active_products, v_archived_products;
  END IF;

  RAISE NOTICE 'PHASE 40 RECOVERY VERIFIED: total=%, active=%, archived=%, preserved_live=%, rerun=%, unresolved_fbt=0, dup_skus=0.',
    v_total_products, v_active_products, v_archived_products, 35, v_is_rerun;
END $$;

COMMIT;
