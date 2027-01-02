# PHASE 37 — Owner Evidence Collection & Zero-Loss Product Recovery Design

**Generated:** `2027-01-02T04:53Z`
**Reviewed Baselines:**
- `docs/phase35-qa/PHASE35_PRODUCTION_RECOVERY_PLAN.md` (`docs/phase35-qa/reconciliation-data.json`)
- `docs/phase36-qa/PHASE36_PRODUCTION_SAFETY_VERIFICATION.md`
- `src/db/schema-postgres.ts`, `src/data/products.ts`, `src/data/verifiedExpansionProducts.ts`, `src/data/historicalCatalogSync.ts`, `scripts/sync-historical-catalog-stage3.ts`

**Execution Mode:** **STRICTLY READ-ONLY DESIGN & EVIDENCE SPECIFICATION.**

> **Non-Mutation Attestation:** No SQL was executed, no migrations were run, no database writes/deletions/archiving occurred, no emails or payments were sent, no environment variables were changed, and no Git commits, pushes, or deployments were performed. Zero secret values appear in this document.

---

## 1. Evidence Classification Framework

| Evidence Tier | Definition | Current Contents |
| --- | --- | --- |
| **Verified Evidence** | Directly observed via read-only HTTP GET probes or workspace source/schema inspection in Phases 34–37 | Live `/api/health` (`HTTP 200`, `external_postgres`, `34` tables, `demoMode: true`, `testMode: false`), live `/api/products` (`35` unique active IDs, `35` unique `VY-*` SKUs), live `/api/categories` (`12`), `401` RBAC guards, live bundle `/assets/index-CD52bErC.js` + `/assets/index-CQmcD0YR.css`, WhatsApp `917507559161`, PostgreSQL schema DDL & constraints (`products_sku_unique`, `cart_items` `NO ACTION`, `wishlists` `ON DELETE CASCADE`, unreferenced `inventory_logs`/`product_reviews`/`return_items`), `INITIAL_PRODUCTS` (`112`), `VERIFIED_EXPANSION_PRODUCTS` (`6`, unseeded), `frequentlyBoughtTogetherIds` map (`8` products / `15` refs / `11` unique targets), `scripts/sync-historical-catalog-stage3.ts` (`8` archived overlaps), Brevo HTTPS API v3 transport code. |
| **Owner-Provided Evidence** | Output supplied directly by the owner from Render, Neon/PostgreSQL, Brevo, or Razorpay dashboards | **NONE SUBMITTED YET.** No backup metadata, FK dependency query outputs, Render env status, deployed commit SHA, or Brevo verification output has been attached yet. |
| **Unverified Information** | Cannot be observed without authorized dashboard or read-only DB/admin access | Latest PostgreSQL backup/snapshot ID, timestamp, completion status, retention; whether Neon branch `pre-stage3-backup-2026-12-16` still exists; live DB row counts (`users`, `orders`, `return_items`, `wishlists`, `cart_items`, `product_reviews`, `inventory_logs`, `notification_deliveries`, `schema_migrations`); deployed Render commit SHA; dashboard env presence/validity for `DATABASE_URL`, `RAZORPAY_*`, `BREVO_API_KEY`, `BREVO_FROM`, `EMAIL_PROVIDER`, `NOTIFICATION_WORKER_ENABLED`, `ADMIN_*`, `WHATSAPP_*` Cloud API; Brevo sender/domain verification status. |

---

## 2. Review of the Phase 36 Read-Only SQL Query Pack

Reviewing the SQL query in `docs/phase36-qa/PHASE36_PRODUCTION_SAFETY_VERIFICATION.md` Section 2 identified **4 gaps / edge-case risks** that must be corrected before the owner executes it:

1. **Unsafe JSON cast (`o.data_json::jsonb`):** If even one row in `orders` contains an empty string or malformed JSON, PostgreSQL aborts the entire query with `22P02 invalid_text_representation`.
2. **Missing `product_id` snake_case key:** `COALESCE(item->>'productId', item->>'id')` would miss `item->>'product_id'` if any legacy order item used snake_case.
3. **Missing SKU & secondary-reference checks:** Does not check `return_items.sku`, `inventory_logs.sku`, live `products.data_json -> 'frequentlyBoughtTogetherIds'`, or **reverse orphans** (dependency rows whose `product_id` is absent from `products.id`).
4. **Missing baseline & health tables:** Does not capture PostgreSQL version, table row counts (`users`, `orders`, `categories`, `schema_migrations`), `products` active/inactive/SKU-collision counts, existing `vyo-hist-*` rows, or redacted `notification_deliveries` aggregates (`channel`, `status`, `COUNT(*)` — **no recipient emails or secrets**).

### Hardened Read-Only Owner Evidence SQL Pack *(NOT EXECUTED — Run on Read-Only Role or Isolated Snapshot)*

```sql
-- Q1: PostgreSQL identity, schema_migrations (001-005), and core row counts
SELECT version() AS pg_version, current_database() AS db_name, now() AT TIME ZONE 'UTC' AS checked_at_utc;

SELECT version, applied_at FROM public.schema_migrations ORDER BY version ASC;

SELECT 'products_total' AS metric, COUNT(*)::bigint AS value FROM products
UNION ALL SELECT 'products_active', COUNT(*) FROM products WHERE COALESCE(is_active, 1) <> 0
UNION ALL SELECT 'products_inactive', COUNT(*) FROM products WHERE COALESCE(is_active, 1) = 0
UNION ALL SELECT 'products_hist_prefix', COUNT(*) FROM products WHERE id LIKE 'vyo-hist-%'
UNION ALL SELECT 'products_exp_prefix', COUNT(*) FROM products WHERE id LIKE 'vyo-exp-%'
UNION ALL SELECT 'products_empty_sku', COUNT(*) FROM products WHERE sku IS NULL OR sku = ''
UNION ALL SELECT 'categories_total', COUNT(*) FROM categories
UNION ALL SELECT 'users_total', COUNT(*) FROM users
UNION ALL SELECT 'orders_total', COUNT(*) FROM orders
UNION ALL SELECT 'cart_items_total', COUNT(*) FROM cart_items
UNION ALL SELECT 'wishlists_total', COUNT(*) FROM wishlists
UNION ALL SELECT 'product_reviews_total', COUNT(*) FROM product_reviews
UNION ALL SELECT 'inventory_logs_total', COUNT(*) FROM inventory_logs
UNION ALL SELECT 'return_items_total', COUNT(*) FROM return_items;

-- Q2: Check for malformed orders.data_json BEFORE casting to jsonb
SELECT id, status, created_at
FROM orders
WHERE data_json IS NULL OR btrim(data_json) = '' OR left(btrim(data_json), 1) <> '{';

-- Q3: Exact per-product dependency counts (run after Q2 returns 0 rows)
WITH order_item_refs AS (
  SELECT
    COALESCE(item->>'productId', item->>'product_id', item->>'id') AS product_id,
    COUNT(*)::bigint AS order_line_refs,
    COUNT(DISTINCT o.id)::bigint AS order_count
  FROM orders o
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE
      WHEN jsonb_typeof(o.data_json::jsonb -> 'items') = 'array' THEN o.data_json::jsonb -> 'items'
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

-- Q4: Reverse orphan checks & live frequentlyBoughtTogetherIds cross-sells
SELECT 'orphan_inventory_logs' AS check_name, COUNT(*)::bigint AS count
  FROM inventory_logs il WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.id = il.product_id)
UNION ALL SELECT 'orphan_product_reviews', COUNT(*)
  FROM product_reviews pr WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.id = pr.product_id)
UNION ALL SELECT 'orphan_return_items', COUNT(*)
  FROM return_items ri WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.id = ri.product_id);

SELECT p.id, p.data_json::jsonb -> 'frequentlyBoughtTogetherIds' AS fbt_ids
FROM products p
WHERE p.data_json IS NOT NULL
  AND jsonb_typeof(p.data_json::jsonb -> 'frequentlyBoughtTogetherIds') = 'array';

-- Q5: Non-secret notification/email delivery health summary (no emails/keys/tokens)
SELECT channel, status, COUNT(*)::bigint AS delivery_count, MAX(updated_at) AS last_updated_at
FROM notification_deliveries
GROUP BY channel, status
ORDER BY channel, status;

-- Q6: Full export of duplicate SKU guard check
SELECT LOWER(sku) AS lower_sku, COUNT(*)::bigint AS cnt
FROM products
WHERE sku IS NOT NULL AND sku <> ''
GROUP BY LOWER(sku)
HAVING COUNT(*) > 1;
```

---

## 3. Zero-Loss Recovery Architecture Principles

1. **Preserve all 35 live production rows untouched (`UPDATE = 0`, `DELETE = 0`).**
   - **`wishlists.product_id` uses `ON DELETE CASCADE` (`src/db/schema-postgres.ts:371`)** — deleting ANY existing product silently wipes customer wishlists.
   - `cart_items.product_id` blocks deletion (`NO ACTION`, `:361`).
   - `inventory_logs`, `product_reviews`, `return_items`, and `orders.data_json` preserve/join by `product_id` with no FK protection — replacing or repurposing IDs silently misattributes historical records.
2. **Never use naive `INSERT ... ON CONFLICT (id) DO NOTHING` as a complete recovery.**
   - It skips all 33 colliding IDs, does not catch `products_sku_unique` (`23505 unique_violation`), introduces 9 remapped-image duplicate products + 2 essentials overlaps onto the live storefront if inserted active, and leaves all **11** unique `frequentlyBoughtTogetherIds` targets mismatched (**7** remapped).
3. **Preserve all 112 `INITIAL_PRODUCTS` with zero loss via `buildAdditiveSyncPlan()` (`src/data/historicalCatalogSync.ts`):**
   - **79 non-colliding IDs** → direct insert with original `id` and `toDerivedSku(id)` (`0` SKU collisions verified against live 35 SKUs).
   - **33 colliding IDs** → non-destructive remap to `vyo-hist-*` with unique derived SKU `VY-HIST-*` (`0` PK collisions, `0` SKU collisions, `0` modifications to live 35 rows).
   - **Total rows after Stage 3-style additive sync (without expansion):** `35` (live preserved) + `79` (direct) + `33` (remapped) = **`147` rows**.
4. **Keep the 6 `VERIFIED_EXPANSION_PRODUCTS` strictly unseeded** unless explicitly approved by the owner (`+6` → **`153` rows** if later approved; SKUs `VY-EXP-*` verified `0` collisions against live 35 SKUs).
5. **Rewrite `frequentlyBoughtTogetherIds` ONLY on newly inserted records** (as `scripts/sync-historical-catalog-stage3.ts:740–743` already does), leaving all 35 live rows untouched.
6. **Prevent storefront clutter cleanly via owner-approved `is_active = 0` archiving on *newly inserted* duplicate rows only** — never archiving or hiding any existing live production row without separate owner approval.

---

## 4. Product-by-Product Reconciliation Matrix (All 35 Live Production Products vs. 112 `INITIAL_PRODUCTS`)

Legend:
- **Collision Type:**
  - `SELF_IMAGE` (14): same `id` AND same primary image, differing SKU/name/price/MRP/stock/variants/description.
  - `REMAPPED_IMAGE` (16): live product's primary image belongs to a *different* `INITIAL_PRODUCTS` ID (`9` owners are in `missing79`, `7` owners are in the colliding `33`).
  - `NO_MATCH` (3): colliding `id` with completely unrelated product & image.
  - `LEGACY_ONLY` (2): exists only in live production (`vyo-ess-01`, `vyo-ess-02`), absent from `INITIAL_PRODUCTS`.
- **Stage 3 Archive?** — indicates whether `APPROVED_ARCHIVED_OVERLAPPING_PRODUCTS` (`scripts/sync-historical-catalog-stage3.ts:43–78`) already sets `is_active = 0` on the overlapping *new* row (`8` total).
- **Incoming `FBT` Refs** — which `INITIAL_PRODUCTS` items reference this ID in `frequentlyBoughtTogetherIds` (`8` sources / `15` refs / `11` unique targets).
- **Zero-Loss Resolution:** Never alters/deletes the live row; preserves `INITIAL_PRODUCTS` via `vyo-hist-*` insert + SKU derivation + proposed storefront visibility flag (pending owner approval).

| # | Live ID / SKU | Live Product (₹ Sale / MRP, Stock) | `INITIAL_PRODUCTS` Same-ID Entry (₹ Sale / MRP, Stock) | Collision Type & Image Owner | Diffs Summary | Remapped Target ID / SKU | Incoming `FBT` Refs (`INITIAL_PRODUCTS`) | Stage 3 Archive? | Proposed Zero-Loss Resolution *(NOT Executed)* |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `vyo-fash-01`<br>`VY-FASH-01` | Kanjivaram Zari Crimson Bridal Saree (₹18,499 / ₹28,900, stk `18`) | Varanasi Raw Silk Zari Embroidered Sherwani Set (₹19,999 / ₹28,999, stk `14`) | `NO_MATCH` | Price, MRP, SKU, name, C/S/Img, desc, image | `vyo-hist-fash-01`<br>`VY-HIST-FASH-01` | `vyo-foot-01` | No | Keep live saree untouched; insert sherwani as `vyo-hist-fash-01` (`is_active=1`, pending **Phase 32** Wine Burgundy adult photo decision); rewrite `vyo-hist-foot-01` FBT ref → `vyo-hist-fash-01`. |
| 2 | `vyo-fash-02`<br>`VY-FASH-02` | Chanderi Tissue Gold-Border Kurta Set (₹5,499 / ₹8,990, stk `26`) | Gulabi Rose Petal Banarasi Organza Lehenga (₹29,500 / ₹42,000, stk `8`) | `REMAPPED_IMAGE` → **`vyo-fash-09`** *(in `missing79`)* | Price, MRP, SKU, name, desc, image | `vyo-hist-fash-02`<br>`VY-HIST-FASH-02` | `vyo-jewel-01` | **GAP** | Keep live untouched; insert lehenga as `vyo-hist-fash-02` (`is_active=1`, rewrite `vyo-hist-jewel-01` FBT → `vyo-hist-fash-02`). **Owner decision:** insert `vyo-fash-09` with `is_active=0` to avoid duplicate image with live `vyo-fash-02`. |
| 3 | `vyo-fash-03`<br>`VY-FASH-03` | Jaipur Zardozi Organza Bridal Lehenga (₹31,999 / ₹44,000, stk `8`) | Chanderi Silk Flared Anarkali with Zari Yoke (₹4,999 / ₹8,999, stk `28`) | `REMAPPED_IMAGE` → `vyo-fash-02` *(in colliding 33)* | Price, MRP, SKU, name, C/S, desc, image | `vyo-hist-fash-03`<br>`VY-HIST-FASH-03` | — | **GAP** | Keep live untouched; insert Anarkali as `vyo-hist-fash-03`. **Owner decision:** review duplicate image with `vyo-hist-fash-02` (`is_active=0` vs `1`). |
| 4 | `vyo-fash-07`<br>`VY-FASH-07` | Kashi Pure Katan Silk Banarasi Saree (₹15,999 / ₹24,500, stk `13`) | Kashi Pure Katan Silk Zari Shikaargah Banarasi Saree (₹23,999 / ₹34,500, stk `9`) | `SELF_IMAGE` | Price, MRP, SKU, name, C, desc | `vyo-hist-fash-07`<br>`VY-HIST-FASH-07` | — | **Yes (`vyo-hist-fash-07` → `0`)** | Keep live untouched; insert `vyo-hist-fash-07` archived (`is_active=0`) for zero-loss parity. |
| 5 | `vyo-men-01`<br>`VY-MEN-01` | Rajputana Raw Silk Hand-Embroidered Sherwani (₹17,999 / ₹26,500, stk `15`) | Everyday Heavyweight Crew-Neck Cotton T-Shirt (₹1,299 / ₹1,999, stk `30`) | `NO_MATCH` | Price, MRP, SKU, name, C/S/Img, desc, image | `vyo-hist-men-01`<br>`VY-HIST-MEN-01` | — | No | Keep live sherwani untouched; insert t-shirt as `vyo-hist-men-01` (`is_active=1`, distinct product). |
| 6 | `vyo-men-02`<br>`VY-MEN-02` | Jodhpur Bandhgala Jacquard Nehru Jacket (₹7,499 / ₹11,500, stk `22`) | Heritage Fit Cotton Formal Button-Down Shirt (₹1,899 / ₹2,799, stk `24`) | `REMAPPED_IMAGE` → **`vyo-fash-12`** *(in `missing79`)* | Price, MRP, SKU, name, C/S/Img, desc, image | `vyo-hist-men-02`<br>`VY-HIST-MEN-02` | — | **GAP** | Keep live untouched; insert shirt as `vyo-hist-men-02` (`is_active=1`). **Owner decision:** insert `vyo-fash-12` with `is_active=0` to avoid duplicate image with live `vyo-men-02`. |
| 7 | `vyo-men-03`<br>`VY-MEN-03` | Lucknowi Chikankari Mulberry Silk Kurta Set (₹5,299 / ₹8,200, stk `24`) | Three-Wash Straight-Fit Denim Jeans (₹2,999 / ₹4,299, stk `20`) | `REMAPPED_IMAGE` → **`vyo-fash-05`** *(in `missing79`)* | Price, MRP, SKU, name, S/Img, desc, image | `vyo-hist-men-03`<br>`VY-HIST-MEN-03` | — | **GAP** | Keep live untouched; insert jeans as `vyo-hist-men-03` (`is_active=1`). **Owner decision:** insert `vyo-fash-05` with `is_active=0` to avoid duplicate image with live `vyo-men-03`. |
| 8 | `vyo-jewel-01`<br>`VY-JEWEL-01` | Maharani Uncut Polki Emerald Choker (₹15,999 / ₹24,999, stk `16`) | Padmavati Royal Polki & Zambian Emerald Choker Set (₹11,999 / ₹18,500, stk `12`) | `SELF_IMAGE` | Price, MRP, SKU, name, desc | `vyo-hist-jewel-01`<br>`VY-HIST-JEWEL-01` | `vyo-fash-01`, `vyo-fash-07`, `vyo-fash-02` | **GAP** | Keep live untouched; insert `vyo-hist-jewel-01`. **Owner decision:** archive `vyo-hist-jewel-01` (`is_active=0`) to avoid self-image duplicate (rewrite FBT refs cleanly to live `vyo-jewel-01` or `vyo-hist-jewel-01` per owner choice). |
| 9 | `vyo-jewel-02`<br>`VY-JEWEL-02` | Hyderabadi Nizami Baroque Pearl Jhumkas (₹3,999 / ₹6,800, stk `31`) | Temple Arch Lakshmi Navratna Kadas (Pair) (₹4,299 / ₹7,200, stk `18`) | `REMAPPED_IMAGE` → `vyo-jewel-03` *(swapped!)* | Price, MRP, SKU, name, S/Img, desc, image | `vyo-hist-jewel-02`<br>`VY-HIST-JEWEL-02` | `vyo-jewel-01` | **GAP** | Keep live untouched; insert Kadas as `vyo-hist-jewel-02`. Rewrite `vyo-hist-jewel-01` FBT ref → `vyo-hist-jewel-02`. **Owner decision:** archive duplicate swapped image (`vyo-hist-jewel-02` vs live `vyo-jewel-03`). |
| 10 | `vyo-jewel-03`<br>`VY-JEWEL-03` | Navratna 925 Silver Royal Kada (₹8,999 / ₹12,900, stk `19`) | Nizam Jhumka Earrings with Baroque Pearl Drops (₹3,199 / ₹5,500, stk `34`) | `REMAPPED_IMAGE` → `vyo-jewel-02` *(swapped!)* | Price, MRP, SKU, name, S/Img, desc, image | `vyo-hist-jewel-03`<br>`VY-HIST-JEWEL-03` | — | **GAP** | Keep live untouched; insert Jhumkas as `vyo-hist-jewel-03`. **Owner decision:** archive duplicate swapped image (`vyo-hist-jewel-03` vs live `vyo-jewel-02`). |
| 11 | `vyo-beauty-01`<br>`VY-BEAUTY-01` | 24K Swarna Kumkumadi Night Elixir (₹2,499 / ₹3,600, stk `4`) | Kumkumadi Tailam Miraculous Saffron Glow Elixir (30ml) (₹2,299 / ₹3,200, stk `45`) | `SELF_IMAGE` | Price, MRP, SKU, name, C, desc | `vyo-hist-beauty-01`<br>`VY-HIST-BEAUTY-01` | — | **GAP** | Keep live untouched (note low stock `4`). **Owner decision:** insert `vyo-hist-beauty-01` with `is_active=0` to avoid self-image duplicate. |
| 12 | `vyo-beauty-02`<br>`VY-BEAUTY-02` | Kannauj Aged Assam Oudh Extrait de Parfum (₹3,899 / ₹5,400, stk `34`) | Kannauj Rose Water & Sandalwood Mist (200ml) (₹899 / ₹1,499, stk `60`) | `REMAPPED_IMAGE` → `vyo-beauty-03` *(swapped!)* | Price, MRP, SKU, name, C/S, desc, image | `vyo-hist-beauty-02`<br>`VY-HIST-BEAUTY-02` | `vyo-beauty-01`, `vyo-home-01` | **GAP** | Keep live untouched; insert Mist as `vyo-hist-beauty-02`. Rewrite `vyo-hist-beauty-01`/`vyo-hist-home-01` FBT refs → `vyo-hist-beauty-02`. **Owner decision:** archive swapped duplicate vs live `vyo-beauty-03`. |
| 13 | `vyo-beauty-03`<br>`VY-BEAUTY-03` | Pushkar Damask Rose & Vetiver Facial Mist (₹999 / ₹1,450, stk `63`) | Royal Oudh & Amber Extrait de Parfum (50ml) (₹3,890 / ₹5,800, stk `15`) | `REMAPPED_IMAGE` → `vyo-beauty-02` *(swapped!)* | Price, MRP, SKU, name, C/S, desc, image | `vyo-hist-beauty-03`<br>`VY-HIST-BEAUTY-03` | `vyo-beauty-01` | **GAP** | Keep live untouched; insert Oudh as `vyo-hist-beauty-03`. Rewrite `vyo-hist-beauty-01` FBT ref → `vyo-hist-beauty-03`. **Owner decision:** archive swapped duplicate vs live `vyo-beauty-02`. |
| 14 | `vyo-elec-01`<br>`VY-ELEC-01` | Malhar Teak & Brass Bluetooth Speaker (₹11,499 / ₹16,999, stk `3`) | Acoustic Soul Teak Wood Retro Bluetooth Speaker (₹9,999 / ₹14,999, stk `11`) | `SELF_IMAGE` | Price, MRP, SKU, name, S, desc | `vyo-hist-elec-01`<br>`VY-HIST-ELEC-01` | — | **GAP** | Keep live untouched (note low stock `3`). **Owner decision:** insert `vyo-hist-elec-01` with `is_active=0` to avoid self-image duplicate. |
| 15 | `vyo-elec-02`<br>`VY-ELEC-02` | ChronoHeritage AMOLED Leather Smartwatch (₹7,799 / ₹12,999, stk `29`) | Kashmiri Walnut Wood Wireless MagSafe Charging Pad (₹2,490 / ₹3,800, stk `27`) | `REMAPPED_IMAGE` → **`vyo-elec-04`** *(in `missing79`)* | Price, MRP, SKU, name, C/S/Img, desc, image | `vyo-hist-elec-02`<br>`VY-HIST-ELEC-02` | `vyo-elec-01` | **GAP** | Keep live untouched; insert charging pad as `vyo-hist-elec-02` (`is_active=1`, rewrite `vyo-hist-elec-01` FBT → `vyo-hist-elec-02`). **Owner decision:** insert `vyo-elec-04` with `is_active=0` to avoid duplicate smartwatch image. |
| 16 | `vyo-elec-03`<br>`VY-ELEC-03` | Raaga Hybrid ANC Over-Ear Headphones (₹6,999 / ₹10,999, stk `25`) | ZenVibe Active Noise Cancelling Wireless Earbuds (₹2,999 / ₹4,999, stk `44`) | `REMAPPED_IMAGE` → **`vyo-elec-06`** *(in `missing79`)* | Price, MRP, SKU, name, C/Img, desc, image | `vyo-hist-elec-03`<br>`VY-HIST-ELEC-03` | — | **Yes (`vyo-elec-06` → `0`)** | Keep live untouched; insert earbuds as `vyo-hist-elec-03` (`is_active=1`); Stage 3 already archives `vyo-elec-06` (`is_active=0`). |
| 17 | `vyo-home-01`<br>`VY-HOME-01` | Moradabad Hand-Hammered Brass Urli (₹4,199 / ₹6,499, stk `28`) | Moradabad Hand-Hammered Brass Urli with Floral Engravings (₹3,499 / ₹5,500, stk `21`) | `SELF_IMAGE` | Price, MRP, SKU, name, S, desc | `vyo-hist-home-01`<br>`VY-HIST-HOME-01` | — | **Yes (`vyo-hist-home-01` → `0`)** | Keep live untouched; insert `vyo-hist-home-01` archived (`is_active=0`). |
| 18 | `vyo-home-02`<br>`VY-HOME-02` | Sanganer Block-Printed Mulmul Cotton Dohar (₹2,999 / ₹4,800, stk `35`) | Jaipuri Hand-Block Printed Cotton Mulmul Dohar Set (₹2,199 / ₹3,600, stk `33`) | `SELF_IMAGE` | Price, MRP, SKU, name, desc | `vyo-hist-home-02`<br>`VY-HIST-HOME-02` | — | **Yes (`vyo-hist-home-02` → `0`)** | Keep live untouched; insert `vyo-hist-home-02` archived (`is_active=0`). |
| 19 | `vyo-home-03`<br>`VY-HOME-03` | Saharanpur Carved Sheesham Ambient Lamp (₹3,799 / ₹5,900, stk `19`) | Sheesham Wood Jali-Carved Aromatherapy Diffuser Lamp (₹1,750 / ₹2,800, stk `40`) | `SELF_IMAGE` | Price, MRP, SKU, name, Img, desc | `vyo-hist-home-03`<br>`VY-HIST-HOME-03` | `vyo-elec-01`, `vyo-home-01` | **GAP** | Keep live untouched. **Owner decision:** insert `vyo-hist-home-03` with `is_active=0` to avoid self-image duplicate (and pick FBT target). |
| 20 | `vyo-foot-01`<br>`VY-FOOT-01` | Zardozi Crimson Bridal Velvet Juttis (₹2,899 / ₹4,499, stk `5`) | Jharokha Zardozi Handcrafted Leather Mojaris (₹2,499 / ₹3,999, stk `24`) | `REMAPPED_IMAGE` → `vyo-foot-03` *(in colliding 33)* | Price, MRP, SKU, name, S, desc, image | `vyo-hist-foot-01`<br>`VY-HIST-FOOT-01` | `vyo-fash-01` | **GAP** | Keep live untouched (note low stock `5`); insert Mojaris as `vyo-hist-foot-01`; rewrite `vyo-hist-fash-01` FBT ref → `vyo-hist-foot-01`. **Owner decision:** review duplicate image with `vyo-hist-foot-03`. |
| 21 | `vyo-foot-02`<br>`VY-FOOT-02` | Jodhpur Hand-Sewn Tan Leather Mojaris (₹3,299 / ₹4,999, stk `28`) | Kolhapuri Braided Strappy Block Heel Sandals (₹2,899 / ₹4,500, stk `19`) | `REMAPPED_IMAGE` → `vyo-foot-01` *(in colliding 33)* | Price, MRP, SKU, name, C, desc, image | `vyo-hist-foot-02`<br>`VY-HIST-FOOT-02` | `vyo-fash-02` | **GAP** | Keep live untouched; insert Kolhapuri heels as `vyo-hist-foot-02`; rewrite `vyo-hist-fash-02` FBT ref → `vyo-hist-foot-02`. **Owner decision:** review duplicate image with `vyo-hist-foot-01`. |
| 22 | `vyo-foot-03`<br>`VY-FOOT-03` | Zari Champagne Metallic Block Heels (₹3,499 / ₹5,200, stk `22`) | Mirza Royal Embroidered Velvet Juttis for Women (₹1,999 / ₹3,200, stk `28`) | `REMAPPED_IMAGE` → **`vyo-foot-06`** *(in `missing79`)* | Price, MRP, SKU, name, C/S/Img, desc, image | `vyo-hist-foot-03`<br>`VY-HIST-FOOT-03` | — | **GAP** | Keep live untouched; insert velvet juttis as `vyo-hist-foot-03`. **Owner decision:** insert `vyo-foot-06` with `is_active=0` to avoid duplicate block-heel image. |
| 23 | `vyo-bags-01`<br>`VY-BAGS-01` | Royal Bengal Leather Duffle Bag (₹9,499 / ₹14,500, stk `18`) | Royal Bengal Hand-Burnished Leather Duffle Bag (₹7,999 / ₹12,500, stk `16`) | `SELF_IMAGE` | Price, MRP, SKU, name, desc | `vyo-hist-bags-01`<br>`VY-HIST-BAGS-01` | — | **Yes (`vyo-hist-bags-01` → `0`)** | Keep live untouched; insert `vyo-hist-bags-01` archived (`is_active=0`). |
| 24 | `vyo-bags-02`<br>`VY-BAGS-02` | Begum Zardozi Velvet Bridal Potli (₹2,499 / ₹3,800, stk `36`) | Handcrafted Zari & Pearl Bridal Potli Bag (₹1,599 / ₹2,800, stk `38`) | `SELF_IMAGE` | Price, MRP, SKU, name, desc | `vyo-hist-bags-02`<br>`VY-HIST-BAGS-02` | `vyo-fash-07` | **GAP** | Keep live untouched. **Owner decision:** insert `vyo-hist-bags-02` with `is_active=0` to avoid self-image duplicate (and confirm FBT target). |
| 25 | `vyo-bags-03`<br>`VY-BAGS-03` | Jaipur Canvas & Saddle Leather Work Tote (₹4,499 / ₹6,900, stk `24`) | Twilight Hand-Weave Full-Grain Leather Crossbody Bag (₹4,999 / ₹7,800, stk `18`) | `REMAPPED_IMAGE` → **`vyo-bags-08`** *(in `missing79`)* | Price, MRP, SKU, name, Img, desc, image | `vyo-hist-bags-03`<br>`VY-HIST-BAGS-03` | — | **GAP** | Keep live untouched; insert crossbody as `vyo-hist-bags-03` (`is_active=1`). **Owner decision:** insert `vyo-bags-08` with `is_active=0` to avoid duplicate image. |
| 26 | `vyo-toys-01`<br>`VY-TOYS-01` | Channapatna Vegetable-Dyed Rainbow Stacker (₹1,299 / ₹1,899, stk `42`) | Channapatna Non-Toxic Lacquered Wooden Stacking Toy Set (₹1,199 / ₹1,800, stk `40`) | `SELF_IMAGE` | Price, MRP, SKU, name, C/Img, desc | `vyo-hist-toys-01`<br>`VY-HIST-TOYS-01` | — | **GAP** | Keep live untouched. **Owner decision:** insert `vyo-hist-toys-01` with `is_active=0` to avoid self-image duplicate. |
| 27 | `vyo-toys-02`<br>`VY-TOYS-02` | Amritsar Weighted Sheesham & Boxwood Chess Set (₹4,399 / ₹6,499, stk `17`) | Hand-Carved Solid Sheesham & Boxwood Heritage Chess Set (₹2,899 / ₹4,500, stk `18`) | `SELF_IMAGE` | Price, MRP, SKU, name, C/Img, desc | `vyo-hist-toys-02`<br>`VY-HIST-TOYS-02` | — | **GAP** | Keep live untouched. **Owner decision:** insert `vyo-hist-toys-02` with `is_active=0` to avoid self-image duplicate. |
| 28 | `vyo-stat-01`<br>`VY-STAT-01` | Sanganer Hand-Bound Khadi Cotton Journal (₹949 / ₹1,499, stk `55`) | Hand-Bound Leather Grimoire Journal with Deckle Edge Khadi Paper (₹1,299 / ₹1,999, stk `35`) | `SELF_IMAGE` | Price, MRP, SKU, name, C/Img, desc | `vyo-hist-stat-01`<br>`VY-HIST-STAT-01` | — | **GAP** | Keep live untouched. **Owner decision:** insert `vyo-hist-stat-01` with `is_active=0` to avoid self-image duplicate. |
| 29 | `vyo-stat-02`<br>`VY-STAT-02` | Solid Brass Atelier Fountain Pen & Ink Set (₹2,699 / ₹3,900, stk `30`) | Saddle-Stitched Tan Leather Pocket Field Journal (Set of 2) (₹1,499 / ₹2,200, stk `18`) | `REMAPPED_IMAGE` → **`vyo-stat-04`** *(in `missing79`)* | Price, MRP, SKU, name, C/Img, desc, image | `vyo-hist-stat-02`<br>`VY-HIST-STAT-02` | — | **GAP** | Keep live untouched; insert pocket journal as `vyo-hist-stat-02` (`is_active=1`). **Owner decision:** insert `vyo-stat-04` with `is_active=0` to avoid duplicate image. |
| 30 | `vyo-fit-01`<br>`VY-FIT-01` | Rishikesh Organic Cork & Natural Rubber Yoga Mat (₹2,999 / ₹4,500, stk **`0`**) | Sacred Alignment Organic Cork & Natural Rubber Yoga Mat (₹2,699 / ₹4,200, stk `24`) | `SELF_IMAGE` | Price, MRP, SKU, name, C/Img, desc, **OOS** | `vyo-hist-fit-01`<br>`VY-HIST-FIT-01` | — | **Yes (`vyo-hist-fit-01` → `0`)** | Keep live untouched (owner must confirm whether stock `0` is genuine sell-out or needs restock); insert `vyo-hist-fit-01` archived (`is_active=0`). |
| 31 | `vyo-fit-02`<br>`VY-FIT-02` | Hammered Pure Tamba Copper Hydration Flask (1L) (₹1,299 / ₹1,999, stk `52`) | Botanical Meadow 6mm Extra-Thick Organic Cork Yoga Mat (₹3,499 / ₹5,200, stk `18`) | `NO_MATCH` | Price, MRP, SKU, name, C/Img, desc, image | `vyo-hist-fit-02`<br>`VY-HIST-FIT-02` | — | No | Keep live copper flask untouched; insert yoga mat as `vyo-hist-fit-02` (`is_active=1`, distinct product). |
| 32 | `vyo-ess-01`<br>`VY-ESS-01` | A2 Gir Cow Bilona Ashwagandha Cultured Ghee (₹1,599 / ₹2,299, stk `44`) | *(Absent — `INITIAL_PRODUCTS` uses `vyo-essen-04`)* | `LEGACY_ONLY` | ID naming mismatch (`vyo-ess-01` vs `vyo-essen-04`) | None (preserved) | — | **Yes (`vyo-essen-04` → `0`)** | Keep live `vyo-ess-01` untouched; Stage 3 inserts `vyo-essen-04` archived (`is_active=0`) for parity without storefront duplicate. |
| 33 | `vyo-ess-02`<br>`VY-ESS-02` | Pampore GI-Tagged Grade-A1 Mongra Saffron (₹1,299 / ₹1,850, stk `60`) | *(Absent — `INITIAL_PRODUCTS` uses `vyo-essen-01`)* | `LEGACY_ONLY` | ID naming mismatch (`vyo-ess-02` vs `vyo-essen-01`) | None (preserved) | — | **Yes (`vyo-essen-01` → `0`)** | Keep live `vyo-ess-02` untouched; Stage 3 inserts `vyo-essen-01` archived (`is_active=0`) for parity without storefront duplicate. |
| 34 | `vyo-gift-01`<br>`VY-GIFT-01` | The Royal Heritage Festive Keepsake Trunk (**₹4,499** / ₹6,999, stk `27`) | The Royal Shahi Festive Gift Box with Brass Keepsake Trunk (**₹4,499** / ₹6,500, stk `25`) | `SELF_IMAGE` | **MRP**, SKU, name, C/S/Img, desc *(same `discountPrice`)* | `vyo-hist-gift-01`<br>`VY-HIST-GIFT-01` | — | **GAP** | Keep live untouched. **Owner decision:** insert `vyo-hist-gift-01` with `is_active=0` to avoid self-image duplicate. |
| 35 | `vyo-gift-02`<br>`VY-GIFT-02` | Serene Sanctuary Spa & Botanical Gift Box (₹2,599 / ₹3,999, stk `31`) | Sukoon Brass Filter-Coffee Dabara & Artisanal Dry Fruit Hamper (₹3,299 / ₹4,800, stk `18`) | `REMAPPED_IMAGE` → **`vyo-gift-03`** *(in `missing79`)* | Price, MRP, SKU, name, C, desc, image | `vyo-hist-gift-02`<br>`VY-HIST-GIFT-02` | — | **GAP** | Keep live untouched; insert Sukoon hamper as `vyo-hist-gift-02` (`is_active=1`). **Owner decision:** insert `vyo-gift-03` with `is_active=0` to avoid duplicate spa-box image. |

### Cross-Sell (`frequentlyBoughtTogetherIds`) Impact Summary (All 8 Source Products)
All **15** cross-sell references across **8** `INITIAL_PRODUCTS` point to the **33** colliding IDs (`11` unique targets, `7` remapped):
- `vyo-fash-01` → `["vyo-foot-01", "vyo-jewel-01"]`
- `vyo-fash-07` → `["vyo-jewel-01", "vyo-bags-02"]`
- `vyo-fash-02` → `["vyo-jewel-01", "vyo-foot-02"]`
- `vyo-jewel-01` → `["vyo-jewel-02", "vyo-fash-02"]`
- `vyo-beauty-01` → `["vyo-beauty-02", "vyo-beauty-03"]`
- `vyo-elec-01` → `["vyo-elec-02", "vyo-home-03"]`
- `vyo-home-01` → `["vyo-home-03", "vyo-beauty-02"]`
- `vyo-foot-01` → `["vyo-fash-01"]`

`scripts/sync-historical-catalog-stage3.ts:740–743` already rewrites `frequentlyBoughtTogetherIds` on newly inserted `vyo-hist-*` rows using `remappedIdByOriginal`. **Gap to review:** if any of those target `vyo-hist-*` rows are archived (`is_active = 0`) to prevent duplicates, cross-sell widgets must either hide inactive IDs or point at the active canonical equivalent — owner decision required.

### Gap Summary vs. Existing Stage 3 Script (`scripts/sync-historical-catalog-stage3.ts`)
- Stage 3 archives **8** overlapping rows (`vyo-essen-01`, `vyo-essen-04`, `vyo-elec-06`, `vyo-hist-fash-07`, `vyo-hist-bags-01`, `vyo-hist-fit-01`, `vyo-hist-home-01`, `vyo-hist-home-02`).
- **Additional overlaps NOT yet in Stage 3's archive list** (require explicit owner keep-active vs. archive decision):
  - **9 self-image duplicates:** `vyo-hist-home-03`, `vyo-hist-bags-02`, `vyo-hist-toys-01`, `vyo-hist-toys-02`, `vyo-hist-stat-01`, `vyo-hist-beauty-01`, `vyo-hist-elec-01`, `vyo-hist-jewel-01`, `vyo-hist-gift-01`.
  - **8 remapped-image duplicates whose image owner is in `missing79`:** `vyo-fash-09`, `vyo-fash-12`, `vyo-fash-05`, `vyo-elec-04`, `vyo-foot-06`, `vyo-bags-08`, `vyo-stat-04`, `vyo-gift-03`.
  - **7 swapped/remapped-image duplicates inside colliding 33:** `vyo-hist-jewel-02`, `vyo-hist-jewel-03`, `vyo-hist-beauty-02`, `vyo-hist-beauty-03`, `vyo-hist-foot-01`, `vyo-hist-foot-03`, `vyo-hist-fash-02`. *(Corrected in Phase 41: earlier draft mistakenly listed `vyo-hist-foot-02` and `vyo-hist-fash-03`, which have unique primary images per `reconciliation-data.json` `sameImageAsInitId` and are kept active in Phase 40.)*
- **6 `VERIFIED_EXPANSION_PRODUCTS` (`vyo-exp-*`):** deliberately excluded from Stage 3 and **must remain unseeded** unless explicitly approved.

---

## 5. Exact Owner Evidence Still Required (Checklist)

1. **PostgreSQL / Neon Backup Evidence (Blocker):**
   - Provider name (Neon / Render Postgres / other) & confirmation of whether `pre-stage3-backup-2026-12-16` exists.
   - Latest completed snapshot/branch ID, UTC timestamp, completion status, retention period, and isolated restore test confirmation.
2. **Database Dependency & Schema Evidence (Blocker):**
   - Full non-secret outputs of **Q1–Q6** from Section 2 (run on read-only role or isolated snapshot), proving exact row counts for all 35 live products, zero malformed `orders.data_json`, migration history `001`–`005`, zero duplicate SKUs, and `notification_deliveries` aggregate status.
3. **Render Service & Deployed Commit Evidence (Blocker):**
   - Exact Render service ID/name, plan, region, **current deployed commit SHA**, and boolean-only (`SET` / `UNSET`, **no values**) status for: `DATABASE_URL`, `DATABASE_SSL_MODE`, `VYORA_DEMO_MODE`, `VYORA_AUTO_SEED_DEMO`, `RAZORPAY_MODE`, `RAZORPAY_KEY_ID` (prefix check `rzp_test_` vs `rzp_live_` only), `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `EMAIL_PROVIDER`, `BREVO_API_KEY`, `BREVO_FROM`, `NOTIFICATION_WORKER_ENABLED`, `ALLOWED_ORIGINS`, `APP_URL`, `VITE_WHATSAPP_BUSINESS_NUMBER`, and `WHATSAPP_*` Cloud API keys.
4. **Brevo Verification Evidence (Blocker for Live Email):**
   - Non-delivering `GET /v3/account` check confirmation (via Brevo dashboard or admin email-status check) + confirmation that `BREVO_FROM` matches a verified sender/domain + daily quota tier + authorised IP status. **Do not send real test emails without approval.**
5. **Owner Product & Content Decisions:**
   - Approve archive list (`is_active = 0` on newly inserted overlaps only): Stage 3's `8` vs. expanded list covering the `9` self-image + `8` `missing79` remapped + `7` swapped duplicates.
   - Approve cross-sell (`frequentlyBoughtTogetherIds`) target policy when a referenced `vyo-hist-*` item is archived.
   - Confirm `vyo-fit-01` stock (`0` in live prod vs `24` in source) — keep `0` or restock.
   - Confirm keep-unseeded vs. seed for the **6 `VERIFIED_EXPANSION_PRODUCTS`**.
   - Phase 32 deferred items: authentic adult Wine Burgundy sherwani photo for `vyo-fash-01`; `180+`/`140+`/`48,000+` marketing stat reconciliation.
   - Approve pushing/deploying the 7 local Phase 31/32 UI/mobile fixes (separately from DB recovery) and any future `VYORA_DEMO_MODE=0` / `RAZORPAY_MODE=live` transition.

---

## 6. Rollback & Post-Recovery Validation Requirements

### Rollback Requirements (Before Execution Begins)
1. **Primary Rollback (Guaranteed Zero-Loss):** Restore from the verified pre-recovery PostgreSQL snapshot/branch (recorded snapshot ID + UTC timestamp).
2. **Secondary Surgical Rollback (Only if Zero Customer Refs Exist):** Delete *only* exact IDs recorded in the recovery insert manifest (`insertedIds` — never touching any of the 35 pre-existing IDs!), gated inside a single transaction by verifying `COUNT(*) = 0` references in `cart_items`, `wishlists`, `orders.data_json`, `return_items`, `product_reviews`, `inventory_logs`, and other products' `frequentlyBoughtTogetherIds`.
3. **Hard Stop Guard:** Never execute `DELETE FROM products` on any ID without verifying `wishlists` reference count = `0` (`ON DELETE CASCADE`) and `cart_items` = `0`.

### Post-Recovery Validation Checklist (Run on Staging Dry-Run First, Then Production)
- [ ] Row counts match manifest: `35` pre-existing rows intact + `79` direct + `33` `vyo-hist-*` = **`147`** (or **`153`** only if 6 expansion items explicitly approved).
- [ ] Byte-level snapshot diff confirms **zero** mutations to any of the `35` pre-existing rows (`id`, `sku`, `name`, `price`, `stock`, `is_active`, `data_json`).
- [ ] `COUNT(DISTINCT id) = COUNT(*)` and `products_sku_unique` reports `0` duplicate SKUs.
- [ ] All `orders`, `cart_items`, `wishlists`, `product_reviews`, `inventory_logs`, and `return_items` row counts match pre-recovery baseline exactly (zero dropped rows, zero new orphans).
- [ ] All `112` `INITIAL_PRODUCTS` are present (either at direct ID or `vyo-hist-*`), and `isActive` JSON field matches SQL `is_active` column on 100% of rows.
- [ ] Storefront smoke check confirms zero unintended duplicate image clutter across Home, Shop, category pages, Search, PDP, Cart, Wishlist, and Cross-Sell widgets.
- [ ] `GET /api/health` returns `HTTP 200`, `database.status: "connected"`, expected `demoMode`/`razorpayMode`; private `/api/admin/*` and `/api/orders` remain `401`.
- [ ] Existing WhatsApp Click-to-Chat (`917507559161`, `"Hello VYORA, I need help with my order."`) remains unchanged.

---

## Final Status

**`BLOCKED — ADDITIONAL EVIDENCE REQUIRED`**

*(Do not execute any SQL, migration, product write, environment change, Git push, or Render deployment until the owner supplies all Section 5 evidence and grants explicit written approval for the final recovery manifest.)*
