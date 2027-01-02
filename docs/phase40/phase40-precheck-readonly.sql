-- ============================================================================
-- VYORA PHASE 40 — READ-ONLY PRODUCTION PRECHECK & OWNER EVIDENCE SQL
-- Target: PostgreSQL 16 (Neon / Render) — RUN ON READ-ONLY ROLE OR SNAPSHOT BRANCH
-- Mutations: NONE (SELECT ONLY). Exposes ZERO passwords, tokens, keys, or PII.
-- ============================================================================

-- Q1: PostgreSQL identity, migration history, and core row counts
SELECT version() AS pg_version, current_database() AS db_name, now() AT TIME ZONE 'UTC' AS checked_at_utc;

SELECT version, applied_at FROM public.schema_migrations ORDER BY version ASC;

SELECT 'products_total' AS metric, COUNT(*)::bigint AS value FROM products
UNION ALL SELECT 'products_active', COUNT(*) FROM products WHERE COALESCE(is_active, 1) <> 0
UNION ALL SELECT 'products_inactive', COUNT(*) FROM products WHERE COALESCE(is_active, 1) = 0
UNION ALL SELECT 'products_hist_prefix', COUNT(*) FROM products WHERE id LIKE 'vyo-hist-%'
UNION ALL SELECT 'products_exp_prefix', COUNT(*) FROM products WHERE id LIKE 'vyo-exp-%'
UNION ALL SELECT 'products_empty_sku', COUNT(*) FROM products WHERE sku IS NULL OR btrim(sku) = ''
UNION ALL SELECT 'categories_total', COUNT(*) FROM categories
UNION ALL SELECT 'users_total', COUNT(*) FROM users
UNION ALL SELECT 'orders_total', COUNT(*) FROM orders
UNION ALL SELECT 'cart_items_total', COUNT(*) FROM cart_items
UNION ALL SELECT 'wishlists_total', COUNT(*) FROM wishlists
UNION ALL SELECT 'product_reviews_total', COUNT(*) FROM product_reviews
UNION ALL SELECT 'inventory_logs_total', COUNT(*) FROM inventory_logs
UNION ALL SELECT 'return_items_total', COUNT(*) FROM return_items;

-- Q2: Verify schema constraints & foreign keys on products and dependent tables
SELECT
  tc.table_name,
  tc.constraint_name,
  tc.constraint_type,
  kcu.column_name,
  ccu.table_name AS foreign_table_name,
  ccu.column_name AS foreign_column_name,
  rc.delete_rule
FROM information_schema.table_constraints tc
LEFT JOIN information_schema.key_column_usage kcu
  ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
LEFT JOIN information_schema.constraint_column_usage ccu
  ON tc.constraint_name = ccu.constraint_name AND tc.table_schema = ccu.table_schema
LEFT JOIN information_schema.referential_constraints rc
  ON tc.constraint_name = rc.constraint_name AND tc.table_schema = rc.constraint_schema
WHERE tc.table_schema = 'public'
  AND (
    tc.table_name = 'products'
    OR (tc.constraint_type = 'FOREIGN KEY' AND ccu.table_name = 'products')
  )
ORDER BY tc.table_name, tc.constraint_type, tc.constraint_name;

SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public' AND tablename = 'products'
ORDER BY indexname;

-- Q3: Fail-closed malformed JSON checks (PostgreSQL 16 pg_input_is_valid)
SELECT 'orders_invalid_json' AS check_name, COUNT(*)::bigint AS invalid_count
  FROM orders WHERE data_json IS NULL OR NOT pg_input_is_valid(data_json, 'jsonb')
UNION ALL SELECT 'products_invalid_json', COUNT(*)
  FROM products WHERE data_json IS NULL OR NOT pg_input_is_valid(data_json, 'jsonb')
UNION ALL SELECT 'payment_intents_invalid_json', COUNT(*)
  FROM payment_intents WHERE data_json IS NULL OR NOT pg_input_is_valid(data_json, 'jsonb')
UNION ALL SELECT 'home_banners_invalid_json', COUNT(*)
  FROM home_banners WHERE data_json IS NULL OR NOT pg_input_is_valid(data_json, 'jsonb')
UNION ALL SELECT 'cms_settings_invalid_json', COUNT(*)
  FROM cms_settings WHERE content_json IS NULL OR NOT pg_input_is_valid(content_json, 'jsonb');

-- Q4: Exact per-product dependency counts for all live products (run after Q3 = 0)
WITH order_item_refs AS (
  SELECT
    COALESCE(item->>'productId', item->>'product_id', item->'product'->>'id', item->>'id') AS product_id,
    COUNT(*)::bigint AS order_line_refs,
    COUNT(DISTINCT o.id)::bigint AS order_count
  FROM orders o
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE
      WHEN pg_input_is_valid(o.data_json, 'jsonb') AND jsonb_typeof(o.data_json::jsonb -> 'items') = 'array'
        THEN o.data_json::jsonb -> 'items'
      ELSE '[]'::jsonb
    END
  ) AS item
  GROUP BY 1
)
SELECT
  p.id,
  p.sku,
  p.category,
  p.stock,
  COALESCE(p.is_active, 1) AS is_active,
  COALESCE(oi.order_count, 0) AS orders_count,
  COALESCE(oi.order_line_refs, 0) AS order_line_refs,
  (SELECT COUNT(*) FROM return_items ri WHERE ri.product_id = p.id OR (p.sku IS NOT NULL AND p.sku <> '' AND LOWER(ri.sku) = LOWER(p.sku))) AS return_item_refs,
  (SELECT COUNT(*) FROM wishlists w WHERE w.product_id = p.id) AS wishlist_refs,
  (SELECT COUNT(*) FROM cart_items c WHERE c.product_id = p.id) AS cart_refs,
  (SELECT COUNT(*) FROM product_reviews pr WHERE pr.product_id = p.id) AS review_refs,
  (SELECT COUNT(*) FROM inventory_logs il WHERE il.product_id = p.id OR (p.sku IS NOT NULL AND p.sku <> '' AND LOWER(il.sku) = LOWER(p.sku))) AS inventory_log_refs
FROM products p
LEFT JOIN order_item_refs oi ON oi.product_id = p.id
ORDER BY p.id;

-- Q5: Reverse orphan checks & live ID/SKU collision check against Phase 40 manifest
SELECT 'orphan_inventory_logs' AS check_name, COUNT(*)::bigint AS count
  FROM inventory_logs il WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.id = il.product_id)
UNION ALL SELECT 'orphan_product_reviews', COUNT(*)
  FROM product_reviews pr WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.id = pr.product_id)
UNION ALL SELECT 'orphan_return_items', COUNT(*)
  FROM return_items ri WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.id = ri.product_id)
UNION ALL SELECT 'missing_expected_live_ids', COUNT(*)
  FROM (VALUES ('vyo-bags-01'), ('vyo-bags-02'), ('vyo-bags-03'), ('vyo-beauty-01'), ('vyo-beauty-02'), ('vyo-beauty-03'), ('vyo-elec-01'), ('vyo-elec-02'), ('vyo-elec-03'), ('vyo-ess-01'), ('vyo-ess-02'), ('vyo-fash-01'), ('vyo-fash-02'), ('vyo-fash-03'), ('vyo-fash-07'), ('vyo-fit-01'), ('vyo-fit-02'), ('vyo-foot-01'), ('vyo-foot-02'), ('vyo-foot-03'), ('vyo-gift-01'), ('vyo-gift-02'), ('vyo-home-01'), ('vyo-home-02'), ('vyo-home-03'), ('vyo-jewel-01'), ('vyo-jewel-02'), ('vyo-jewel-03'), ('vyo-men-01'), ('vyo-men-02'), ('vyo-men-03'), ('vyo-stat-01'), ('vyo-stat-02'), ('vyo-toys-01'), ('vyo-toys-02')) AS e(id)
  WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.id = e.id)
UNION ALL SELECT 'unexpected_sku_collisions_with_planned_112', COUNT(*)
  FROM products p
  WHERE p.sku IS NOT NULL AND p.sku <> ''
    AND LOWER(p.sku) IN ('vy-fash-04', 'vy-fash-05', 'vy-fash-06', 'vy-jewel-04', 'vy-beauty-04', 'vy-elec-04', 'vy-home-04', 'vy-essen-01', 'vy-essen-02', 'vy-fash-08', 'vy-fash-09', 'vy-fash-10', 'vy-fash-11', 'vy-fash-12', 'vy-fash-13', 'vy-jewel-05', 'vy-jewel-06', 'vy-jewel-07', 'vy-jewel-08', 'vy-jewel-09', 'vy-beauty-05', 'vy-beauty-06', 'vy-beauty-07', 'vy-beauty-08', 'vy-beauty-09', 'vy-elec-05', 'vy-elec-06', 'vy-elec-07', 'vy-elec-08', 'vy-elec-09', 'vy-home-05', 'vy-home-06', 'vy-home-07', 'vy-home-08', 'vy-home-09', 'vy-foot-04', 'vy-foot-05', 'vy-foot-06', 'vy-foot-07', 'vy-foot-08', 'vy-bags-04', 'vy-bags-05', 'vy-bags-06', 'vy-toys-03', 'vy-toys-04', 'vy-toys-05', 'vy-stat-03', 'vy-stat-04', 'vy-stat-05', 'vy-fit-03', 'vy-fit-04', 'vy-fit-05', 'vy-essen-03', 'vy-essen-04', 'vy-essen-05', 'vy-gift-03', 'vy-gift-04', 'vy-gift-05', 'vy-bags-07', 'vy-bags-08', 'vy-toys-06', 'vy-toys-07', 'vy-toys-08', 'vy-stat-06', 'vy-stat-07', 'vy-stat-08', 'vy-fit-06', 'vy-fit-07', 'vy-fit-08', 'vy-essen-06', 'vy-essen-07', 'vy-essen-08', 'vy-gift-06', 'vy-gift-07', 'vy-gift-08', 'vy-men-04', 'vy-men-05', 'vy-men-06', 'vy-men-07', 'vy-hist-fash-01', 'vy-hist-fash-07', 'vy-hist-fash-02', 'vy-hist-fash-03', 'vy-hist-jewel-01', 'vy-hist-jewel-02', 'vy-hist-jewel-03', 'vy-hist-beauty-01', 'vy-hist-beauty-02', 'vy-hist-beauty-03', 'vy-hist-elec-01', 'vy-hist-elec-02', 'vy-hist-elec-03', 'vy-hist-home-01', 'vy-hist-home-02', 'vy-hist-home-03', 'vy-hist-foot-01', 'vy-hist-foot-02', 'vy-hist-foot-03', 'vy-hist-bags-01', 'vy-hist-bags-02', 'vy-hist-toys-01', 'vy-hist-toys-02', 'vy-hist-stat-01', 'vy-hist-fit-01', 'vy-hist-gift-01', 'vy-hist-bags-03', 'vy-hist-stat-02', 'vy-hist-fit-02', 'vy-hist-gift-02', 'vy-hist-men-01', 'vy-hist-men-02', 'vy-hist-men-03');

-- Q6: Duplicate SKU guard across existing table
SELECT LOWER(sku) AS lower_sku, COUNT(*)::bigint AS cnt
FROM products
WHERE sku IS NOT NULL AND sku <> ''
GROUP BY LOWER(sku)
HAVING COUNT(*) > 1;

-- Q7: Non-secret notification delivery health aggregate (no emails or tokens)
SELECT channel, status, COUNT(*)::bigint AS delivery_count, MAX(updated_at) AS last_updated_at
FROM notification_deliveries
GROUP BY channel, status
ORDER BY channel, status;
