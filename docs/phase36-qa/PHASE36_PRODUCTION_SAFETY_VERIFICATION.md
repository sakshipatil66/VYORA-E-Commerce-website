# PHASE 36 — VYORA Production Backup, Database Dependency & Configuration Verification

**Generated:** `2027-01-02T04:51Z`
**Baseline:** `docs/phase35-qa/PHASE35_PRODUCTION_RECOVERY_PLAN.md` (`docs/phase35-qa/reconciliation-data.json`)
**Production API:** `https://vyora-api-b2xc.onrender.com`
**GitHub Repository:** `sakshipatil66/VYORA-E-Commerce-website` (`main` HEAD: `122ffbf372518a4efc915e4e4708776f8f0a38a8`)
**Execution Mode:** **STRICTLY READ-ONLY.**

> **Non-Mutation Attestation:** No production database writes, SQL executions, migrations, product changes, backup creation/restoration/deletion, environment variable changes, GitHub pushes, deployments, real emails, or real payments were executed during Phase 36. Zero secret values are included in this report.

---

## Access Limitation Statement (Exact)

Authorized access to the **Render Dashboard / Render API**, **external PostgreSQL / Neon database (`DATABASE_URL` / `NEON_API_KEY`)**, **Brevo Dashboard**, **Razorpay Dashboard**, and **production admin session** is **NOT available** in this execution environment:

- `PRESENT_ENV_KEYS_ONLY` check returned **`[]`** (no `RENDER_*`, `DATABASE_URL`, `POSTGRES*`, `PG_*`, `NEON_*`, `BREVO_*`, `RESEND_*`, `SMTP_*`, `RAZORPAY_*`, `ADMIN_*`, `WHATSAPP_*`, or `VYORA_*` variables present in process env).
- `.env`, `.env.local`, and `.env.production` do **not** exist in the workspace (only `.env.example` exists, with all values blank).
- Admin/private HTTP endpoints correctly returned **`401 Unauthorized`** (`GET /api/admin/overview`, `GET /api/admin/email-status`, `GET /api/admin/notifications/status`, `GET /api/orders`).

Consequently, **all live dashboard-only and database-internal items are explicitly marked `UNVERIFIED`** rather than assumed.

---

## Executive Status Matrix

| Area | Classification | Key Finding |
| --- | --- | --- |
| Live API availability (`/api/health`) | **Verified** | `HTTP 200`, `x-render-origin-server: Render`, `rndr-id: e02fc15d-be24-4186`, `database.provider: "postgres"`, `status: "connected"`, `tableCount: 34`, `durability: "external_postgres"`, `demoMode: true`, `testMode: false`. |
| Live public catalogue (`/api/products`, `/api/categories`) | **Verified** | `35` unique product IDs, `35` unique non-empty SKUs (`VY-*`), `0` duplicate IDs, `0` duplicate SKUs, all `35` active (`isActive: true`); `12` categories live. |
| Auth/RBAC protection on private endpoints | **Verified** | `401` on `/api/admin/overview`, `/api/admin/email-status`, `/api/admin/notifications/status`, `/api/orders`; `404` on `/api/config`. |
| Live PostgreSQL backup / snapshot | **Unverified (Blocker)** | No Render/Neon dashboard or API access. `docs/phase99/BACKUP_RESTORE_REPORT.md` & `STAGING_EVIDENCE.md` remain `NOT VERIFIED` / `_pending_`. A branch name `pre-stage3-backup-2026-12-16` is referenced in `scripts/sync-historical-catalog-stage3.ts:17` and `docs/PHASE-73-CATALOGUE-EXPANSION-PLAN.md:69`, **but its current existence, timestamp, completion status, and retention cannot be verified here.** |
| Live DB foreign-key reference counts (all 35 products) | **Unverified (Blocker)** | No direct read-only PostgreSQL or admin access. Exact schema dependency map verified from `src/db/schema-postgres.ts`; exact read-only SQL audit pack provided below (NOT executed). |
| Render deployed commit SHA & secret presence | **Unverified (Blocker)** | Public HTTP headers expose `rndr-id` and `x-render-origin-server: Render`, **not** commit SHA or env vars. Live JS/CSS bundle hashes remain `/assets/index-CD52bErC.js` and `/assets/index-CQmcD0YR.css`. |
| `VYORA_DEMO_MODE` live behavior | **Verified (runtime) / Unverified (dashboard env)** | `/api/health` returns `"demoMode": true`, matching `render.yaml:28–29` (`VYORA_DEMO_MODE: "1"`). Dashboard overrides cannot be inspected. |
| Razorpay live readiness | **Failed / Blocked** | `demoMode: true` combined with `server.ts:317–318` hard-blocks `RAZORPAY_MODE=live`. Actual `RAZORPAY_KEY_ID`/`SECRET`/`WEBHOOK_SECRET` presence is **Unverified**. |
| Brevo code implementation & order email workflow | **Verified (code) / Unverified (prod env)** | HTTPS API v3 (`POST https://api.brevo.com/v3/smtp/email`), read-only verification (`GET /v3/account`), key redaction, and order event enqueueing verified in code. Actual `BREVO_API_KEY`, `BREVO_FROM`, `EMAIL_PROVIDER`, and `NOTIFICATION_WORKER_ENABLED` values on Render are **Unverified**. |
| WhatsApp Click-to-Chat config | **Verified (repo & live bundle)** | `render.yaml:60–61` sets `VITE_WHATSAPP_BUSINESS_NUMBER: "917507559161"`; Phase 34/35 confirmed both `917507559161` and default message embedded in live bundle `/assets/index-CD52bErC.js`. Cloud API server secrets remain **Unverified**. |
| Additive `ON CONFLICT (id) DO NOTHING` strategy | **Failed as Standalone Full Recovery / Conditionally Safe Only for 79 Non-Colliding Inserts** | See Section 5 for the 4 critical caveats (`products_sku_unique`, 9 remapped-image storefront duplicates + 2 essentials overlaps, 33 skipped ID collisions breaking all 11 `frequentlyBoughtTogetherIds` refs, and `wishlists` `ON DELETE CASCADE` hazard). |

---

## 1. PostgreSQL Backup Verification

| Check | Status | Result / Exact Limitation |
| --- | --- | --- |
| Latest available PostgreSQL backup/snapshot | **Unverified** | Render/Neon dashboard and API access unavailable (`NEON_API_KEY`, `NEON_PROJECT_ID`, `DATABASE_URL` absent). |
| Backup timestamp | **Unverified** | Cannot query snapshot metadata without provider access. |
| Backup completion status | **Unverified** | Cannot inspect provider backup job status. |
| Retention period | **Unverified** | Cannot inspect provider plan/branch retention settings. |
| Referenced historical recovery branch (code only) | **Unverified** | `scripts/sync-historical-catalog-stage3.ts:17` and `docs/PHASE-73-CATALOGUE-EXPANSION-PLAN.md:69` reference Neon branch name `pre-stage3-backup-2026-12-16` with expected baseline `products=35, users=11, orders=14`. **Current existence and usability are NOT verified.** |
| Repository backup audit baseline | **Unverified** | `docs/phase99/BACKUP_RESTORE_REPORT.md` states: `NOT VERIFIED (requires live PostgreSQL 16 staging database)`. `docs/phase99/STAGING_EVIDENCE.md` lists snapshot ID & UTC timestamp as `_pending_`. |
| Restore procedure documented | **Verified (procedural)** | Restore **only** into an isolated recovery database/branch — never overwrite staging or production. Record snapshot ID, UTC timestamp, and checksum first. |
| Suitability of recovery point before reconciliation | **Failed (Not Yet Suitable)** | **Do NOT run catalogue reconciliation until a fresh, completed snapshot/branch is verified and restore-tested into an isolated recovery DB.** |

---

## 2. Existing Product Dependencies (All 35 Live Production Products)

### Verified Schema Dependency Map (`src/db/schema-postgres.ts`)

| Table | Column | Constraint Type | Delete Behavior | Impact of Overwriting/Deleting a Product Row |
| --- | --- | --- | --- | --- |
| `cart_items` (`:358–366`) | `product_id` | **Hard FK** → `products(id)` | **`NO ACTION` (default / blocks delete)** | Deleting any product present in a cart **fails with FK violation**. Updating metadata changes what cart rows join to (`server.ts:1337, 6636, 7469`). |
| `wishlists` (`:369–373`) | `product_id` | **Hard FK** → `products(id)` | **`ON DELETE CASCADE`** | **HAZARD:** Deleting a product **silently deletes customer wishlist entries**. |
| `inventory_logs` (`:208–225`) | `product_id` | Unreferenced `TEXT NOT NULL` (indexed) | None | Deleting or repurposing `id` silently orphans or misattributes historical stock audit logs. |
| `product_reviews` (`:491–508`) | `product_id` | Unreferenced `TEXT NOT NULL` (indexed) | None | Deleting or repurposing `id` silently orphans or attaches reviews to the **wrong product** (`server.ts:6206, 6215, 6300`). |
| `return_items` (`:572–593`) | `product_id` | Unreferenced `TEXT NOT NULL` | None | Deleting or repurposing `id` silently orphans or misattributes return/inspection records. |
| `orders` (`:376–385`) | `data_json` (`items[].productId`) | Soft JSON reference (no FK) | None | Historical order snapshot remains intact, but live product links, reorders, and joins back to `products.id` break or **resolve to the wrong product** on colliding IDs. |
| `products` (`:150–168`) | `id` / `sku` | `PRIMARY KEY (id)` + **`UNIQUE INDEX products_sku_unique ON (LOWER(sku)) WHERE sku IS NOT NULL AND sku <> ''`** | N/A | `ON CONFLICT (id)` **does not protect against `products_sku_unique` collisions**. |

*(Note: `docs/PHASE-73-CATALOGUE-EXPANSION-PLAN.md:69` recorded a historical Neon fingerprint of `products=35, users=11, orders=14`, which is **not** live-verified in Phase 36.)*

### Inventory of All 35 Existing Live Production Products & Dependency Counts

Live counts across `orders`, `return_items`, `wishlists`, `cart_items`, `product_reviews`, and `inventory_logs` are **`UNVERIFIED`** because direct read-only PostgreSQL/admin access is unavailable. **Zero counts have been fabricated.**

| # | Product ID | SKU | Live Product Name | Order Refs | Return Item Refs | Wishlist Refs | Cart Refs | Review Refs | Inventory Log Refs |
| ---: | --- | --- | --- | :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | `vyo-fash-01` | `VY-FASH-01` | Kanjivaram Zari Crimson Bridal Saree | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 2 | `vyo-fash-02` | `VY-FASH-02` | Chanderi Tissue Gold-Border Kurta Set | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 3 | `vyo-fash-03` | `VY-FASH-03` | Jaipur Zardozi Organza Bridal Lehenga | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 4 | `vyo-fash-07` | `VY-FASH-07` | Kashi Pure Katan Silk Banarasi Saree | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 5 | `vyo-men-01` | `VY-MEN-01` | Rajputana Raw Silk Hand-Embroidered Sherwani | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 6 | `vyo-men-02` | `VY-MEN-02` | Jodhpur Bandhgala Jacquard Nehru Jacket | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 7 | `vyo-men-03` | `VY-MEN-03` | Lucknowi Chikankari Mulberry Silk Kurta Set | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 8 | `vyo-jewel-01` | `VY-JEWEL-01` | Maharani Uncut Polki Emerald Choker | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 9 | `vyo-jewel-02` | `VY-JEWEL-02` | Hyderabadi Nizami Baroque Pearl Jhumkas | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 10 | `vyo-jewel-03` | `VY-JEWEL-03` | Navratna 925 Silver Royal Kada | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 11 | `vyo-beauty-01` | `VY-BEAUTY-01` | 24K Swarna Kumkumadi Night Elixir | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 12 | `vyo-beauty-02` | `VY-BEAUTY-02` | Kannauj Aged Assam Oudh Extrait de Parfum | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 13 | `vyo-beauty-03` | `VY-BEAUTY-03` | Pushkar Damask Rose & Vetiver Facial Mist | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 14 | `vyo-elec-01` | `VY-ELEC-01` | Malhar Teak & Brass Bluetooth Speaker | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 15 | `vyo-elec-02` | `VY-ELEC-02` | ChronoHeritage AMOLED Leather Smartwatch | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 16 | `vyo-elec-03` | `VY-ELEC-03` | Raaga Hybrid ANC Over-Ear Headphones | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 17 | `vyo-home-01` | `VY-HOME-01` | Moradabad Hand-Hammered Brass Urli | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 18 | `vyo-home-02` | `VY-HOME-02` | Sanganer Block-Printed Mulmul Cotton Dohar | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 19 | `vyo-home-03` | `VY-HOME-03` | Saharanpur Carved Sheesham Ambient Lamp | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 20 | `vyo-foot-01` | `VY-FOOT-01` | Zardozi Crimson Bridal Velvet Juttis | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 21 | `vyo-foot-02` | `VY-FOOT-02` | Jodhpur Hand-Sewn Tan Leather Mojaris | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 22 | `vyo-foot-03` | `VY-FOOT-03` | Zari Champagne Metallic Block Heels | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 23 | `vyo-bags-01` | `VY-BAGS-01` | Royal Bengal Leather Duffle Bag | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 24 | `vyo-bags-02` | `VY-BAGS-02` | Begum Zardozi Velvet Bridal Potli | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 25 | `vyo-bags-03` | `VY-BAGS-03` | Jaipur Canvas & Saddle Leather Work Tote | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 26 | `vyo-toys-01` | `VY-TOYS-01` | Channapatna Vegetable-Dyed Rainbow Stacker | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 27 | `vyo-toys-02` | `VY-TOYS-02` | Amritsar Weighted Sheesham & Boxwood Chess Set | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 28 | `vyo-stat-01` | `VY-STAT-01` | Sanganer Hand-Bound Khadi Cotton Journal | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 29 | `vyo-stat-02` | `VY-STAT-02` | Solid Brass Atelier Fountain Pen & Ink Set | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 30 | `vyo-fit-01` | `VY-FIT-01` | Rishikesh Organic Cork & Natural Rubber Yoga Mat *(stock: `0`)* | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 31 | `vyo-fit-02` | `VY-FIT-02` | Hammered Pure Tamba Copper Hydration Flask (1L) | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 32 | `vyo-ess-01` | `VY-ESS-01` | A2 Gir Cow Bilona Ashwagandha Cultured Ghee *(legacy-only)* | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 33 | `vyo-ess-02` | `VY-ESS-02` | Pampore GI-Tagged Grade-A1 Mongra Saffron *(legacy-only)* | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 34 | `vyo-gift-01` | `VY-GIFT-01` | The Royal Heritage Festive Keepsake Trunk | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |
| 35 | `vyo-gift-02` | `VY-GIFT-02` | Serene Sanctuary Spa & Botanical Gift Box | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified |

### Owner-Executable Read-Only Dependency Query Pack *(NOT EXECUTED)*

Run in a read-only PostgreSQL session (e.g., Neon SQL Editor on a backup branch or read-only role) to populate the exact counts above:

```sql
WITH order_item_refs AS (
  SELECT
    COALESCE(item->>'productId', item->>'id') AS product_id,
    COUNT(*)::int AS order_line_refs,
    COUNT(DISTINCT o.id)::int AS order_count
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
  COALESCE(oi.order_count, 0) AS orders_count,
  COALESCE(oi.order_line_refs, 0) AS order_line_refs,
  (SELECT COUNT(*) FROM return_items ri WHERE ri.product_id = p.id) AS return_item_refs,
  (SELECT COUNT(*) FROM wishlists w WHERE w.product_id = p.id) AS wishlist_refs,
  (SELECT COUNT(*) FROM cart_items c WHERE c.product_id = p.id) AS cart_refs,
  (SELECT COUNT(*) FROM product_reviews pr WHERE pr.product_id = p.id) AS review_refs,
  (SELECT COUNT(*) FROM inventory_logs il WHERE il.product_id = p.id) AS inventory_log_refs
FROM products p
LEFT JOIN order_item_refs oi ON oi.product_id = p.id
ORDER BY p.id;
```

---

## 3. Render Production Configuration (Zero Secret Values Exposed)

| Configuration Item | Status | Observed / Verified Detail |
| --- | --- | --- |
| Production service identity | **Verified (HTTP) / Unverified (Dashboard)** | Origin `https://vyora-api-b2xc.onrender.com`; headers confirm `x-render-origin-server: Render`, `rndr-id: e02fc15d-be24-4186`, Cloudflare edge (`cf-cache-status: DYNAMIC`), HSTS enabled. Declared service name in `render.yaml:3` is `vyora-api` (plan: `free`, Node `22`). Dashboard service ID/plan overrides **Unverified**. |
| Current deployed commit SHA | **Unverified** | Not exposed via HTTP headers or `/api/health`. Live bundle hashes are `/assets/index-CD52bErC.js` and `/assets/index-CQmcD0YR.css` (unchanged since Phase 34). GitHub `main` HEAD is `122ffbf372518a4efc915e4e4708776f8f0a38a8`. |
| `VYORA_DEMO_MODE` | **Verified (runtime)** | `/api/health` returns `"demoMode": true`. `render.yaml:28–29` sets `VYORA_DEMO_MODE: "1"` (and `VYORA_AUTO_SEED_DEMO: "0"`). |
| Database connection configuration | **Verified (runtime) / Unverified (dashboard env)** | `/api/health` confirms `provider: "postgres"`, `status: "connected"`, `tableCount: 34`, `databasePathConfigured: true`, `durability: "external_postgres"`. `render.yaml:14–17` declares `DATABASE_URL` (`sync: false`) and `DATABASE_SSL_MODE: require`. Host/pool overrides **Unverified**. |
| Razorpay configuration status | **Unverified (keys) / Failed (LIVE blocked)** | `render.yaml:51–58` sets `RAZORPAY_MODE: "test"` and marks `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` as `sync: false`. `server.ts:317–318` hard-blocks `RAZORPAY_MODE=live` while `VYORA_DEMO_MODE=1`. Actual Render key presence **Unverified**. |
| Brevo configuration status | **Unverified** | Commented as dashboard-managed in `render.yaml:22–25` (`EMAIL_PROVIDER`, `BREVO_API_KEY`, `BREVO_FROM`) so Blueprint deploys do not overwrite Render dashboard values. Actual presence/validity on Render **Unverified**. |
| `NOTIFICATION_WORKER_ENABLED` | **Unverified (defaults `false`)** | Not set in `render.yaml` (commented default `false` at `render.yaml:20`; enforced at `server.ts:2789, 3492–3494`). Actual Render dashboard override **Unverified**. |
| WhatsApp configuration | **Verified (Click-to-Chat) / Unverified (Cloud API)** | `render.yaml:60–61` sets `VITE_WHATSAPP_BUSINESS_NUMBER: "917507559161"`; embedded in live bundle `/assets/index-CD52bErC.js` with default message `"Hello VYORA, I need help with my order."`. All 18+ `WHATSAPP_*` Cloud API keys are `sync: false` (**Unverified**). |
| Security headers & private route guards | **Verified** | CSP, HSTS (`max-age=31536000; includeSubDomains`), `x-content-type-options: nosniff`, `referrer-policy: strict-origin-when-cross-origin`, and `permissions-policy` all present. Private `/api/admin/*` and `/api/orders` return `401`. |

---

## 4. Brevo Email Verification *(Code Verified / No Real Emails Sent)*

| Check | Status | Detail |
| --- | --- | --- |
| `BREVO_API_KEY` presence on Render | **Unverified** | Not accessible from this environment; `/api/admin/email-status` returns `401`. |
| `BREVO_FROM` verified sender on Render | **Unverified** | Requires Brevo dashboard check (`Senders, Domains & Dedicated IPs`) and Render env check. |
| Email provider selection order (`src/lib/email-provider.ts:143–173`) | **Verified (code)** | Explicit `EMAIL_PROVIDER` (`resend` \| `brevo` \| `smtp`) wins if valid; otherwise `auto` order is: **(1) Resend → (2) Brevo → (3) SMTP → (4) `none`**. Test DB mode blocks live Brevo API calls unless capture URL is set. |
| Brevo transport & key scrubbing (`src/lib/email-provider.ts:510–782`) | **Verified (code)** | Uses HTTPS `POST https://api.brevo.com/v3/smtp/email` (`api-key` header, UUID `headers.idempotencyKey`, secret scrubbing for `xkeysib-*` / `xsmtpsib-*`). Read-only key verification uses non-delivering `GET /v3/account` (`verifyBrevoApiKey`, called at `server.ts:2381`). |
| Notification worker status | **Unverified (prod) / Verified (default)** | Background retry worker (`server.ts:3492`) polls every `15s` when `NOTIFICATION_WORKER_ENABLED=true`; defaults to `false` with log `[notifications] Background retry worker disabled`. |
| Existing order email workflow (`server.ts:3547, 8392–8393, 8486, 8802`) | **Verified (code)** | Order placement enqueues `order_confirmed:${order.id}` (customer) and `admin_new_order:${order.id}` (admin); cancellations and status changes enqueue `order_status_updated:${order.id}:${status}` into `notification_deliveries` (`UNIQUE (event_key, recipient_user_id, channel)` prevents duplicate emails). Also wired for `inquiry_received`, `account_welcome`, `return_*`, and `refund_*`. |
| Real emails sent in Phase 36 | **Verified (None)** | Zero emails triggered or sent. |

---

## 5. Catalogue Recovery Safety Evaluation: `ON CONFLICT (id) DO NOTHING`

**Verdict: `CONDITIONALLY SAFE ONLY FOR NON-COLLIDING INSERTS — FAILED AS A STANDALONE FULL RECOVERY STRATEGY.`**

| Evaluation Criterion | Finding | Safe? |
| --- | --- | :---: |
| **Existing 35 product rows preservation** | `INSERT ... ON CONFLICT (id) DO NOTHING` never executes `UPDATE` or `DELETE`, so all 35 live rows remain untouched. | **YES** |
| **ID collisions (33 overlapping IDs)** | All 33 colliding IDs (`vyo-fash-01`, `vyo-men-01..03`, etc.) are **silently skipped**. They remain mismatched against `INITIAL_PRODUCTS` (32 price diffs + `vyo-gift-01` MRP diff; 16 remapped images; 3 no-image-match). | **NO (incomplete)** |
| **SKU collisions (`products_sku_unique`)** | `src/db/schema-postgres.ts:168` enforces `UNIQUE (LOWER(sku)) WHERE sku IS NOT NULL AND sku <> ''`. **Verified live:** all 35 existing products have unique non-empty SKUs (`VY-*`); all **79 missing `INITIAL_PRODUCTS`** have `0` source SKUs and `0` collisions even with `toDerivedSku(id)`; all **6 `VERIFIED_EXPANSION_PRODUCTS`** have unique `VY-EXP-*` SKUs with `0` collisions; **33/33** colliding IDs collide on `toDerivedSku(id)` too. **Critical SQL caveat:** `ON CONFLICT (id)` does **not** catch `products_sku_unique` (`23505 unique_violation`) if any future row shares a SKU under a *different* ID. | **PARTIAL** |
| **Remapped-image duplicate listings on storefront** | **9 of the 16** remapped-image collisions have their `INITIAL_PRODUCTS` image owner inside the **79 missing IDs**: `vyo-fash-09` (img matches live `vyo-fash-02`), `vyo-fash-12` (`vyo-men-02`), `vyo-fash-05` (`vyo-men-03`), `vyo-elec-04` (`vyo-elec-02`), `vyo-elec-06` (`vyo-elec-03`), `vyo-foot-06` (`vyo-foot-03`), `vyo-bags-08` (`vyo-bags-03`), `vyo-stat-04` (`vyo-stat-02`), `vyo-gift-03` (`vyo-gift-02`). Plus `scripts/sync-historical-catalog-stage3.ts:46–53` flags `vyo-essen-01` (vs live `vyo-ess-02`) and `vyo-essen-04` (vs live `vyo-ess-01`). Inserting all 79 with `is_active = 1` creates **immediate duplicate-product clutter** on the live storefront. | **NO (UX regression)** |
| **Foreign-key & soft references** | Additive insert creates no FK errors and triggers no `ON DELETE CASCADE` (`wishlists`). However, **all 11 out of 11** unique `frequentlyBoughtTogetherIds` targets in `INITIAL_PRODUCTS` (15 refs across 8 products) point into the **33 mismatched IDs** — **7 of them into remapped IDs** (`vyo-foot-01`, `vyo-foot-02`, `vyo-jewel-02`, `vyo-fash-02`, `vyo-beauty-02`, `vyo-beauty-03`, `vyo-elec-02`). Without reference rewriting or ID reconciliation, cross-sell links point to the **wrong products**. | **NO (cross-sell mismatch)** |
| **Existing historical orders** | Safe while existing 35 IDs are never deleted/overwritten. Replacing/repurposing colliding IDs would misdirect historical order links and reorders. | **YES (if preserved)** |
| **Repo-existing Stage 3 sync strategy (`scripts/sync-historical-catalog-stage3.ts`)** | Already uses `buildAdditiveSyncPlan()` (`src/data/historicalCatalogSync.ts`) to remap colliding IDs to `vyo-hist-*`, assign `toDerivedSku()`, archive overlapping near-duplicates (`is_active = 0`), target `EXPECTED_SYNC_DELTAS = { directInserts: 79, remappedInserts: 33, totalInserts: 112, finalProducts: 147 }`, and require Neon branch verification (`pre-stage3-backup-2026-12-16`). **Note:** It does **not** include the 6 `VERIFIED_EXPANSION_PRODUCTS` (`147` vs `153` if approved). | **Prefer over naive `ON CONFLICT (id)`** |

---

## 6. Classification Summary

### Verified
- Live Render endpoint `https://vyora-api-b2xc.onrender.com/api/health` is `HTTP 200` (`external_postgres`, `34` tables, `connected`, `demoMode: true`, `testMode: false`).
- Live `/api/products` has `35` unique active products, `35` unique non-empty SKUs, `0` duplicate IDs/SKUs; `/api/categories` returns `12` categories.
- Security headers and `401` RBAC guards on `/api/admin/*` and `/api/orders` are active.
- Exact PostgreSQL FK/unique schema constraints (`products_sku_unique`, `cart_items` `NO ACTION`, `wishlists` `ON DELETE CASCADE`, unreferenced `inventory_logs`/`product_reviews`/`return_items`, JSON `orders.data_json`).
- Brevo HTTPS API v3 transport, secret scrubbing, provider resolution order (`resend` → `brevo` → `smtp`), and order/return/refund notification queueing in `server.ts` + `src/lib/email-provider.ts`.
- All `79` missing IDs and `6` expansion products have `0` SKU collisions against the `35` live SKUs; `33/33` colliding IDs collide on derived SKU; `11/11` `frequentlyBoughtTogetherIds` targets hit colliding IDs (`7` remapped).
- WhatsApp Click-to-Chat (`917507559161`, `"Hello VYORA, I need help with my order."`) preserved in `render.yaml` and live bundle `/assets/index-CD52bErC.js`.

### Failed / Blocked
- **Backup suitability gate:** No verified live PostgreSQL backup/restore point exists yet — **do not proceed with reconciliation**.
- **Razorpay LIVE readiness:** Blocked by `VYORA_DEMO_MODE=1` (`server.ts:317–318`).
- **Naive `ON CONFLICT (id) DO NOTHING` as a standalone recovery:** Fails to handle `products_sku_unique` on future remaps, creates 9 remapped-image duplicates + 2 essentials overlaps on storefront if inserted active, skips all 33 colliding IDs, and leaves all 11 `frequentlyBoughtTogetherIds` cross-sells pointing at mismatched products.

### Unverified (Requires Authorized Dashboard / Read-Only DB Access)
- Latest PostgreSQL/Neon backup/snapshot ID, timestamp, completion status, retention period, and whether branch `pre-stage3-backup-2026-12-16` currently exists.
- Exact live dependency counts (`orders`, `return_items`, `wishlists`, `cart_items`, `product_reviews`, `inventory_logs`) for all 35 existing production products.
- Render deployed commit SHA, service plan/settings overrides, and presence/validity of `DATABASE_URL`, `RAZORPAY_*`, `BREVO_API_KEY`, `BREVO_FROM`, `EMAIL_PROVIDER`, `NOTIFICATION_WORKER_ENABLED`, `ADMIN_*`, and `WHATSAPP_*` Cloud API secrets.
- Brevo account sender/domain verification and live deliverability (not tested — no emails sent).

### Owner Approval Required (Before Any Next Action)
- [ ] Verify & record a fresh completed PostgreSQL snapshot/branch ID + UTC timestamp + retention period, and run a restore test into an isolated recovery DB.
- [ ] Execute the Section 2 read-only SQL query pack against the isolated snapshot or read-only role and record exact FK counts for all 35 live products.
- [ ] Confirm Render deployed commit SHA and dashboard env presence (non-secret status only) for `VYORA_DEMO_MODE`, `RAZORPAY_MODE`, `BREVO_API_KEY`, `BREVO_FROM`, `EMAIL_PROVIDER`, and `NOTIFICATION_WORKER_ENABLED`.
- [ ] Choose and approve the final recovery strategy before any DB write:
  - **Option A (Recommended baseline to review):** Enhanced `scripts/sync-historical-catalog-stage3.ts` additive sync (`79` direct + `33` `vyo-hist-*` remapped, archiving overlapping duplicates with `is_active = 0`, preserving all 35 live IDs untouched, rewriting `frequentlyBoughtTogetherIds` where needed) — dry-run on isolated staging branch first.
  - **Option B:** Partial insert of only the `79` non-colliding IDs with the `9` remapped-image + `2` essentials overlaps set to `is_active = 0`.
  - Confirm whether to include or defer the `6` `VERIFIED_EXPANSION_PRODUCTS`.
- [ ] Separately approve any GitHub push/Render deploy of the 7 local Phase 31/32 files, `VYORA_DEMO_MODE=0` / `RAZORPAY_MODE=live` transition, and enabling `NOTIFICATION_WORKER_ENABLED=true`.
- [ ] Separately resolve Phase 32 deferred items (`vyo-fash-01` authentic adult Wine Burgundy sherwani photo; `180+`/`140+`/`48,000+` stats verification).
