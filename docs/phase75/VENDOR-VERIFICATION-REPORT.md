# VYORA — Phase 75 Vendor Verification & Activation Readiness Report

**Production DB untouched · 35 live products untouched · All 345 Stage 4 products remain `isActive: false` / `PENDING`.**

## 1. Activation Readiness Snapshot
- **Stage 4 Evaluated:** `345` across `6` batches and `13` departments
- **READY for activation:** **`0`**
- **PENDING / BLOCKED:** **`345`**
- **Blocker counts (`npx tsx scripts/validate-pre-activation.ts --report-only`):**
  - `UNVERIFIED_PRICING`: **345 / 345**
  - `UNCONFIRMED_STOCK`: **345 / 345**
  - `MISSING_VENDOR_COMPLIANCE_SPECS`: **345 / 345**
  - `MISSING_IMAGE`: **339 / 345**
  - `IMAGE_NOT_VERIFIED`: **339 / 345**
  - `STUDIO_IMAGE_REVIEW`: **6 / 345** (visual copy, color, secondary-angle, or packaging compliance follow-up required)

## 2. Direct Visual Verification of 6 Existing Studio Images
1. **`vyo-exp-wf-014`** (`exp_women_western_dress_1798777497869.jpg`) — **NEEDS_COPY_FIX**: Photo shows short cuffed sleeves & 4 tortoiseshell side buttons; description currently claims 3/4 puffed sleeves & waist tie belt.
2. **`vyo-exp-mf-025`** (`exp_men_casual_hoodie_1798777498289.jpg`) — **NEEDS_SECONDARY_SHOT**: Folded flat-lay matches plum-wine fleece color/fabric, but kangaroo pocket and fit require a second front flat-lay/worn shot.
3. **`vyo-exp-kb-005`** (`exp_kids_ethnic_dress_1798777497841.jpg`) — **NEEDS_COLOR_AND_TITLE_FIX**: Photo shows sleeveless **dusty rose & ivory** floral dress with gold trim; record currently says **Deep Wine**.
4. **`vyo-exp-bt-011`** (`exp_beauty_vitamin_c_serum_1798777498482.jpg`) — **NEEDS_COMPLIANCE_PACKAGING_SHOT**: Unlabelled amber dropper bottle concept; requires real printed-label front + rear INCI, MRP, batch, expiry & manufacturer panel before activation.
5. **`vyo-exp-hk-001`** (`exp_kitchen_brass_cookware_1798777498996.jpg`) — **NEEDS_SECONDARY_SHOT**: Exterior hammered brass handi matches spec; requires interior shot verifying food-safe kalai tin lining.
6. **`vyo-exp-sf-001`** (`exp_fitness_resistance_set_1798777498804.jpg`) — **NEEDS_COLOR_FIX**: Photo shows **wine, sand/tan, and charcoal** bands; color array currently lists `['Wine', 'Blush', 'Ivory']`.

## 3. Phase 72 `REVIEW` & Gallery Overlap Resolution (34 Distinct Historical Products Sharing ≥1 Image URL with Live 35)
Deep primary + gallery inspection found **34** historical products sharing at least one image URL with live products (**31** exact primary + **3** gallery; **99** total shared URL entries across color/angle galleries). The **8** distinct `REVIEW` items (plus notable gallery mismatch) require image/spec cleanup before activation — **none are READY**:

| Historical ID | Product Name | Live Counterpart | Match Type | Resolution / Required Action |
| :--- | :--- | :--- | :--- | :--- |
| `vyo-stat-04` | Hand-Painted Folk Art Wrought-Iron & Wood Desk Organizer | `vyo-stat-02` (*Solid Brass Atelier Fountain Pen & Ink Set*) | EXACT_PRIMARY | **KEEP PENDING** — pen stand photo is attached to live Fountain Pen Set. Capture unique photo & flag live `vyo-stat-02` image audit for admin. |
| `vyo-hist-fit-02` (`vyo-fit-02`) | Botanical Meadow 6mm Extra-Thick Organic Cork Yoga Mat | `vyo-fit-02` (*Hammered Pure Tamba Copper Hydration Flask*) | GALLERY | **KEEP PENDING** — yoga mat photo leaked into live Copper Flask gallery. Needs unique primary shot & admin cleanup of live `vyo-fit-02` gallery. |
| `vyo-bags-08` | Heritage Weave Full-Grain Leather Architect Messenger Satchel | `vyo-bags-03` (*Jaipur Canvas & Saddle Leather Work Tote*) | EXACT_PRIMARY | **KEEP PENDING** — distinct bag silhouette; capture unique satchel photo & confirm leather specs. |
| `vyo-fash-05` | Pure Handspun Khadi Men's Festive Kurta Set | `vyo-men-03` (*Lucknowi Chikankari Mulberry Silk Kurta Set*) | EXACT_PRIMARY | **KEEP PENDING** — distinct fabric/craft (khadi vs silk chikankari); supply unique photo & weave certificate. |
| `vyo-fash-09` | Pavitra Jaipuri Bandhani Chanderi Silk Suit Set | `vyo-fash-02` (*Chanderi Tissue Gold-Border Kurta Set*) | EXACT_PRIMARY | **KEEP PENDING** — distinct Bandhani print; supply unique suit set photography. |
| `vyo-hist-fash-03` (`vyo-fash-03`) | Chanderi Silk Flared Anarkali with Zari Yoke | `vyo-fash-02` (*Chanderi Tissue Gold-Border Kurta Set*) | GALLERY | **KEEP PENDING** — flared Anarkali vs straight kurta; supply unique Anarkali photography. |
| `vyo-hist-beauty-02` (`vyo-beauty-02`) | Kannauj Rose Water & Sandalwood Mist (200ml) | `vyo-beauty-03` (*Pushkar Damask Rose & Vetiver Facial Mist*) | EXACT_PRIMARY | **KEEP PENDING** — different botanical formula/origin; requires unique labelled bottle + INCI panel. |
| `vyo-hist-foot-01` (`vyo-foot-01`) | Jharokha Zardozi Handcrafted Leather Mojaris | `vyo-foot-02` (*Jodhpur Hand-Sewn Tan Leather Mojaris*) | EXACT_PRIMARY | **KEEP PENDING** — Zardozi embroidered vs plain tan leather; requires unique mojari photo. |

*(Remaining **26** historical image overlaps stay `ARCHIVED` unless vendor proves distinct physical SKUs with fresh unique photos.)*

## 4. Missing Specifications & Compliance Requirements (All 345 Stage 4 SKUs)
- **Universal missing fields (345/345):** Confirmed Vendor MRP, Verified Selling Price, Brand/Supplier Name, HSN/GST Rate, Package Weight & Dimensions, Confirmed Live Warehouse Stock Quantity.
- **Department-specific compliance gaps:**
  - *Women's / Men's / Kids Apparel (113 SKUs):* Garment size chart (cm), wash/care instructions, country of origin.
  - *Beauty & Personal Care (28 SKUs):* INCI ingredient list, shelf life / expiry, cosmetic license & manufacturer address.
  - *Grocery & Daily Essentials (26 `essentials` / 24 dept SKUs):* FSSAI license number, nutrition facts panel, best-before shelf life, storage instructions.
  - *Electronics (22 SKUs):* BIS certification (where applicable), warranty terms, box contents & electrical ratings.
  - *Jewellery (26 SKUs):* Metal purity / BIS hallmark or plating micron spec, item weight (grams).
  - *Footwear (24 SKUs):* Foot-length size chart (cm), sole material spec, country of origin.
  - *Home & Kitchen (30 SKUs):* Care instructions, country of origin.
  - *Toys & Stationery (18 SKUs):* Age grading / non-toxic safety certificate, country of origin.

## 5. Six Controlled Activation Manifests Generated
All manifests live under `docs/phase75/` with `activationAllowed: false` and `dbWritePerformed: false`:
- `batch-1-manifest.json` — Women's Fashion Core (**45** pending, **1** studio image needing copy fix, **44** missing)
- `batch-2-manifest.json` — Men's Fashion & Kids/Baby (**68** pending, **2** studio images needing follow-up, **66** missing)
- `batch-3-manifest.json` — Jewellery & Beauty (**54** pending, **1** studio image needing label shot, **53** missing)
- `batch-4-manifest.json` — Footwear & Bags/Accessories (**48** pending, **0** studio images, **48** missing)
- `batch-5-manifest.json` — Home & Kitchen, Electronics & Grocery (**76** pending, **1** studio image needing interior shot, **75** missing)
- `batch-6-manifest.json` — Toys & Stationery, Sports & Fitness, Gifts (**54** pending, **1** studio image needing color fix, **53** missing)

## 6. Cross-Catalogue Duplicate Audit (Live 35 + Historical 112 + Stage 4 345)
- Stage 4 ID collisions: **0**
- Stage 4 SKU collisions: **0**
- Stage 4 exact Name collisions: **0**
- Stage 4 Image URL collisions: **0**
- Live vs Historical ID overlaps (already remapped by `historicalCatalogSync.ts`): **33**
- Live vs Historical exact Name overlaps: **0**
- Live vs Historical Image URL overlaps: **34** historical products (**99** shared URLs across primary + galleries)

## 7. Pre-Activation Gate Script
Run per batch before any future activation:
```bash
npx tsx scripts/validate-pre-activation.ts --batch=1
```
Currently returns **`exit code 1`** (`GATE RESULT: BLOCKED`) for every batch — guaranteeing no incomplete SKU can be promoted automatically.
