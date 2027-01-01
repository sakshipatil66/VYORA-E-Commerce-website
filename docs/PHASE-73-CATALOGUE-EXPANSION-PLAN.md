# VYORA — Phase 73: 300–500 Product Catalogue Expansion Plan

**Status:** Plan Only (NO production database writes, NO Stage 3/4 sync executed, NO fake products/images/ratings created)

## 1. Current Verified Baseline (Preserved Untouched)

| Source | Count | Status |
| --- | --- | --- |
| Live Render Neon PostgreSQL (`/api/products`) | **35** | Preserved untouched (IDs, prices, stock, orders) |
| Repo Historical Catalogue (`src/data/products.ts`) | **112** | 79 direct + 33 remapped (`vyo-hist-*`), 0 duplicate IDs/SKUs |
| Phase 72 Merchandising Classification (of 112) | **80 ACTIVE / 24 ARCHIVED / 8 REVIEW** | 32 image overlaps audited (31 primaryImage + 1 gallery) |
| Guaranteed Active After Stage 3 Recovery | **115** | `35` preserved live + `80` approved new ACTIVE |
| Target Active After All 8 `REVIEW` Items Resolved | **123** | `115` + `8` REVIEW (once unique photography is verified) |
| Total DB Rows After Stage 3 Recovery | **147** | `123` active + `24` archived (or `115` active + `32` archived) |

### Live Missing / Duplicate Image Audit
- **Live Render (`35` items):** `35/35` HTTP 200 images (0 blank/broken).
- **Repo Historical (`112` items):** `112/112` HTTP 200 images (0 internal duplicate primaryImages).
- **Cross-set image overlaps (`32` total):**
  - `24` marked **ARCHIVED** (`is_active = 0`) — exact look-alike listings.
  - `8` marked **REVIEW** — require unique product photography or mapping fix before activation:
    1. `vyo-hist-jewel-02` vs `vyo-jewel-03` (Temple Lakshmi Kadas Pair vs 925 Silver Royal Kada)
    2. `vyo-hist-home-03` vs `vyo-home-03` (Sheesham Diffuser Lamp vs Carved Sheesham Ambient Lamp)
    3. `vyo-hist-stat-01` vs `vyo-stat-01` (Leather Grimoire Journal vs Khadi Cotton Journal)
    4. `vyo-fash-05` vs `vyo-men-03` (Handspun Khadi Kurta vs Mulberry Silk Kurta)
    5. `vyo-fash-09` vs `vyo-fash-02` (Bandhani Chanderi Suit vs Chanderi Gold-Border Kurta)
    6. `vyo-fash-12` vs `vyo-men-02` (Jacquard Nehru Bundi + Kurta Set vs Nehru Jacket)
    7. `vyo-bags-08` vs `vyo-bags-03` (Full-Grain Leather Messenger vs Canvas Work Tote)
    8. `vyo-stat-04` vs `vyo-stat-02` (Desk Organizer photo `ed-pen-stand-in-metal-9-inch_1.jpg` is currently mapped to live Fountain Pen!)

---

## 2. Target 300–500 Unique Active Product Blueprint (Stage 4 Additive Expansion)

To reach **400–450 unique active products** across **all 13 shopper departments** without duplicate images, fake ratings, or fake discounts, each batch must follow strict onboarding gates:

| # | Shopper Department | Backend `category` Key | Live Now | Post-Ph72 Active (Target) | Stage 4 New Target | Final Active Target | Core Subcategories to Populate | Price Band (₹) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Women's Fashion | `fashion` | 4 | 13 *(up to 15)* | +45 | **58–60** | Sarees, Kurtis, Kurta Sets, Dresses, Gowns, Tops, Jeans, Co-ord Sets, Leggings, Palazzos, Dupattas, Shirts, Ethnic, Western | ₹499–₹29,999 |
| 2 | Men's Fashion | `fashion` | 3 | 8 *(up to 10)* | +40 | **48–50** | T-Shirts, Shirts, Jeans, Trousers, Kurtas, Sherwanis, Jackets, Hoodies, Blazers, Casual, Formal, Ethnic | ₹499–₹22,999 |
| 3 | Kids & Baby | `toys` / `fashion` *(filterable via `isKidsProduct`)* | 0 fashion / 2 toys | 1 fashion / 8 toys | +28 | **30–35** | Baby Clothes, Kids Dresses, Boys Clothing, Girls Clothing, Newborn Essentials, Kids Footwear, School Bags, Baby Accessories | ₹299–₹5,999 |
| 4 | Jewellery | `jewellery` | 3 | 9 *(up to 10)* | +26 | **35–36** | Earrings, Necklaces, Rings, Bangles, Bracelets, Anklets, Mangalsutras, Bridal Sets, Pendants, Maang Tikkas | ₹399–₹19,999 |
| 5 | Beauty & Personal Care | `beauty` | 3 | 9 | +28 | **37** | Skincare, Face Wash, Moisturizers, Serums, Makeup, Lipsticks, Kajal, Foundation, Haircare, Bodycare, Perfumes | ₹249–₹4,499 |
| 6 | Footwear | `footwear` | 3 | 9 | +24 | **33** | Sneakers, Sandals, Heels, Flats, Loafers, Juttis, Slippers, Formal Shoes, Sports Shoes, Kids Footwear | ₹599–₹5,999 |
| 7 | Bags & Accessories | `bags` | 3 | 8 *(up to 9)* | +24 | **32–33** | Handbags, Sling Bags, Tote Bags, Backpacks, Laptop Bags, Wallets, Clutches, Travel Bags, Belts, Sunglasses | ₹499–₹9,999 |
| 8 | Home & Kitchen | `home` | 3 | 9 *(up to 10)* | +30 | **39–40** | Bedsheets, Curtains, Cushion Covers, Blankets, Kitchenware, Cookware, Storage Boxes, Home Décor, Lamps, Organizers, Bathroom Accessories | ₹299–₹7,999 |
| 9 | Electronics | `electronics` | 3 | 9 | +22 | **31** | Earphones, Headphones, Bluetooth Speakers, Smartwatches, Chargers, Cables, Mobile Accessories, Computer Accessories, Power Banks | ₹299–₹21,999 |
| 10 | Grocery & Daily Essentials | `essentials` | 2 | 8 | +24 | **32** | Dry Fruits, Spices, Tea, Coffee, Rice, Flour, Honey, Cooking Essentials, Household Supplies | ₹149–₹2,499 |
| 11 | Toys & Stationery | `toys` + `stationery` | 2+2 | 8+8 *(up to 18)* | +18 | **34–36** | Educational Toys, Puzzles, Board Games, School Supplies, Notebooks, Pens, Art Supplies, Craft Kits | ₹199–₹10,999 |
| 12 | Sports & Fitness | `fitness` | 2 | 9 | +18 | **27** | Yoga Mats, Gym Accessories, Sportswear, Fitness Equipment, Outdoor Accessories, Exercise Essentials | ₹399–₹4,999 |
| 13 | Gifts & Lifestyle | `gifting` | 2 | 8 | +18 | **26** | Gift Hampers, Festival Gifts, Personalized Gifts, Home Accessories, Lifestyle Products, Decorative Items | ₹499–₹6,999 |
| **Total** | **13 Departments** | **12 Existing DB Keys** | **35** | **115–123** | **+305 to +345** | **420–468 active** | **60+ Subcategories** | **₹149–₹29,999** |

---

## 3. Data Integrity & Anti-Duplication Rules for Every New SKU

1. **Unique ID & SKU Scheme:** `vyo-exp-<dept>-<001..999>` with SKU `VY-EXP-<DEPT>-<001..999>`. Pre-insert uniqueness check must confirm 0 collisions (case-insensitive) against all existing IDs/SKUs.
2. **Real, Unique Photography Gate:** Every new SKU requires at least **1 verified, unique product photo** (`primaryImage`) matching the exact product (zero reused URLs across unrelated SKUs, zero random stock URLs). Any product lacking verified photography **must** be imported with `is_active = 0` and empty `primaryImage` — the storefront (`ProductImage.tsx`) now explicitly flags those slots as **`Image Pending`**.
3. **Zero Fabricated Social Proof:** New SKUs without verified customer orders/reviews must initialize with `rating: 0`, `reviewCount: 0`, `reviews: []`. `ProductCard.tsx` already hides the star badge unless `rating > 0 && reviewCount > 0`.
4. **Verified Pricing & Stock:** Set `originalPrice >= discountPrice > 0`, compute `discountPercent` strictly from verified MRP vs selling price (`0` when MRP == selling price), and seed only confirmed real inventory counts (`stockQuantity`).
5. **No Duplicate Fillers:** Variant colors/sizes belong inside `colors[]` / `sizes[]` on one SKU — do not clone SKUs just to inflate total count.

---

## 4. Proposed Backend & Database Rollout (Separate Approval Required)

1. **Stage 3 (First — Existing 112 Recovery):**
   - Verify Neon backup branch `pre-stage3-backup-2026-12-16` and live fingerprint (`products=35, users=11, orders=14`).
   - Run additive Stage 3 sync (`80 ACTIVE` + `24 ARCHIVED` + `8 REVIEW` held `is_active = 0` until imagery is resolved).
   - Run `--post-sync-check` and confirm `GET /api/products` returns `115` active (or `123` after `REVIEW` sign-off) and `0` regressions on existing `35` items / `14` orders.
2. **Stage 4 (Catalog Expansion in Batches of 40–60 Verified SKUs):**
   - No DB schema breaking changes required — existing `products` table (`id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json`) and `/api/products` support 500+ rows cleanly.
   - Optional performance enhancement once live catalogue exceeds `250` active rows: add server-side pagination/filtering query params (`?category=&subCategory=&gender=&minPrice=&maxPrice=&sort=&page=&limit=24`) to `GET /api/products` while keeping default response backwards-compatible for existing clients.
   - Optional DB index: `CREATE INDEX IF NOT EXISTS idx_products_active_cat ON products (is_active, category);` (additive, zero downtime).
3. **Zero Unapproved Changes:**
   - Do **not** touch auth, Razorpay TEST mode, WhatsApp `917507559161`, Brevo email, `.env`, Neon production data, GitHub `main`, or Render deployment settings without explicit approval.
