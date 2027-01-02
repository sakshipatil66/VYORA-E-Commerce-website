import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { ORDERED_CATEGORIES } from '../src/data/categories';
import {
  buildAdditiveSyncPlan,
  toDerivedSku,
  toHistoricalBackupId,
  type PlannedAdditiveProductInsert
} from '../src/data/historicalCatalogSync';
import { INITIAL_PRODUCTS } from '../src/data/products';
import { VERIFIED_EXPANSION_PRODUCTS } from '../src/data/verifiedExpansionProducts';
import type { Product } from '../src/types';
import {
  APPROVED_ARCHIVED_OVERLAPPING_PRODUCTS,
  auditProductReferences,
  buildRollbackPlanReport,
  prepareSyncProductRecords,
  verifyIdAndCaseInsensitiveSkuUniqueness,
  type ExistingProductRowSnapshot,
  type PreparedSyncProductRecord
} from './sync-historical-catalog-stage3';

export type ArchiveProfile = 'zero-duplicate' | 'stage3';

interface ReconciliationMismatch {
  id: string;
  prodSku: string;
  initSku: string;
  prodName: string;
  initName: string;
  prodCat: string;
  initCat: string;
  prodPrice: number;
  initPrice: number;
  prodOrig: number;
  initOrig: number;
  prodStock: number;
  initStock: number;
  sameImageAsInitId: string | null;
}

interface ReconciliationLegacyOnly {
  id: string;
  sku: string;
  name: string;
  category: string;
  price: number;
  originalPrice?: number;
  stock: number;
  primaryImage?: string;
}

interface ReconciliationFile {
  generatedAt: string;
  counts: {
    prodTotal: number;
    initialTotal: number;
    expansionTotal: number;
    exactMatches: number;
    mismatches: number;
    legacyOnly: number;
    missingFromProd: number;
    expansionInProd: number;
  };
  mismatches: ReconciliationMismatch[];
  legacyOnly: ReconciliationLegacyOnly[];
}

export interface Phase40ArchiveDecision {
  targetId: string;
  originalHistoricalId: string;
  strategy: 'direct' | 'remapped_collision';
  overlapType: 'essentials_overlap' | 'missing79_remapped_image' | 'colliding33_self_image' | 'colliding33_swapped_image';
  overlapsExistingLiveId: string;
  reason: string;
}

const FIXED_RECOVERY_TIMESTAMP = '2027-01-02T00:00:00.000Z';

const sqlString = (value: string): string => `'${value.replace(/'/g, "''")}'`;

const sqlDollarQuote = (value: string, baseTag = 'vyo'): string => {
  let tag = baseTag;
  let attempt = 1;
  while (value.includes(`$${tag}$`)) {
    attempt += 1;
    tag = `${baseTag}_${attempt}`;
  }
  return `$${tag}$${value}$${tag}$`;
};

const sqlIdList = (ids: readonly string[]): string =>
  ids.map((id) => sqlString(id)).join(', ');

export function buildZeroDuplicateArchiveMap(
  reconciliation: ReconciliationFile,
  existing35Ids: ReadonlySet<string>
): ReadonlyMap<string, Phase40ArchiveDecision> {
  const decisions = new Map<string, Phase40ArchiveDecision>();

  // 1. Existing Stage 3 approved overlaps (includes 2 essentials overlaps + 1 missing79 remapped + 5 self-image)
  for (const [targetId, meta] of Object.entries(APPROVED_ARCHIVED_OVERLAPPING_PRODUCTS)) {
    let overlapType: Phase40ArchiveDecision['overlapType'] = 'colliding33_self_image';
    let originalHistoricalId = targetId;
    let strategy: 'direct' | 'remapped_collision' = 'direct';

    if (targetId === 'vyo-essen-01' || targetId === 'vyo-essen-04') {
      overlapType = 'essentials_overlap';
    } else if (targetId === 'vyo-elec-06') {
      overlapType = 'missing79_remapped_image';
    } else if (targetId.startsWith('vyo-hist-')) {
      strategy = 'remapped_collision';
      originalHistoricalId = `vyo-${targetId.slice('vyo-hist-'.length)}`;
      overlapType = 'colliding33_self_image';
    }

    decisions.set(targetId, {
      targetId,
      originalHistoricalId,
      strategy,
      overlapType,
      overlapsExistingLiveId: meta.overlapsExistingId,
      reason: meta.reason
    });
  }

  // 2. Remaining image-based overlaps from Phase 35 verified baseline
  for (const m of reconciliation.mismatches) {
    if (!m.sameImageAsInitId) continue;

    if (m.sameImageAsInitId === m.id) {
      const targetId = toHistoricalBackupId(m.id);
      if (!decisions.has(targetId)) {
        decisions.set(targetId, {
          targetId,
          originalHistoricalId: m.id,
          strategy: 'remapped_collision',
          overlapType: 'colliding33_self_image',
          overlapsExistingLiveId: m.id,
          reason: `Self-image duplicate of preserved live product "${m.prodName}" (${m.id})`
        });
      }
    } else if (existing35Ids.has(m.sameImageAsInitId)) {
      const targetId = toHistoricalBackupId(m.sameImageAsInitId);
      if (!decisions.has(targetId)) {
        decisions.set(targetId, {
          targetId,
          originalHistoricalId: m.sameImageAsInitId,
          strategy: 'remapped_collision',
          overlapType: 'colliding33_swapped_image',
          overlapsExistingLiveId: m.id,
          reason: `Swapped/remapped image duplicate: live "${m.prodName}" (${m.id}) already uses this product's primary image`
        });
      }
    } else {
      const targetId = m.sameImageAsInitId;
      if (!decisions.has(targetId)) {
        decisions.set(targetId, {
          targetId,
          originalHistoricalId: m.sameImageAsInitId,
          strategy: 'direct',
          overlapType: 'missing79_remapped_image',
          overlapsExistingLiveId: m.id,
          reason: `Remapped-image duplicate: live "${m.prodName}" (${m.id}) already uses this product's primary image`
        });
      }
    }
  }

  return decisions;
}

export function generatePrecheckReadonlySql(expectedPreservedIds: readonly string[], plannedNewSkus: readonly string[]): string {
  const preservedSql = sqlIdList(expectedPreservedIds);
  const newSkusLowerSql = plannedNewSkus.map((s) => sqlString(s.toLowerCase())).join(', ');

  return `-- ============================================================================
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
  FROM (VALUES ${expectedPreservedIds.map((id) => `(${sqlString(id)})`).join(', ')}) AS e(id)
  WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.id = e.id)
UNION ALL SELECT 'unexpected_sku_collisions_with_planned_112', COUNT(*)
  FROM products p
  WHERE p.sku IS NOT NULL AND p.sku <> ''
    AND LOWER(p.sku) IN (${newSkusLowerSql});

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
`;
}

export function generateRecoverySql(params: {
  archiveProfile: ArchiveProfile;
  batchTimestamp: string;
  preservedExistingIds: readonly string[];
  preparedRecords: readonly PreparedSyncProductRecord[];
  categoryInserts: readonly { id: string; label: string; description: string; image: string }[];
  excludedExpansionIds: readonly string[];
  activeTargetIds: readonly string[];
  archivedTargetIds: readonly string[];
  manifestSha256: string;
}): string {
  const {
    archiveProfile,
    batchTimestamp,
    preservedExistingIds,
    preparedRecords,
    categoryInserts,
    excludedExpansionIds,
    activeTargetIds,
    archivedTargetIds,
    manifestSha256
  } = params;

  const preservedSql = sqlIdList(preservedExistingIds);
  const insertedIds = preparedRecords.map((r) => r.sqlRow.id);
  const insertedIdsSql = sqlIdList(insertedIds);
  const plannedSkuPairsSql = preparedRecords
    .map((r) => `(${sqlString(r.sqlRow.id)}, ${sqlString(r.sqlRow.sku)})`)
    .join(',\n      ');
  const excludedExpSql = sqlIdList(excludedExpansionIds);

  const categoryRowsSql =
    categoryInserts.length > 0
      ? categoryInserts
          .map(
            (cat) =>
              `  INSERT INTO public.categories (id, label, description, image)\n  VALUES (${sqlString(cat.id)}, ${sqlString(cat.label)}, ${sqlString(cat.description)}, ${sqlString(cat.image)})\n  ON CONFLICT (id) DO NOTHING;`
          )
          .join('\n')
      : '  -- All 12 canonical categories are already present in the baseline.';

  const productInsertsSql = preparedRecords
    .map((rec) => {
      const s = rec.sqlRow;
      const modeComment =
        rec.planItem.strategy === 'direct'
          ? `direct (${s.is_active === 1 ? 'ACTIVE' : 'ARCHIVED'})`
          : `remapped from ${rec.planItem.originalHistoricalId} (${s.is_active === 1 ? 'ACTIVE' : 'ARCHIVED'})`;
      const reasonLine = rec.archiveReason ? ` -- ${rec.archiveReason}` : '';
      return `  -- ${s.id} | ${s.sku} | ${modeComment}${reasonLine}
  INSERT INTO public.products (
    id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
  ) VALUES (
    ${sqlString(s.id)},
    ${sqlString(s.category)},
    ${sqlString(s.name)},
    ${Number(s.price)},
    ${Number(s.stock)},
    ${sqlString(s.sku)},
    ${Number(s.is_active)},
    ${Number(s.low_stock_threshold)},
    ${sqlString(s.updated_at)},
    ${sqlDollarQuote(s.data_json, 'vyo_json')}
  )
  ON CONFLICT (id) DO NOTHING;`;
    })
    .join('\n\n');

  const expectedFinalTotal = preservedExistingIds.length + preparedRecords.length;

  return `-- ============================================================================
-- VYORA PHASE 40 — ZERO-LOSS ADDITIVE PRODUCTION CATALOGUE RECOVERY SQL
-- ============================================================================
-- DO NOT EXECUTE ON PRODUCTION UNTIL:
--   1. Fresh Neon/PostgreSQL backup branch/snapshot is verified & restore-tested.
--   2. Owner runs docs/phase40/phase40-precheck-readonly.sql (Q1-Q7) and reviews.
--   3. Owner executes this file on an isolated staging/recovery branch FIRST.
--   4. Owner gives explicit written approval for production execution.
--
-- Archive Profile   : ${archiveProfile}
-- Batch Timestamp   : ${batchTimestamp}
-- Manifest SHA-256  : ${manifestSha256}
-- Preserved Live IDs: ${preservedExistingIds.length} (ZERO UPDATEs, ZERO DELETEs)
-- Planned Inserts   : ${preparedRecords.length} (79 direct + 33 vyo-hist-* remapped)
-- Active New Inserts: ${activeTargetIds.length} (is_active = 1)
-- Archived Overlaps : ${archivedTargetIds.length} (is_active = 0; prevents duplicate storefront images)
-- Expected Final DB : ${expectedFinalTotal} rows (${preservedExistingIds.length + activeTargetIds.length} active storefront rows)
-- Excluded Expansion: ${excludedExpansionIds.length} (VERIFIED_EXPANSION_PRODUCTS strictly NOT seeded)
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
  SELECT COUNT(*) INTO v_exp_products FROM public.products WHERE id IN (${excludedExpSql});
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
  FROM (VALUES ${preservedExistingIds.map((id) => `(${sqlString(id)})`).join(', ')}) AS e(id)
  WHERE NOT EXISTS (SELECT 1 FROM public.products p WHERE p.id = e.id);
  IF v_missing_live > 0 THEN
    RAISE EXCEPTION 'ABORT: % expected pre-existing live product IDs are missing from public.products', v_missing_live;
  END IF;

  -- 5. Precondition: allow either clean pre-recovery (35 rows, 0 vyo-hist-*) OR exact idempotent rerun (147 rows, 33 vyo-hist-*)
  IF v_total_products = ${expectedFinalTotal} AND v_hist_products = 33 THEN
    SELECT COUNT(*) INTO v_missing_planned
    FROM (VALUES
      ${plannedSkuPairsSql}
    ) AS planned(id, sku)
    WHERE NOT EXISTS (SELECT 1 FROM public.products p WHERE p.id = planned.id);
    IF v_missing_planned = 0 THEN
      v_is_rerun := true;
    ELSE
      RAISE EXCEPTION 'ABORT: Database has % rows and 33 vyo-hist-* rows, but % planned manifest IDs are missing.', v_total_products, v_missing_planned;
    END IF;
  ELSIF v_total_products <> ${preservedExistingIds.length} OR v_hist_products <> 0 THEN
    RAISE EXCEPTION 'ABORT: Unexpected pre-recovery state (products=%, vyo-hist-*=%). Expected either (products=%, vyo-hist-*=0) or already-recovered (products=%, vyo-hist-*=33).',
      v_total_products, v_hist_products, ${preservedExistingIds.length}, ${expectedFinalTotal};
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
      ${plannedSkuPairsSql}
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
    E'\\n' ORDER BY p.id
  ))
  INTO v_pre_existing_digest
  FROM public.products p
  WHERE p.id IN (${preservedSql});

  IF v_is_rerun THEN
    RAISE NOTICE 'IDEMPOTENT RERUN: All 147 rows already present; skipping inserts and running full post-recovery invariants.';
  ELSE
    -- 9. Insert missing canonical categories (additive only)
${categoryRowsSql}

    -- 10. Insert all 112 INITIAL_PRODUCTS (79 direct + 33 vyo-hist-* remapped; ZERO updates/deletes)
${productInsertsSql}
  END IF;

  -- 11. Post-recovery invariant verification (any failure rolls back entire transaction!)
  SELECT COUNT(*) INTO v_total_products FROM public.products;
  IF v_total_products <> ${expectedFinalTotal} THEN
    RAISE EXCEPTION 'ABORT (POST-CHECK): Expected % total products, found %.', ${expectedFinalTotal}, v_total_products;
  END IF;

  SELECT COUNT(*) INTO v_missing_planned
  FROM (VALUES
      ${plannedSkuPairsSql}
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
    E'\\n' ORDER BY p.id
  ))
  INTO v_post_existing_digest
  FROM public.products p
  WHERE p.id IN (${preservedSql});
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
  SELECT COUNT(*) INTO v_exp_products FROM public.products WHERE id IN (${excludedExpSql});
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
  WHERE p.id IN (${insertedIdsSql})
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
  IF v_active_products <> ${preservedExistingIds.length + activeTargetIds.length}
     OR v_archived_products <> ${archivedTargetIds.length} THEN
    RAISE EXCEPTION 'ABORT (POST-CHECK): Expected active=%, archived=%, found active=%, archived=%.',
      ${preservedExistingIds.length + activeTargetIds.length}, ${archivedTargetIds.length},
      v_active_products, v_archived_products;
  END IF;

  RAISE NOTICE 'PHASE 40 RECOVERY VERIFIED: total=%, active=%, archived=%, preserved_live=%, rerun=%, unresolved_fbt=0, dup_skus=0.',
    v_total_products, v_active_products, v_archived_products, ${preservedExistingIds.length}, v_is_rerun;
END $$;

COMMIT;
`;
}

export function generateRollbackSql(
  insertedIds: readonly string[],
  preservedExistingIds: readonly string[]
): string {
  const report = buildRollbackPlanReport(insertedIds, preservedExistingIds);
  const insertedSql = sqlIdList(insertedIds);
  const preservedSql = sqlIdList(preservedExistingIds);

  return `-- ============================================================================
-- VYORA PHASE 40 — FAIL-CLOSED SURGICAL ROLLBACK SQL
-- ============================================================================
-- PRIMARY ROLLBACK (ALWAYS PREFERRED):
--   Restore/reset from the verified pre-recovery Neon branch/PostgreSQL snapshot.
--
-- SECONDARY SURGICAL ROLLBACK (ONLY IF ZERO CUSTOMER/ORDER/WISHLIST REFS EXIST):
--   This transaction refuses to DELETE ANY row unless ALL relational and JSON
--   reference counts for the 112 manifest-inserted IDs are strictly 0.
--   This guarantees wishlists.product_id ON DELETE CASCADE NEVER drops a row.
--   The 35 preserved pre-existing live product IDs are explicitly excluded.
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_refs bigint;
  v_remaining integer;
  v_invalid_json bigint;
BEGIN
  LOCK TABLE public.products IN SHARE ROW EXCLUSIVE MODE;

  SELECT
    (SELECT COUNT(*) FROM public.orders WHERE data_json IS NULL OR NOT pg_input_is_valid(data_json, 'jsonb')) +
    (SELECT COUNT(*) FROM public.payment_intents WHERE data_json IS NULL OR NOT pg_input_is_valid(data_json, 'jsonb')) +
    (SELECT COUNT(*) FROM public.products WHERE data_json IS NULL OR NOT pg_input_is_valid(data_json, 'jsonb')) +
    (SELECT COUNT(*) FROM public.home_banners WHERE data_json IS NULL OR NOT pg_input_is_valid(data_json, 'jsonb')) +
    (SELECT COUNT(*) FROM public.cms_settings WHERE content_json IS NULL OR NOT pg_input_is_valid(content_json, 'jsonb'))
  INTO v_invalid_json;
  IF v_invalid_json > 0 THEN
    RAISE EXCEPTION 'ABORT ROLLBACK: % rows contain invalid JSON; cannot safely prove zero references. Use snapshot restore instead.', v_invalid_json;
  END IF;

  SELECT
    (SELECT COUNT(*) FROM public.cart_items WHERE product_id IN (${insertedSql})) +
    (SELECT COUNT(*) FROM public.wishlists WHERE product_id IN (${insertedSql})) +
    (SELECT COUNT(*) FROM public.product_reviews WHERE product_id IN (${insertedSql})) +
    (SELECT COUNT(*) FROM public.inventory_logs WHERE product_id IN (${insertedSql})) +
    (SELECT COUNT(*) FROM public.return_items WHERE product_id IN (${insertedSql})) +
    (SELECT COUNT(*) FROM public.orders o WHERE EXISTS (
      SELECT 1 FROM jsonb_array_elements(
        CASE WHEN jsonb_typeof(o.data_json::jsonb->'items') = 'array' THEN o.data_json::jsonb->'items' ELSE '[]'::jsonb END
      ) item
      WHERE COALESCE(item->>'productId', item->>'product_id', item->'product'->>'id', item->>'id') IN (${insertedSql})
    )) +
    (SELECT COUNT(*) FROM public.payment_intents pi WHERE
      (pi.data_json::jsonb->>'productId') IN (${insertedSql})
      OR (pi.data_json::jsonb->>'product_id') IN (${insertedSql})
      OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(
          CASE WHEN jsonb_typeof(pi.data_json::jsonb->'items') = 'array' THEN pi.data_json::jsonb->'items' ELSE '[]'::jsonb END
        ) item
        WHERE COALESCE(item->>'productId', item->>'product_id', item->'product'->>'id', item->>'id') IN (${insertedSql})
      )
      OR EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(
          CASE WHEN jsonb_typeof(pi.data_json::jsonb->'productIds') = 'array' THEN pi.data_json::jsonb->'productIds' ELSE '[]'::jsonb END
        ) pid
        WHERE pid IN (${insertedSql})
      )
    ) +
    (SELECT COUNT(*) FROM public.products p WHERE p.id NOT IN (${insertedSql}) AND EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(
        CASE WHEN jsonb_typeof(p.data_json::jsonb->'frequentlyBoughtTogetherIds') = 'array' THEN p.data_json::jsonb->'frequentlyBoughtTogetherIds' ELSE '[]'::jsonb END
      ) ref_id
      WHERE ref_id IN (${insertedSql})
    )) +
    (SELECT COUNT(*) FROM public.home_banners hb WHERE
      (hb.data_json::jsonb->>'productId') IN (${insertedSql})
      OR (hb.data_json::jsonb->>'product_id') IN (${insertedSql})
      OR EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(
          CASE WHEN jsonb_typeof(hb.data_json::jsonb->'productIds') = 'array' THEN hb.data_json::jsonb->'productIds' ELSE '[]'::jsonb END
        ) pid
        WHERE pid IN (${insertedSql})
      )
    ) +
    (SELECT COUNT(*) FROM public.cms_settings cs WHERE
      (cs.content_json::jsonb->>'productId') IN (${insertedSql})
      OR EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(
          CASE WHEN jsonb_typeof(cs.content_json::jsonb->'featuredProductIds') = 'array' THEN cs.content_json::jsonb->'featuredProductIds' ELSE '[]'::jsonb END
        ) pid
        WHERE pid IN (${insertedSql})
      )
    )
  INTO v_refs;

  IF v_refs > 0 THEN
    RAISE EXCEPTION 'ABORT ROLLBACK: Found % active/historical references to Phase 40 inserted products. Restore from snapshot instead of deleting.', v_refs;
  END IF;

  DELETE FROM public.products
  WHERE id IN (${insertedSql})
    AND id NOT IN (${preservedSql});

  SELECT COUNT(*) INTO v_remaining FROM public.products;
  IF v_remaining <> ${preservedExistingIds.length} THEN
    RAISE EXCEPTION 'ABORT ROLLBACK: Expected % remaining products after surgical rollback, found %.', ${preservedExistingIds.length}, v_remaining;
  END IF;

  RAISE NOTICE 'PHASE 40 SURGICAL ROLLBACK COMPLETE: % preserved live products intact.', v_remaining;
END $$;

COMMIT;

-- Reference precheck SQL from Stage 3 helper:
/*
${report.precheckSql}
*/
`;
}

export function buildPhase40RecoveryArtifacts(options?: {
  baselinePath?: string;
  outDir?: string;
  archiveProfile?: ArchiveProfile;
  batchTimestamp?: string;
}) {
  const projectRoot = resolve(import.meta.dirname, '..');
  const baselinePath = resolve(projectRoot, options?.baselinePath || 'docs/phase35-qa/reconciliation-data.json');
  const outDir = resolve(projectRoot, options?.outDir || 'docs/phase40');
  const archiveProfile: ArchiveProfile = options?.archiveProfile || 'zero-duplicate';
  const batchTimestamp = options?.batchTimestamp || FIXED_RECOVERY_TIMESTAMP;

  if (!existsSync(baselinePath)) {
    throw new Error(`Baseline reconciliation file not found: ${baselinePath}`);
  }

  const reconciliation = JSON.parse(readFileSync(baselinePath, 'utf8')) as ReconciliationFile;

  const existingRows: ExistingProductRowSnapshot[] = [
    ...reconciliation.mismatches.map((m) => ({
      id: m.id,
      category: m.prodCat,
      name: m.prodName,
      price: m.prodPrice,
      stock: m.prodStock,
      sku: m.prodSku,
      is_active: 1,
      low_stock_threshold: 10,
      updated_at: batchTimestamp,
      data_json: JSON.stringify({ id: m.id, sku: m.prodSku, name: m.prodName })
    })),
    ...reconciliation.legacyOnly.map((l) => ({
      id: l.id,
      category: l.category,
      name: l.name,
      price: l.price,
      stock: l.stock,
      sku: l.sku,
      is_active: 1,
      low_stock_threshold: 10,
      updated_at: batchTimestamp,
      data_json: JSON.stringify({ id: l.id, sku: l.sku, name: l.name })
    }))
  ].sort((a, b) => a.id.localeCompare(b.id));

  const existing35Ids = new Set(existingRows.map((r) => r.id));
  const categoryIds = ORDERED_CATEGORIES.map((c) => c.id);

  // Build deterministic zero-loss additive plan (79 direct + 33 remapped vyo-hist-*)
  const plan = buildAdditiveSyncPlan(
    existingRows.map((r) => ({ id: r.id, sku: r.sku, name: r.name })),
    categoryIds,
    INITIAL_PRODUCTS,
    ORDERED_CATEGORIES
  );

  const archiveDecisionsMap = buildZeroDuplicateArchiveMap(reconciliation, existing35Ids);
  const archivedTargetIdsSet: ReadonlySet<string> =
    archiveProfile === 'stage3'
      ? new Set(Object.keys(APPROVED_ARCHIVED_OVERLAPPING_PRODUCTS))
      : new Set(archiveDecisionsMap.keys());

  const preparedRecords = prepareSyncProductRecords(
    plan,
    INITIAL_PRODUCTS,
    batchTimestamp,
    archivedTargetIdsSet
  );

  // Annotate exact archive reasons for zero-duplicate entries beyond Stage 3
  for (const rec of preparedRecords) {
    const decision = archiveDecisionsMap.get(rec.sqlRow.id);
    if (archivedTargetIdsSet.has(rec.sqlRow.id) && decision) {
      rec.archiveReason = decision.reason;
    }
  }

  // Strictly fail if any expansion product appears in the plan
  const excludedExpansionIds = VERIFIED_EXPANSION_PRODUCTS.map((p) => p.id);
  const excludedExpansionSet = new Set(excludedExpansionIds);
  for (const rec of preparedRecords) {
    if (excludedExpansionSet.has(rec.sqlRow.id) || excludedExpansionSet.has(rec.planItem.originalHistoricalId)) {
      throw new Error(`FORBIDDEN: Expansion product ${rec.sqlRow.id} leaked into Phase 40 recovery plan!`);
    }
  }

  // Strictly verify ID & case-insensitive SKU uniqueness across all 35 + 112 = 147 rows
  verifyIdAndCaseInsensitiveSkuUniqueness(existingRows, preparedRecords);

  // Verify zero duplicate primary images among newly-inserted active records
  const activeRecords = preparedRecords.filter((r) => r.sqlRow.is_active === 1);
  const archivedRecords = preparedRecords.filter((r) => r.sqlRow.is_active === 0);
  if (archiveProfile === 'zero-duplicate') {
    const seenImgs = new Set<string>();
    for (const rec of activeRecords) {
      const img = rec.parsedProduct.primaryImage;
      if (seenImgs.has(img)) {
        throw new Error(`Duplicate primary image detected among active new inserts: ${rec.sqlRow.id} -> ${img}`);
      }
      seenImgs.add(img);
    }
    const initById = new Map<string, Product>(INITIAL_PRODUCTS.map((p) => [p.id, p]));
    for (const m of reconciliation.mismatches) {
      if (!m.sameImageAsInitId) continue;
      const liveImgProxy = initById.get(m.sameImageAsInitId)?.primaryImage;
      if (liveImgProxy && seenImgs.has(liveImgProxy)) {
        throw new Error(
          `Active new insert overlaps live product ${m.id}'s matched primary image (${m.sameImageAsInitId})`
        );
      }
    }
  }

  const refAudit = auditProductReferences(existingRows, plan, preparedRecords);
  if (refAudit.danglingMissingTargetCount > 0 || refAudit.resolvesToDifferentProductCount > 0) {
    throw new Error(
      `Reference audit failed: dangling=${refAudit.danglingMissingTargetCount}, mismatched=${refAudit.resolvesToDifferentProductCount}`
    );
  }

  const preservedExistingIds = existingRows.map((r) => r.id);
  const insertedIds = preparedRecords.map((r) => r.sqlRow.id);
  const activeTargetIds = activeRecords.map((r) => r.sqlRow.id);
  const archivedTargetIds = archivedRecords.map((r) => r.sqlRow.id);

  // Compute deterministic manifest hash
  const hashPayload = JSON.stringify({
    archiveProfile,
    batchTimestamp,
    preservedExistingIds,
    records: preparedRecords.map((r) => ({
      id: r.sqlRow.id,
      sku: r.sqlRow.sku,
      isActive: r.sqlRow.is_active,
      dataHash: createHash('sha256').update(r.sqlRow.data_json).digest('hex')
    }))
  });
  const manifestSha256 = createHash('sha256').update(hashPayload).digest('hex');

  const manifest = {
    schemaVersion: 'phase40.v1',
    generatedFromBaseline: options?.baselinePath || 'docs/phase35-qa/reconciliation-data.json',
    baselineGeneratedAt: reconciliation.generatedAt,
    archiveProfile,
    batchTimestamp,
    manifestSha256,
    counts: {
      preservedExistingLiveRows: preservedExistingIds.length,
      initialProductsPreserved: INITIAL_PRODUCTS.length,
      directInserts: plan.directInserts.length,
      remappedCollisionInserts: plan.collisionRemappedInserts.length,
      totalPlannedInserts: preparedRecords.length,
      activeNewInserts: activeTargetIds.length,
      archivedNewOverlaps: archivedTargetIds.length,
      expectedFinalTotalRows: preservedExistingIds.length + preparedRecords.length,
      expectedFinalActiveStorefrontRows: preservedExistingIds.length + activeTargetIds.length,
      excludedExpansionProducts: excludedExpansionIds.length
    },
    excludedExpansionProducts: VERIFIED_EXPANSION_PRODUCTS.map((p) => ({
      id: p.id,
      sku: p.sku || toDerivedSku(p.id),
      name: p.name,
      category: p.category,
      discountPrice: p.discountPrice,
      originalPrice: p.originalPrice
    })),
    preservedExistingLiveIds: preservedExistingIds,
    directInserts: plan.directInserts.map((item: PlannedAdditiveProductInsert) => {
      const rec = preparedRecords.find((r) => r.sqlRow.id === item.targetId)!;
      const decision = archiveDecisionsMap.get(item.targetId);
      return {
        targetId: item.targetId,
        targetSku: item.targetSku,
        category: item.product.category,
        name: item.product.name,
        isActive: rec.sqlRow.is_active === 1,
        overlapType: rec.sqlRow.is_active === 0 ? decision?.overlapType ?? null : null,
        overlapsExistingLiveId: rec.sqlRow.is_active === 0 ? decision?.overlapsExistingLiveId ?? null : null,
        archiveReason: rec.sqlRow.is_active === 0 ? rec.archiveReason : null
      };
    }),
    remappedCollisionInserts: plan.collisionRemappedInserts.map((item: PlannedAdditiveProductInsert) => {
      const rec = preparedRecords.find((r) => r.sqlRow.id === item.targetId)!;
      const decision = archiveDecisionsMap.get(item.targetId);
      return {
        originalHistoricalId: item.originalHistoricalId,
        originalHistoricalSku: item.originalHistoricalSku,
        targetId: item.targetId,
        targetSku: item.targetSku,
        category: item.product.category,
        name: item.product.name,
        isActive: rec.sqlRow.is_active === 1,
        overlapType: rec.sqlRow.is_active === 0 ? decision?.overlapType ?? null : null,
        overlapsExistingLiveId: rec.sqlRow.is_active === 0 ? decision?.overlapsExistingLiveId ?? null : null,
        archiveReason: rec.sqlRow.is_active === 0 ? rec.archiveReason : null
      };
    }),
    frequentlyBoughtTogetherAudit: {
      totalReferencesChecked: refAudit.totalReferencesChecked,
      rewrittenCount: refAudit.rewrittenCount,
      danglingMissingTargetCount: refAudit.danglingMissingTargetCount,
      resolvesToDifferentProductCount: refAudit.resolvesToDifferentProductCount,
      items: refAudit.items.map((item) => ({
        sourceTargetId: item.sourceProductTargetId,
        sourceOriginalId: item.sourceProductOriginalId,
        referencedId: item.referencedId,
        resolvedTargetId: item.resolvedTargetId,
        targetIsActive: activeTargetIds.includes(item.resolvedTargetId || '') || preservedExistingIds.includes(item.resolvedTargetId || ''),
        resolutionStatus: item.resolutionStatus
      }))
    },
    preparedRecordsSummary: {
      directIds: plan.directInserts.map((i) => i.targetId),
      remappedIds: plan.collisionRemappedInserts.map((i) => i.targetId),
      archivedIds: archivedTargetIds,
      activeNewIds: activeTargetIds
    }
  };

  const precheckSql = generatePrecheckReadonlySql(
    preservedExistingIds,
    preparedRecords.map((r) => r.sqlRow.sku)
  );
  const recoverySql = generateRecoverySql({
    archiveProfile,
    batchTimestamp,
    preservedExistingIds,
    preparedRecords,
    categoryInserts: plan.categoryInserts,
    excludedExpansionIds,
    activeTargetIds,
    archivedTargetIds,
    manifestSha256
  });
  const rollbackSql = generateRollbackSql(insertedIds, preservedExistingIds);

  mkdirSync(dirname(resolve(outDir, 'placeholder')), { recursive: true });
  writeFileSync(resolve(outDir, 'phase40-precheck-readonly.sql'), precheckSql, 'utf8');
  writeFileSync(resolve(outDir, 'phase40-production-recovery.sql'), recoverySql, 'utf8');
  writeFileSync(resolve(outDir, 'phase40-rollback.sql'), rollbackSql, 'utf8');
  writeFileSync(resolve(outDir, 'phase40-recovery-manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  return { manifest, precheckSql, recoverySql, rollbackSql, preparedRecords, existingRows };
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  (import.meta.url === `file://${process.argv[1]}` ||
    process.argv[1].endsWith('generate-phase40-recovery-sql.ts'));

if (isDirectExecution) {
  const args = process.argv.slice(2);
  const profileArg = args.find((a) => a.startsWith('--archive-profile='))?.slice('--archive-profile='.length);
  const baselineArg = args.find((a) => a.startsWith('--baseline-json='))?.slice('--baseline-json='.length);
  const outDirArg = args.find((a) => a.startsWith('--out-dir='))?.slice('--out-dir='.length);

  if (profileArg && profileArg !== 'zero-duplicate' && profileArg !== 'stage3') {
    throw new Error(`Invalid --archive-profile="${profileArg}". Use "zero-duplicate" or "stage3".`);
  }

  const result = buildPhase40RecoveryArtifacts({
    archiveProfile: (profileArg as ArchiveProfile) || 'zero-duplicate',
    baselinePath: baselineArg || undefined,
    outDir: outDirArg || undefined
  });

  console.info(JSON.stringify({
    status: 'generated',
    archiveProfile: result.manifest.archiveProfile,
    manifestSha256: result.manifest.manifestSha256,
    counts: result.manifest.counts,
    fbt: {
      totalReferencesChecked: result.manifest.frequentlyBoughtTogetherAudit.totalReferencesChecked,
      rewrittenCount: result.manifest.frequentlyBoughtTogetherAudit.rewrittenCount,
      danglingMissingTargetCount: result.manifest.frequentlyBoughtTogetherAudit.danglingMissingTargetCount,
      resolvesToDifferentProductCount: result.manifest.frequentlyBoughtTogetherAudit.resolvesToDifferentProductCount
    }
  }, null, 2));
}
