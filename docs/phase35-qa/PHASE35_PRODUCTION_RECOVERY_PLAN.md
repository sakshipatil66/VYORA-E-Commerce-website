# PHASE 35 — VYORA Production Recovery, Catalogue Reconciliation & Safe Deployment Preparation

**Generated:** `2027-01-02T04:47:45Z` (data baseline: `docs/phase35-qa/reconciliation-data.json`)
**Production API:** `https://vyora-api-b2xc.onrender.com`
**GitHub Repository:** `sakshipatil66/VYORA-E-Commerce-website` (`main` HEAD: `122ffbf372518a4efc915e4e4708776f8f0a38a8`)
**Execution Mode:** **READ-ONLY AUDIT & RECOVERY PLANNING ONLY.**

> **Non-Mutation Attestation:** No production database writes, migrations, seeds, deletions, overwrites, price changes, environment variable changes, Razorpay LIVE activations, real payments, emails, WhatsApp messages, GitHub pushes, or Render deployments were executed during Phase 35.

---

## Executive Summary

Phase 34 verified that Render production is live (`HTTP 200` on `/api/health`) and connected to an external PostgreSQL database (`34` tables, `demoMode: true`), yet holds only **35 legacy-seed products** — **79 missing** from `INITIAL_PRODUCTS` (`112`), **33 ID-collision/metadata mismatches**, **2 legacy-only IDs**, and **0** of the **6** separately preserved `VERIFIED_EXPANSION_PRODUCTS` (`118` combined unique).

**Current Recovery Readiness:** **BLOCKED — DO NOT EXECUTE MIGRATION OR DEPLOYMENT YET.**
Multiple mandatory gates remain unverified or require explicit owner approval (most critically: no verified live PostgreSQL backup/snapshot, unknown customer/order FK reference counts on the 35 existing production IDs, `VYORA_DEMO_MODE=1` blocking `RAZORPAY_MODE=live`, and unpushed local Phase 31/32 frontend fixes).

---

## 1. Production vs. Preserved Source Catalogue Comparison

| Catalogue Layer | Count | Notes |
| --- | ---: | --- |
| Live Production PostgreSQL (`GET /api/products`) | **35** | Legacy seed set (`VY-*` SKUs); `33` ID collisions + `2` legacy-only IDs; `0` exact matches |
| Established Source Baseline (`INITIAL_PRODUCTS`) | **112** | Preserved baseline (`0` SKUs populated in source snapshot; `12` categories) |
| Separately Preserved Expansion (`VERIFIED_EXPANSION_PRODUCTS`) | **6** | `src/data/verifiedExpansionProducts.ts`; `0` overlap with `INITIAL_PRODUCTS`; **not seeded** in preview or production |
| Combined Unique Target (if expansion approved) | **118** | `112` + `6` (do not misrepresent `118` as live count) |
| Exact Matches (Production vs. `INITIAL_PRODUCTS`) | **0** | Every overlapping ID differs in name, SKU, description, pricing, variants, or imagery |
| ID Collisions / Metadata Mismatches | **33** | `32` with `discountPrice` diffs + `vyo-gift-01` (matching `discountPrice: ₹4,499`, differing MRP/name/SKU/variants/description) |
| Legacy-Only Production IDs (not in `INITIAL_PRODUCTS`) | **2** | `vyo-ess-01`, `vyo-ess-02` |
| Missing Original Product IDs (not in Production) | **79** | Absent from live production PostgreSQL |
| Expansion Products Present in Production | **0** | None of the 6 expansion items exist in live production |

### Category-Wise Breakdown (Live `35` vs. `INITIAL_PRODUCTS` `112` vs. Combined `118`)

| Category | Live Prod (`35`) | `INITIAL_PRODUCTS` (`112`) | `VERIFIED_EXPANSION_PRODUCTS` (`6`) | Combined Unique (`118`) | Net Missing from Prod (vs. `112`) |
| --- | ---: | ---: | ---: | ---: | ---: |
| `fashion` | 7 | 19 | 3 | 22 | 12 |
| `jewellery` | 3 | 9 | 0 | 9 | 6 |
| `beauty` | 3 | 9 | 1 | 10 | 6 |
| `electronics` | 3 | 9 | 0 | 9 | 6 |
| `home` | 3 | 9 | 1 | 10 | 6 |
| `footwear` | 3 | 9 | 0 | 9 | 6 |
| `bags` | 3 | 8 | 0 | 8 | 5 |
| `toys` | 2 | 8 | 0 | 8 | 6 |
| `stationery` | 2 | 8 | 0 | 8 | 6 |
| `fitness` | 2 | 8 | 1 | 9 | 6 |
| `essentials` | 2 | 8 | 0 | 8 | 6 *(plus 2 legacy-only IDs `vyo-ess-01`/`vyo-ess-02`)* |
| `gifting` | 2 | 8 | 0 | 8 | 6 |
| **Total** | **35** | **112** | **6** | **118** | **79** *(ID-level missing; 35 − 2 legacy-only = 33 overlapping IDs)* |

### Separately Preserved Expansion Products (6 — Currently Unseeded)

| ID | Name | Category | MRP (₹) | Sale Price (₹) | Stock |
| --- | --- | --- | ---: | ---: | ---: |
| `vyo-exp-men-025` | Heavyweight Plum-Wine Cotton Fleece Pullover Hoodie | `fashion` | 2,899 | 1,899 | 24 |
| `vyo-exp-kids-005` | Girls Block-Printed Festive Cotton Dress — Rose & Gold Gota | `fashion` | 1,899 | 1,199 | 18 |
| `vyo-exp-women-014` | Burgundy Linen-Cotton Midi Wrap Dress | `fashion` | 2,799 | 1,899 | 20 |
| `vyo-exp-beauty-001` | 20% Vitamin C & Kashmiri Saffron Glow Serum — 30ml | `beauty` | 1,399 | 899 | 32 |
| `vyo-exp-home-001` | Hand-Hammered Brass Tin-Lined Cooking Handi (2.2L) | `home` | 4,199 | 2,899 | 12 |
| `vyo-exp-fit-001` | Woven Fabric Non-Slip Resistance Band Set (3 Levels) | `fitness` | 1,299 | 799 | 28 |

### Live Production Stock Flags (Read-Only Observation)
- **Out of stock (`stockQuantity: 0`):** `vyo-fit-01` (*Rishikesh Organic Cork & Natural Rubber Yoga Mat*) — source `INITIAL_PRODUCTS` lists `24`.
- **Low stock (`1–5`):** `vyo-elec-01` (`3`), `vyo-beauty-01` (`4`), `vyo-foot-01` (`5`).

---

## 2. All 79 Missing Original Product IDs (`INITIAL_PRODUCTS` Not Present in Production)

None of the following **79** IDs from `INITIAL_PRODUCTS` exist in the live production catalogue (`source: docs/phase35-qa/reconciliation-data.json`):

| # | Product ID | Product Name (`INITIAL_PRODUCTS`) | Category | Subcategory | Price (₹) | Stock | Colors / Sizes / Imgs |
| ---: | --- | --- | --- | --- | ---: | ---: | --- |
| 1 | `vyo-fash-04` | Lucknowi Chikankari Hand-Embroidered Georgette Kurta Set | `fashion` | Kurtis & Suits | 3,899 | 32 | 2 / 4 / 4 |
| 2 | `vyo-fash-05` | Pure Handspun Khadi Men's Festive Kurta Set | `fashion` | Men's Ethnic Wear | 2,499 | 22 | 2 / 4 / 4 |
| 3 | `vyo-fash-06` | Kids' Hand-Block Printed Angrakha Dhoti Set | `fashion` | Kids' Wear | 1,699 | 30 | 2 / 4 / 4 |
| 4 | `vyo-jewel-04` | Solitaire Rose Gold Moissanite Cocktail Ring | `jewellery` | Rings | 5,499 | 15 | 2 / 5 / 4 |
| 5 | `vyo-beauty-04` | Silk Velvet Ayurvedic Matte Lipstick (Gulabi Wine) | `beauty` | Makeup | 799 | 50 | 3 / 1 / 3 |
| 6 | `vyo-elec-04` | Vyora Chrono AMOLED Smartwatch with Leather Strap | `electronics` | Smartwatches | 4,499 | 20 | 2 / 1 / 4 |
| 7 | `vyo-home-04` | Banarasi Brocade Silk Cushion Covers (Set of 5) | `home` | Curtains & Cushions | 1,899 | 35 | 2 / 2 / 4 |
| 8 | `vyo-essen-01` | Royal Kashmiri Mongra Saffron Grade-A1 (5 Grams) | `essentials` | Ayurvedic Pantry & Spices | 2,650 | 50 | 1 / 2 / 4 |
| 9 | `vyo-essen-02` | Organic Vedic A2 Bilona Cow Ghee (500ml Glass Jar) | `essentials` | Ayurvedic Pantry & Spices | 1,199 | 65 | 1 / 2 / 4 |
| 10 | `vyo-fash-08` | Swarna Tissue Gold Kadhua Banarasi Handloom Saree | `fashion` | Sarees & Weaves | 26,999 | 18 | 1 / 1 / 4 |
| 11 | `vyo-fash-09` | Pavitra Jaipuri Bandhani Chanderi Silk Suit Set | `fashion` | Kurtis & Suits | 5,799 | 18 | 1 / 6 / 4 |
| 12 | `vyo-fash-10` | Mulmul Hand-Block Floral Cotton Co-Ord Set | `fashion` | Women's Ethnic Wear | 2,799 | 18 | 1 / 5 / 4 |
| 13 | `vyo-fash-11` | Kadhua Maroon Silk-Wool Banarasi Ceremonial Dupatta | `fashion` | Women's Ethnic Wear | 9,499 | 18 | 1 / 1 / 3 |
| 14 | `vyo-fash-12` | Nawab Banarasi Jacquard Nehru Bundi Jacket & Kurta Set | `fashion` | Men's Ethnic Wear | 6,999 | 18 | 1 / 5 / 4 |
| 15 | `vyo-fash-13` | Midnight Resham Threadwork Men’s Festive Kurta Set | `fashion` | Men's Ethnic Wear | 3,799 | 18 | 1 / 4 / 4 |
| 16 | `vyo-jewel-05` | Lakshita Antique Gold Kundan & Pearl Chandbali Earrings | `jewellery` | Earrings | 3,699 | 18 | 1 / 1 / 3 |
| 17 | `vyo-jewel-06` | Ahalya Hallmarked 925 Silver Temple Motif Necklace | `jewellery` | Necklace Sets | 9,899 | 18 | 1 / 1 / 4 |
| 18 | `vyo-jewel-07` | Riptika Bridal Kundan & Seed Pearl Maang Tikka | `jewellery` | Bridal Headpieces | 1,999 | 18 | 1 / 1 / 3 |
| 19 | `vyo-jewel-08` | Celeste 925 Sterling Silver Solitaire Tennis Bracelet | `jewellery` | Bangles & Bracelets | 4,199 | 18 | 1 / 1 / 3 |
| 20 | `vyo-jewel-09` | Vijaya Nakshi Kemp Temple Long Haram Necklace Set | `jewellery` | Necklace Sets | 10,499 | 18 | 1 / 1 / 4 |
| 21 | `vyo-beauty-05` | Aloe Vera & Kashmiri Saffron Hydrating Gel with Kumkumadi (100g) | `beauty` | Skincare | 1,299 | 18 | 1 / 1 / 4 |
| 22 | `vyo-beauty-06` | Nalpamaradi Four-Ficus Bridal Skin Brightening Tailam (200ml) | `beauty` | Skincare | 1,699 | 18 | 1 / 1 / 4 |
| 23 | `vyo-beauty-07` | Pure A2 Ghee & 24K Gold Leaf Deep Nourishing Body Butter (200g) | `beauty` | Body & Fragrance | 1,499 | 18 | 1 / 1 / 4 |
| 24 | `vyo-beauty-08` | Bhringraj, Amla & Hibiscus Intensive Hair Vitality Tailam (200ml) | `beauty` | Haircare | 1,199 | 18 | 1 / 1 / 4 |
| 25 | `vyo-beauty-09` | Mitti First Rain & Baked Earth Artisanal Kannauj Attar (15ml) | `beauty` | Luxury Fragrance | 2,450 | 18 | 1 / 1 / 4 |
| 26 | `vyo-elec-05` | Uplift Crafted Bamboo & Aluminium Bookshelf Stereo Speakers | `electronics` | Audio & Speakers | 17,999 | 18 | 1 / 1 / 4 |
| 27 | `vyo-elec-06` | Rebel Over-Ear Hybrid ANC Wireless Studio Headphones | `electronics` | Earbuds & Headphones | 7,499 | 18 | 1 / 1 / 4 |
| 28 | `vyo-elec-07` | Stir-It-Up Solid Bamboo Belt-Drive Bluetooth Vinyl Turntable | `electronics` | Audio & Speakers | 21,999 | 18 | 1 / 1 / 4 |
| 29 | `vyo-elec-08` | PowerVault Qi2 10000mAh Magnetic Wireless MagSafe Powerbank | `electronics` | Chargers & Accessories | 2,699 | 18 | 1 / 1 / 4 |
| 30 | `vyo-elec-09` | Endeavour Pro Rugged Titanium-Bezel AMOLED GPS Smartwatch | `electronics` | Smartwatches | 5,999 | 18 | 1 / 1 / 4 |
| 31 | `vyo-home-05` | Shankh 5-Wick Hand-Etched Solid Brass Aarti & Festive Diya | `home` | Home Decor & Accents | 2,150 | 18 | 1 / 1 / 4 |
| 32 | `vyo-home-06` | Warli Hand-Painted Terracotta Chai Kulhads & Sheesham Tray Set | `home` | Tableware & Dining | 1,399 | 18 | 1 / 1 / 4 |
| 33 | `vyo-home-07` | Sanganeri Indigo Block-Print 300TC King Cotton Bedsheet Set | `home` | Bedsheets & Blankets | 2,399 | 18 | 1 / 1 / 4 |
| 34 | `vyo-home-08` | Artisanal Mouth-Blown Glass & Brass Bedside Water Carafe Set | `home` | Tableware & Dining | 1,699 | 18 | 1 / 1 / 4 |
| 35 | `vyo-home-09` | Handwoven Cotton Cord & Wrought Iron Hanging Pendant Lantern | `home` | Lamps & Lighting | 2,999 | 18 | 1 / 1 / 4 |
| 36 | `vyo-foot-04` | Florene Hand-Embroidered Pearl & Cutdana Ivory Bridal Juttis | `footwear` | Women's Footwear | 2,599 | 18 | 1 / 6 / 4 |
| 37 | `vyo-foot-05` | Nawab Hand-Woven Peshawari Espresso Leather Men’s Loafers | `footwear` | Men's Footwear | 3,699 | 18 | 1 / 5 / 4 |
| 38 | `vyo-foot-06` | Athena Zari & Mirror-Work Festive Block Tower Heels | `footwear` | Women's Footwear | 3,499 | 18 | 1 / 5 / 4 |
| 39 | `vyo-foot-07` | Tangerine Resham & Raffia Handcrafted Resort Sliders | `footwear` | Women's Footwear | 2,199 | 18 | 1 / 5 / 4 |
| 40 | `vyo-foot-08` | Indigo & Suede Artisanal Hand-Detailed Everyday Sneakers | `footwear` | Artisan Sneakers | 3,999 | 18 | 1 / 6 / 4 |
| 41 | `vyo-bags-04` | Amara Ruby & Emerald Beaded Crescent Bridal Clutch | `bags` | Handbags & Clutches | 3,799 | 18 | 1 / 1 / 4 |
| 42 | `vyo-bags-05` | Hain Vintage Distressed Leather 16-Inch Laptop Backpack | `bags` | Travel & Duffles | 7,499 | 18 | 1 / 1 / 4 |
| 43 | `vyo-bags-06` | Mirage Artisanal Studded Leather Everyday Sling Bag | `bags` | Handbags & Clutches | 2,899 | 18 | 1 / 1 / 4 |
| 44 | `vyo-toys-03` | Montessori Natural Birchwood Foldable Rainbow Climber Triangle | `toys` | Educational & Wooden Toys | 5,999 | 18 | 1 / 1 / 4 |
| 45 | `vyo-toys-04` | Artisan Solid Wood Tumbling & Balancing Blocks Family Game | `toys` | Board Games | 1,299 | 18 | 1 / 1 / 4 |
| 46 | `vyo-toys-05` | 3D Natural Wood Soma Spatial Logic Puzzle Cube | `toys` | Educational & Wooden Toys | 949 | 18 | 1 / 1 / 4 |
| 47 | `vyo-stat-03` | Linen-Bound A5 Hardcover Dot-Grid Connoisseur Notebook | `stationery` | Journals & Diaries | 999 | 18 | 1 / 1 / 4 |
| 48 | `vyo-stat-04` | Hand-Painted Folk Art Wrought-Iron & Wood Desk Organizer | `stationery` | Desk Accessories | 1,199 | 18 | 1 / 1 / 4 |
| 49 | `vyo-stat-05` | Executive Multifunction Leather Folio & Ruled Journal | `stationery` | Journals & Diaries | 2,499 | 18 | 1 / 1 / 4 |
| 50 | `vyo-fit-03` | Minimalist Bare 6mm Pure Cork & Tree Rubber Asana Mat | `fitness` | Yoga & Pilates | 3,199 | 18 | 1 / 1 / 4 |
| 51 | `vyo-fit-04` | High-Density Beveled Natural Cork Yoga Brick (Pair) | `fitness` | Yoga Props | 1,599 | 18 | 1 / 1 / 4 |
| 52 | `vyo-fit-05` | Lotus Sacred Geometry Pro-Grip Cork Yoga & Meditation Mat | `fitness` | Yoga & Pilates | 2,999 | 18 | 1 / 1 / 3 |
| 53 | `vyo-essen-03` | Pampore Saffron & Cinnamon Royal Kashmiri Kehwa Infusion | `essentials` | Teas & Infusions | 1,299 | 18 | 1 / 1 / 4 |
| 54 | `vyo-essen-04` | Ashwagandha-Infused Vedic Cultured A2 Gir Cow Ghee (250g) | `essentials` | Ayurvedic Pantry & Spices | 1,450 | 18 | 1 / 1 / 4 |
| 55 | `vyo-essen-05` | Unprocessed Wild Forest Multiflora Raw Honey (500g) | `essentials` | Ayurvedic Pantry & Spices | 799 | 18 | 1 / 1 / 2 |
| 56 | `vyo-gift-03` | Arva Maya Luxury Ayurvedic Self-Care & Glow Coffret | `gifting` | Wellness & Beauty Boxes | 3,799 | 18 | 1 / 1 / 4 |
| 57 | `vyo-gift-04` | Nawab Heritage Attar & Extrait Perfume Discovery Coffret | `gifting` | Wellness & Beauty Boxes | 2,299 | 18 | 1 / 1 / 4 |
| 58 | `vyo-gift-05` | Hand-Carved Kashmiri Walnut Wood Chinar Keepsake Jewellery Box | `gifting` | Heirloom Keepsakes | 3,999 | 18 | 1 / 1 / 4 |
| 59 | `vyo-bags-07` | Calcutta Saddle Leather Cushioned 15-Inch Laptop Folio Sleeve | `bags` | Travel & Work Bags | 3,699 | 16 | 1 / 1 / 4 |
| 60 | `vyo-bags-08` | Heritage Weave Full-Grain Leather Architect Messenger Satchel | `bags` | Travel & Work Bags | 6,299 | 14 | 1 / 1 / 4 |
| 61 | `vyo-toys-06` | Channapatna Wooden Rotate & Turn Community Helpers Puzzle Duo | `toys` | Educational & Wooden Toys | 1,149 | 22 | 1 / 1 / 4 |
| 62 | `vyo-toys-07` | Modular Solid Birchwood Indoor Swedish Wall Play Gym | `toys` | Educational & Wooden Toys | 10,999 | 9 | 1 / 1 / 3 |
| 63 | `vyo-toys-08` | Prehistoric Valley 48-Piece Illustrated Jumbo Floor Puzzle | `toys` | Board Games | 849 | 25 | 1 / 1 / 4 |
| 64 | `vyo-stat-06` | Bloom Botanical Gold-Foiled Hardcover Ruled Journal | `stationery` | Journals & Diaries | 799 | 24 | 1 / 1 / 4 |
| 65 | `vyo-stat-07` | Serene Sage Mindful Gratitude & Daily Planner Notebook | `stationery` | Journals & Diaries | 849 | 20 | 1 / 1 / 4 |
| 66 | `vyo-stat-08` | Wanderlust Illustrated Linen-Spine Travelogue & Sketchbook | `stationery` | Journals & Diaries | 999 | 19 | 1 / 1 / 4 |
| 67 | `vyo-fit-06` | Handwoven Organic GOTS Cotton Restorative Savasana Yoga Blanket | `fitness` | Yoga Props | 2,399 | 17 | 1 / 1 / 4 |
| 68 | `vyo-fit-07` | Crescent Pleated Buckwheat-Hull Zafu Dhyana Meditation Cushion | `fitness` | Yoga Props | 2,699 | 15 | 1 / 1 / 4 |
| 69 | `vyo-fit-08` | Raw Flax Linen Rectangular Pranayama & Restorative Yoga Bolster | `fitness` | Yoga Props | 2,999 | 14 | 1 / 1 / 4 |
| 70 | `vyo-essen-06` | Stone-Ground Heirloom Khapli Emmer Wheat Wholegrain Flour (2 kg) | `essentials` | Ayurvedic Pantry & Spices | 649 | 32 | 1 / 1 / 4 |
| 71 | `vyo-essen-07` | Wood-Pressed Lakdi-Ghani Black Mustard Kachi Ghani Oil (1 Litre) | `essentials` | Ayurvedic Pantry & Spices | 549 | 26 | 1 / 1 / 4 |
| 72 | `vyo-essen-08` | GI-Tagged Buddha's Gift Aromatic Kalanamak Heirloom Rice (2 kg) | `essentials` | Ayurvedic Pantry & Spices | 799 | 21 | 1 / 1 / 2 |
| 73 | `vyo-gift-06` | Utsav Gold-Foiled Luxe Home Sanctuary & Diffuser Gift Trunk | `gifting` | Festive & Wedding Hampers | 3,199 | 20 | 1 / 1 / 4 |
| 74 | `vyo-gift-07` | Shubh Aarambh Festive Candle & Aromatic Bath Indulgence Hamper | `gifting` | Festive & Wedding Hampers | 2,099 | 28 | 1 / 1 / 4 |
| 75 | `vyo-gift-08` | Madurai Jasmine & Sakura Blossom Home Ritual Gift Coffret | `gifting` | Wellness & Beauty Boxes | 2,699 | 21 | 1 / 1 / 4 |
| 76 | `vyo-men-04` | Terracotta Lightweight Men's Bomber Jacket | `fashion` | Men's Jackets | 3,799 | 16 | 1 / 5 / 1 |
| 77 | `vyo-men-05` | Crimson Court Low-Top Performance Sneakers | `footwear` | Men's Footwear | 4,499 | 18 | 1 / 5 / 1 |
| 78 | `vyo-men-06` | Heritage Chronograph Leather-Strap Watch | `fashion` | Men's Accessories | 3,299 | 14 | 1 / 0 / 1 |
| 79 | `vyo-men-07` | Men's Tailored Slim-Fit Black Trousers | `fashion` | Men's Trousers | 2,399 | 18 | 1 / 5 / 1 |

---

## 3. All 33 ID-Collision / Metadata Mismatches + 2 Legacy-Only IDs

- **32 mismatches** differ in `discountPrice` (plus identity/variants/images/description).
- **1 mismatch (`vyo-gift-01`)** shares `discountPrice: ₹4,499` but differs in `originalPrice` (`₹6,999` vs `₹6,500`), name, subcategory, SKU, description, color/size/image counts.
- **Image-match breakdown of the 33 overlapping IDs:**
  - **16 remapped ID collisions** (the live prod primary image matches a *different* product ID in `INITIAL_PRODUCTS`).
  - **14 self-image matches** (same primary image as the same ID in `INITIAL_PRODUCTS`, differing names/SKUs/prices/descriptions/variants).
  - **3 no-image-match collisions** (`vyo-fash-01`, `vyo-men-01`, `vyo-fit-02`).

| # | ID | Prod SKU | Prod Name vs. `INITIAL_PRODUCTS` Name | Prod Price / MRP (₹) | Init Price / MRP (₹) | Stock (P/I) | C/S/Img (P vs. I) | Image Match (`sameImageAsInitId`) | Diff Fields |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `vyo-fash-02` | `VY-FASH-02` | **P:** Chanderi Tissue Gold-Border Kurta Set<br>**I:** Gulabi Rose Petal Banarasi Organza Lehenga | 5,499 / 8,990 | 29,500 / 42,000 | 26 / 8 | 2/5/4 vs 2/5/4 | **Remapped → `vyo-fash-09`** | name, subCategory, discountPrice, originalPrice, sku, primaryImage, description |
| 2 | `vyo-men-01` | `VY-MEN-01` | **P:** Rajputana Raw Silk Hand-Embroidered Sherwani<br>**I:** Everyday Heavyweight Crew-Neck Cotton T-Shirt | 17,999 / 26,500 | 1,299 / 1,999 | 15 / 30 | 2/4/3 vs 1/5/1 | **None (`null`)** | name, subCategory, discountPrice, originalPrice, sku, primaryImage, colorsCount, sizesCount, imagesCount, description |
| 3 | `vyo-men-02` | `VY-MEN-02` | **P:** Jodhpur Bandhgala Jacquard Nehru Jacket<br>**I:** Heritage Fit Cotton Formal Button-Down Shirt | 7,499 / 11,500 | 1,899 / 2,799 | 22 / 24 | 2/4/2 vs 1/5/1 | **Remapped → `vyo-fash-12`** | name, subCategory, discountPrice, originalPrice, sku, primaryImage, colorsCount, sizesCount, imagesCount, description |
| 4 | `vyo-men-03` | `VY-MEN-03` | **P:** Lucknowi Chikankari Mulberry Silk Kurta Set<br>**I:** Three-Wash Straight-Fit Denim Jeans | 5,299 / 8,200 | 2,999 / 4,299 | 24 / 20 | 1/4/4 vs 1/5/1 | **Remapped → `vyo-fash-05`** | name, subCategory, discountPrice, originalPrice, sku, primaryImage, sizesCount, imagesCount, description |
| 5 | `vyo-jewel-02` | `VY-JEWEL-02` | **P:** Hyderabadi Nizami Baroque Pearl Jhumkas<br>**I:** Temple Arch Lakshmi Navratna Kadas (Pair) | 3,999 / 6,800 | 4,299 / 7,200 | 31 / 18 | 1/1/3 vs 1/3/4 | **Remapped → `vyo-jewel-03`** | name, subCategory, discountPrice, originalPrice, sku, primaryImage, sizesCount, imagesCount, description |
| 6 | `vyo-jewel-03` | `VY-JEWEL-03` | **P:** Navratna 925 Silver Royal Kada<br>**I:** Nizam Jhumka Earrings with Baroque Pearl Drops | 8,999 / 12,900 | 3,199 / 5,500 | 19 / 34 | 1/3/4 vs 1/1/3 | **Remapped → `vyo-jewel-02`** | name, subCategory, discountPrice, originalPrice, sku, primaryImage, sizesCount, imagesCount, description |
| 7 | `vyo-beauty-02` | `VY-BEAUTY-02` | **P:** Kannauj Aged Assam Oudh Extrait de Parfum<br>**I:** Kannauj Rose Water & Sandalwood Mist (200ml) | 3,899 / 5,400 | 899 / 1,499 | 34 / 60 | 0/2/4 vs 1/1/4 | **Remapped → `vyo-beauty-03`** | name, subCategory, discountPrice, originalPrice, sku, primaryImage, colorsCount, sizesCount, description |
| 8 | `vyo-elec-02` | `VY-ELEC-02` | **P:** ChronoHeritage AMOLED Leather Smartwatch<br>**I:** Kashmiri Walnut Wood Wireless MagSafe Charging Pad | 7,799 / 12,999 | 2,490 / 3,800 | 29 / 27 | 2/1/4 vs 1/2/2 | **Remapped → `vyo-elec-04`** | name, subCategory, discountPrice, originalPrice, sku, primaryImage, colorsCount, sizesCount, imagesCount, description |
| 9 | `vyo-elec-03` | `VY-ELEC-03` | **P:** Raaga Hybrid ANC Over-Ear Headphones<br>**I:** ZenVibe Active Noise Cancelling Wireless Earbuds | 6,999 / 10,999 | 2,999 / 4,999 | 25 / 44 | 1/1/2 vs 2/1/4 | **Remapped → `vyo-elec-06`** | name, subCategory, discountPrice, originalPrice, sku, primaryImage, colorsCount, imagesCount, description |
| 10 | `vyo-home-02` | `VY-HOME-02` | **P:** Sanganer Block-Printed Mulmul Cotton Dohar<br>**I:** Jaipuri Hand-Block Printed Cotton Mulmul Dohar Set | 2,999 / 4,800 | 2,199 / 3,600 | 35 / 33 | 2/2/4 vs 2/2/4 | Self (`vyo-home-02`) | name, subCategory, discountPrice, originalPrice, sku, description |
| 11 | `vyo-home-03` | `VY-HOME-03` | **P:** Saharanpur Carved Sheesham Ambient Lamp<br>**I:** Sheesham Wood Jali-Carved Aromatherapy Diffuser Lamp | 3,799 / 5,900 | 1,750 / 2,800 | 19 / 40 | 1/1/2 vs 1/1/4 | Self (`vyo-home-03`) | name, subCategory, discountPrice, originalPrice, sku, imagesCount, description |
| 12 | `vyo-foot-02` | `VY-FOOT-02` | **P:** Jodhpur Hand-Sewn Tan Leather Mojaris<br>**I:** Kolhapuri Braided Strappy Block Heel Sandals | 3,299 / 4,999 | 2,899 / 4,500 | 28 / 19 | 1/5/4 vs 2/5/4 | **Remapped → `vyo-foot-01`** | name, subCategory, discountPrice, originalPrice, sku, primaryImage, colorsCount, description |
| 13 | `vyo-foot-03` | `VY-FOOT-03` | **P:** Zari Champagne Metallic Block Heels<br>**I:** Mirza Royal Embroidered Velvet Juttis for Women | 3,499 / 5,200 | 1,999 / 3,200 | 22 / 28 | 1/5/2 vs 2/6/4 | **Remapped → `vyo-foot-06`** | name, subCategory, discountPrice, originalPrice, sku, primaryImage, colorsCount, sizesCount, imagesCount, description |
| 14 | `vyo-bags-02` | `VY-BAGS-02` | **P:** Begum Zardozi Velvet Bridal Potli<br>**I:** Handcrafted Zari & Pearl Bridal Potli Bag | 2,499 / 3,800 | 1,599 / 2,800 | 36 / 38 | 2/1/4 vs 2/1/4 | Self (`vyo-bags-02`) | name, subCategory, discountPrice, originalPrice, sku, description |
| 15 | `vyo-bags-01` | `VY-BAGS-01` | **P:** Royal Bengal Leather Duffle Bag<br>**I:** Royal Bengal Hand-Burnished Leather Duffle Bag | 9,499 / 14,500 | 7,999 / 12,500 | 18 / 16 | 2/1/4 vs 2/1/4 | Self (`vyo-bags-01`) | name, subCategory, discountPrice, originalPrice, sku, description |
| 16 | `vyo-bags-03` | `VY-BAGS-03` | **P:** Jaipur Canvas & Saddle Leather Work Tote<br>**I:** Twilight Hand-Weave Full-Grain Leather Crossbody Bag | 4,499 / 6,900 | 4,999 / 7,800 | 24 / 18 | 1/1/2 vs 1/1/4 | **Remapped → `vyo-bags-08`** | name, subCategory, discountPrice, originalPrice, sku, primaryImage, imagesCount, description |
| 17 | `vyo-toys-01` | `VY-TOYS-01` | **P:** Channapatna Vegetable-Dyed Rainbow Stacker<br>**I:** Channapatna Non-Toxic Lacquered Wooden Stacking Toy Set | 1,299 / 1,899 | 1,199 / 1,800 | 42 / 40 | 0/1/2 vs 1/1/4 | Self (`vyo-toys-01`) | name, subCategory, discountPrice, originalPrice, sku, colorsCount, imagesCount, description |
| 18 | `vyo-toys-02` | `VY-TOYS-02` | **P:** Amritsar Weighted Sheesham & Boxwood Chess Set<br>**I:** Hand-Carved Solid Sheesham & Boxwood Heritage Chess Set | 4,399 / 6,499 | 2,899 / 4,500 | 17 / 18 | 0/1/2 vs 1/1/4 | Self (`vyo-toys-02`) | name, discountPrice, originalPrice, sku, colorsCount, imagesCount, description |
| 19 | `vyo-stat-01` | `VY-STAT-01` | **P:** Sanganer Hand-Bound Khadi Cotton Journal<br>**I:** Hand-Bound Leather Grimoire Journal with Deckle Edge Khadi Paper | 949 / 1,499 | 1,299 / 1,999 | 55 / 35 | 2/1/2 vs 1/1/4 | Self (`vyo-stat-01`) | name, subCategory, discountPrice, originalPrice, sku, colorsCount, imagesCount, description |
| 20 | `vyo-stat-02` | `VY-STAT-02` | **P:** Solid Brass Atelier Fountain Pen & Ink Set<br>**I:** Saddle-Stitched Tan Leather Pocket Field Journal (Set of 2) | 2,699 / 3,900 | 1,499 / 2,200 | 30 / 18 | 0/1/2 vs 1/1/4 | **Remapped → `vyo-stat-04`** | name, subCategory, discountPrice, originalPrice, sku, primaryImage, colorsCount, imagesCount, description |
| 21 | `vyo-fit-02` | `VY-FIT-02` | **P:** Hammered Pure Tamba Copper Hydration Flask (1L)<br>**I:** Botanical Meadow 6mm Extra-Thick Organic Cork Yoga Mat | 1,299 / 1,999 | 3,499 / 5,200 | 52 / 18 | 0/1/1 vs 1/1/4 | **None (`null`)** | name, subCategory, discountPrice, originalPrice, sku, primaryImage, colorsCount, imagesCount, description |
| 22 | `vyo-gift-02` | `VY-GIFT-02` | **P:** Serene Sanctuary Spa & Botanical Gift Box<br>**I:** Sukoon Brass Filter-Coffee Dabara & Artisanal Dry Fruit Hamper | 2,599 / 3,999 | 3,299 / 4,800 | 31 / 18 | 0/1/2 vs 1/1/2 | **Remapped → `vyo-gift-03`** | name, subCategory, discountPrice, originalPrice, sku, primaryImage, colorsCount, description |
| 23 | `vyo-beauty-01` | `VY-BEAUTY-01` | **P:** 24K Swarna Kumkumadi Night Elixir<br>**I:** Kumkumadi Tailam Miraculous Saffron Glow Elixir (30ml) | 2,499 / 3,600 | 2,299 / 3,200 | 4 / 45 | 0/2/4 vs 1/2/4 | Self (`vyo-beauty-01`) | name, subCategory, discountPrice, originalPrice, sku, colorsCount, description |
| 24 | `vyo-elec-01` | `VY-ELEC-01` | **P:** Malhar Teak & Brass Bluetooth Speaker<br>**I:** Acoustic Soul Teak Wood Retro Bluetooth Speaker | 11,499 / 16,999 | 9,999 / 14,999 | 3 / 11 | 2/1/4 vs 2/2/4 | Self (`vyo-elec-01`) | name, subCategory, discountPrice, originalPrice, sku, sizesCount, description |
| 25 | `vyo-fit-01` | `VY-FIT-01` | **P:** Rishikesh Organic Cork & Natural Rubber Yoga Mat<br>**I:** Sacred Alignment Organic Cork & Natural Rubber Yoga Mat | 2,999 / 4,500 | 2,699 / 4,200 | **0** / 24 | 0/1/2 vs 1/1/4 | Self (`vyo-fit-01`) | name, subCategory, discountPrice, originalPrice, sku, colorsCount, imagesCount, description |
| 26 | `vyo-fash-01` | `VY-FASH-01` | **P:** Kanjivaram Zari Crimson Bridal Saree<br>**I:** Varanasi Raw Silk Zari Embroidered Sherwani Set | 18,499 / 28,900 | 19,999 / 28,999 | 18 / 14 | 2/1/3 vs 3/5/4 | **None (`null`)** | name, subCategory, discountPrice, originalPrice, sku, primaryImage, colorsCount, sizesCount, imagesCount, description |
| 27 | `vyo-jewel-01` | `VY-JEWEL-01` | **P:** Maharani Uncut Polki Emerald Choker<br>**I:** Padmavati Royal Polki & Zambian Emerald Choker Set | 15,999 / 24,999 | 11,999 / 18,500 | 16 / 12 | 2/1/4 vs 2/1/4 | Self (`vyo-jewel-01`) | name, subCategory, discountPrice, originalPrice, sku, description |
| 28 | `vyo-foot-01` | `VY-FOOT-01` | **P:** Zardozi Crimson Bridal Velvet Juttis<br>**I:** Jharokha Zardozi Handcrafted Leather Mojaris | 2,899 / 4,499 | 2,499 / 3,999 | 5 / 24 | 2/5/4 vs 2/6/4 | **Remapped → `vyo-foot-03`** | name, subCategory, discountPrice, originalPrice, sku, primaryImage, sizesCount, description |
| 29 | `vyo-gift-01` | `VY-GIFT-01` | **P:** The Royal Heritage Festive Keepsake Trunk<br>**I:** The Royal Shahi Festive Gift Box with Brass Keepsake Trunk | **4,499** / 6,999 | **4,499** / 6,500 | 27 / 25 | 0/1/2 vs 1/2/4 | Self (`vyo-gift-01`) | name, subCategory, originalPrice, sku, colorsCount, sizesCount, imagesCount, description *(same `discountPrice`)* |
| 30 | `vyo-fash-07` | `VY-FASH-07` | **P:** Kashi Pure Katan Silk Banarasi Saree<br>**I:** Kashi Pure Katan Silk Zari Shikaargah Banarasi Saree | 15,999 / 24,500 | 23,999 / 34,500 | 13 / 9 | 1/1/4 vs 2/1/4 | Self (`vyo-fash-07`) | name, subCategory, discountPrice, originalPrice, sku, colorsCount, description |
| 31 | `vyo-fash-03` | `VY-FASH-03` | **P:** Jaipur Zardozi Organza Bridal Lehenga<br>**I:** Chanderi Silk Flared Anarkali with Zari Yoke | 31,999 / 44,000 | 4,999 / 8,999 | 8 / 28 | 1/4/4 vs 3/6/4 | **Remapped → `vyo-fash-02`** | name, subCategory, discountPrice, originalPrice, sku, primaryImage, colorsCount, sizesCount, description |
| 32 | `vyo-beauty-03` | `VY-BEAUTY-03` | **P:** Pushkar Damask Rose & Vetiver Facial Mist<br>**I:** Royal Oudh & Amber Extrait de Parfum (50ml) | 999 / 1,450 | 3,890 / 5,800 | 63 / 15 | 0/2/4 vs 1/1/4 | **Remapped → `vyo-beauty-02`** | name, subCategory, discountPrice, originalPrice, sku, primaryImage, colorsCount, sizesCount, description |
| 33 | `vyo-home-01` | `VY-HOME-01` | **P:** Moradabad Hand-Hammered Brass Urli<br>**I:** Moradabad Hand-Hammered Brass Urli with Floral Engravings | 4,199 / 6,499 | 3,499 / 5,500 | 28 / 21 | 1/2/4 vs 1/3/4 | Self (`vyo-home-01`) | name, subCategory, discountPrice, originalPrice, sku, sizesCount, description |

### 2 Legacy-Only Production IDs (Must Be Preserved)

| ID | SKU | Name | Category | Subcategory | Price / MRP (₹) | Stock | Colors / Sizes / Imgs |
| --- | --- | --- | --- | --- | --- | ---: | --- |
| `vyo-ess-01` | `VY-ESS-01` | A2 Gir Cow Bilona Ashwagandha Cultured Ghee | `essentials` | A2 Ghee & Elixirs | 1,599 / 2,299 | 44 | 0 / 1 / 2 |
| `vyo-ess-02` | `VY-ESS-02` | Pampore GI-Tagged Grade-A1 Mongra Saffron | `essentials` | Spices & Saffron | 1,299 / 1,850 | 60 | 0 / 2 / 2 |

*(Note: `INITIAL_PRODUCTS` uses `vyo-essen-01` and `vyo-essen-02` rather than `vyo-ess-01`/`vyo-ess-02`.)*

---

## 4. Database Backup, Foreign-Key References & Rollback Status

### Backup Status: **`NOT VERIFIED` — DEPLOYMENT BLOCKER**
- `docs/phase99/BACKUP_RESTORE_REPORT.md` explicitly states:
  > **Status:** `NOT VERIFIED` (requires live PostgreSQL 16 staging database).
- No live production PostgreSQL snapshot ID, backup timestamp, or verified RPO/RTO is accessible from this environment (no Render/Neon/PostgreSQL credentials present).

### Foreign-Key / Reference Surfaces in `server.ts`
Deleting or overwriting any of the **35** existing production product IDs risks breaking customer records across:
- `cart_items.product_id` (joined directly with `products.id` in `server.ts:1337, 6636, 7469`)
- `product_reviews.product_id` (left-joined with `products.id` in `server.ts:6206, 6215, 6300`)
- `inventory_logs.product_id` (`server.ts:6021`)
- `orders.data_json` (`items[].productId` historical order snapshots)
- `wishlists` and `return_items` referencing product IDs

**Live Customer/Order Reference Status:** **`UNVERIFIED` (BLOCKER)** — Direct read-only SQL counts against live production PostgreSQL could not be run without admin credentials or a PostgreSQL connection string.

### Required Restore & Rollback Procedure (Before Any Future Write)
1. Take an explicit PostgreSQL snapshot/branch (provider snapshot or `pg_dump --format=custom --no-owner --no-privileges`).
2. Record snapshot ID, checksum, and UTC timestamp.
3. Verify restore by loading the snapshot into an **isolated recovery database** — never overwrite staging or production.
4. Capture baseline row counts across `products`, `cart_items`, `wishlists`, `orders`, `product_reviews`, `inventory_logs`, and `return_items`.
5. Keep the pre-migration snapshot active until post-migration smoke tests, checkout idempotency checks, and catalogue integrity audits pass.
6. If any assertion fails, roll back immediately by restoring the snapshot or running an inverse insert-only cleanup restricted to newly added row IDs recorded in the migration manifest.

---

## 5. Proposed Safe, Non-Destructive, Idempotent Migration Plan *(NOT EXECUTED)*

**Strategy 1 — Additive Preservation-First Reconciliation (Recommended):**

Existing repository scripts available for controlled execution once approved:
- `scripts/db-health.ts` (read-only health check)
- `scripts/db-init.ts` (guarded schema initialization)
- `scripts/sync-historical-catalog-stage3.ts` (historical catalog sync helper)
- `scripts/migrate-sqlite-to-postgres.ts` (SQLite → PostgreSQL migration script — review carefully so it does not overwrite existing rows)
- `scripts/validate-pre-activation.ts` & `scripts/validate-stage4-batches.ts` (pre-activation checks)

### Proposed Execution Steps (Only After All Approvals & Backup Verification)
1. **Freeze & Snapshot:** Verify live PostgreSQL snapshot + record baseline table counts + export all 35 existing `products` rows and FK reference counts (`cart_items`, `product_reviews`, `inventory_logs`, `orders`, `wishlists`, `return_items`).
2. **Staging Dry-Run First:** Restore the production snapshot into an isolated staging PostgreSQL 16 database. Run all reconciliation SQL/scripts there first.
3. **Preserve All 35 Existing Production IDs Untouched:**
   - Do **NOT** delete `vyo-ess-01` or `vyo-ess-02`.
   - Do **NOT** overwrite any of the 33 colliding IDs (especially the 16 remapped IDs and 3 no-image-match IDs) until owner approves SKU-by-SKU canonical mapping, price authority, and whether legacy rows are archived as `is_active = false` or preserved with historical IDs.
4. **Insert Only Missing Non-Colliding Products (Idempotent `ON CONFLICT (id) DO NOTHING`):**
   - Insert the **79 missing `INITIAL_PRODUCTS` IDs** using `INSERT ... ON CONFLICT (id) DO NOTHING` so zero existing rows are modified.
   - Expected count check before owner decides on the 6 expansion items: `35` (existing preserved) + `79` (missing `INITIAL_PRODUCTS` added) = **`114` rows** (112 `INITIAL_PRODUCTS` IDs + 2 legacy-only `vyo-ess-01`/`vyo-ess-02`).
   - Only if the owner explicitly approves seeding `VERIFIED_EXPANSION_PRODUCTS`, insert the **6** `vyo-exp-*` IDs (`ON CONFLICT (id) DO NOTHING`) → **`120` rows** (118 canonical unique + 2 legacy-only).
5. **Reconcile the 33 Colliding IDs Under Separate Owner Sign-Off:**
   - For each of the 33 rows (32 price diffs + `vyo-gift-01` MRP diff), owner selects whether to keep live prod metadata/pricing, migrate to `INITIAL_PRODUCTS` values, or keep historical record inactive and introduce a fresh canonical ID to preserve order/review history.
   - Review `vyo-fit-01` stock (`0` in live prod vs `24` in source) explicitly before changing inventory.
6. **Post-Migration Assertions:**
   - `COUNT(DISTINCT id)` matches expected target (`114` or `120`).
   - Zero duplicate SKUs, zero orphaned `cart_items`/`product_reviews`/`inventory_logs`/`orders` references.
   - All 35 pre-existing product rows byte-verified against pre-migration backup for preserved fields.
   - Zero unintended price changes.
   - Full storefront + PDP + cart + checkout read/write smoke test on staging before scheduling production window.

---

## 6. `demoMode: true` Investigation & Razorpay LIVE Blocking Rationale

### Exact Source of `demoMode: true`
- **`render.yaml:28–29`** explicitly sets `VYORA_DEMO_MODE: "1"` (alongside `VYORA_AUTO_SEED_DEMO: "0"` on lines 30–31 and `RAZORPAY_MODE: "test"` on lines 51–52).

### Exact Enforcement in `server.ts`
- **`server.ts:261`:** `const demoModeEnabled = environmentValue('VYORA_DEMO_MODE') === '1';`
- **`server.ts:238`:** Also references `VYORA_DEMO_MODE === '1'` in mode checks.
- **`server.ts:317–318`:** Hard startup guard blocking live payments when demo mode is on:
  ```ts
  if (demoModeEnabled && razorpayMode === 'live') {
    throw new Error('VYORA_DEMO_MODE=1 cannot be enabled when RAZORPAY_MODE=live. Simulated demo mode must never run alongside live payments.');
  }
  ```
- **`server.ts:6065, 6078`:** Exposes `demoMode: demoModeEnabled` in `/api/health`.
- **`server.ts:812, 6517, 7157–7202, 7975, 8820, 8967, 13396, 13458`:** Controls simulated payment bypasses, demo OTP handling, SMTP bypass rules for seeded demo accounts, and empty-DB demo seeding (the auto-seed branch on line `13458` is inactive because `VYORA_AUTO_SEED_DEMO="0"`).

### Why `RAZORPAY_MODE=live` Is Currently Blocked
1. `render.yaml` declares `VYORA_DEMO_MODE: "1"`, which **throws a fatal startup error** if `RAZORPAY_MODE=live` is set.
2. `render.yaml` also declares `RAZORPAY_MODE: "test"`.
3. `server.ts:855` requires `RAZORPAY_KEY_ID` to begin with `rzp_live_` when `RAZORPAY_MODE=live`.
4. Live mode must not be enabled until: (a) catalogue reconciliation is complete, (b) verified PG backup exists, (c) `VYORA_DEMO_MODE=0`, (d) `RAZORPAY_MODE=live` + valid `rzp_live_*` key ID/secret/webhook secret are configured in Render, and (e) live transactional email delivery (Brevo/Resend/SMTP) is verified.

---

## 7. Integrations Status (Razorpay, Brevo, WhatsApp)

| Integration | Status | Verified Facts |
| --- | --- | --- |
| **Razorpay** | **TEST / DEMO ONLY (LIVE BLOCKED)** | `render.yaml` sets `RAZORPAY_MODE: "test"` and `VYORA_DEMO_MODE: "1"`. Keys (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) are `sync: false` dashboard secrets — presence/values cannot be inspected from this environment. |
| **Brevo HTTPS API** | **CODE VERIFIED / PROD CONFIG UNVERIFIED** | `src/lib/email-provider.ts:510,599` uses `POST https://api.brevo.com/v3/smtp/email` over port 443. `render.yaml:19–25` documents optional `BREVO_API_KEY`, `BREVO_FROM`, `EMAIL_PROVIDER`, and `NOTIFICATION_WORKER_ENABLED=false` default. Actual Render env configuration and deliverability cannot be verified without dashboard access. |
| **WhatsApp Click-to-Chat** | **PRESERVED & EMBEDDED** | `render.yaml:60–61` sets `VITE_WHATSAPP_BUSINESS_NUMBER: "917507559161"`. Live JS bundle `/assets/index-CD52bErC.js` embeds both `917507559161` and default message `"Hello VYORA, I need help with my order."`. No WhatsApp Cloud API secrets were changed or exposed. |

---

## 8. GitHub `main` vs. Live Render Bundle vs. Local Completed Source

- **GitHub `main` HEAD:** `122ffbf372518a4efc915e4e4708776f8f0a38a8` (`2027-01-02T04:04:38Z`, *"feat(ui): add AnimatedNumber component to metrics and counters"*).
- **Live Render JS Bundle:** `/assets/index-CD52bErC.js` (differs from local build `dist/assets/index-D-qrwuVm.js`; Render does not publicly expose the deployed commit SHA).
- **7 Local-Only Modified Files (Phase 31/32 — NOT pushed to GitHub `main` or deployed to Render):**

| # | File | Preservation-Safe Change Summary |
| ---: | --- | --- |
| 1 | `src/components/home/HeroCarousel.tsx` | Removed `AnimatePresence mode="wait"` blank Slide 2 gap and hidden `clipPath`. |
| 2 | `src/components/common/ProductCarousel.tsx` | Prevented native image drag; added horizontal-only drag threshold and `touch-action` fix. |
| 3 | `src/components/home/HorizontalEditorialShowcase.tsx` | Same horizontal drag/touch fix as `ProductCarousel`. |
| 4 | `src/components/home/CategoryStrip.tsx` | Deepened scrim + focal positioning for 5 wide `1376×768` hero category tiles. |
| 5 | `src/components/common/WhatsAppFloatButton.tsx` | Mobile PDP horizontal row positioning & dialog right alignment; **number, URL, and message preserved verbatim**. |
| 6 | `src/components/common/ShoppingAssistant.tsx` | Mobile PDP horizontal row alignment beside WhatsApp button. |
| 7 | `src/components/pdp/ProductMedia3DViewer.tsx` | Mobile-only `max-h-[min(420px,48svh)]` frame cap so `Inspect`/`Zoom` clear sticky bar and floating controls. |

*(Local verification from Phases 31–33: `tsc --noEmit` PASS, `vite build` PASS, `36/36` local `node --test` suites PASS, zero app source modifications made during Phase 35.)*

---

## 9. Exact Deployment Blockers

1. **No Verified Live PostgreSQL Backup/Snapshot (`NOT VERIFIED`):** `docs/phase99/BACKUP_RESTORE_REPORT.md` confirms no verified PostgreSQL 16 backup/restore drill exists yet.
2. **Severe Production Catalogue Drift (`35` live vs. `112` `INITIAL_PRODUCTS` / `118` combined):** `79` original IDs missing, `33` ID collisions (`32` price diffs + `vyo-gift-01` MRP/identity diff, `16` remapped images, `3` no-match images), `2` legacy-only IDs (`vyo-ess-01`, `vyo-ess-02`), and `vyo-fit-01` out of stock (`0`).
3. **Unverified Live FK Reference Counts:** Cannot inspect live `cart_items`, `product_reviews`, `inventory_logs`, `orders`, `wishlists`, or `return_items` references to the 35 existing products without DB/admin access.
4. **`VYORA_DEMO_MODE=1` Active in Production (`render.yaml:28`):** Blocks `RAZORPAY_MODE=live` via fatal startup guard (`server.ts:317–318`).
5. **Unverified Production Secrets & Config:** Render deployed commit SHA, `RAZORPAY_KEY_ID`/`SECRET`/`WEBHOOK_SECRET`, `BREVO_API_KEY`/`BREVO_FROM`, and `NOTIFICATION_WORKER_ENABLED` are not inspectable from this environment.
6. **Local Phase 31/32 Fixes Not Yet Pushed:** All 7 verified UI/mobile UX fixes differ from GitHub `main` HEAD (`122ffbf372`) and are not live on Render.

---

## 10. Required Owner Approvals Before Any Execution

Explicit written owner approval is required for **each** decision below before any DB write, env change, git push, or deployment:

- [ ] **Approval 1 — Backup Verification:** Confirm live PostgreSQL snapshot/branch ID + UTC timestamp and approve staging dry-run restore test.
- [ ] **Approval 2 — FK Inspection:** Provide read-only staging/production FK counts for `cart_items`, `product_reviews`, `inventory_logs`, `orders`, `wishlists`, and `return_items` referencing the 35 live product IDs.
- [ ] **Approval 3 — Additive Insert of 79 Missing IDs:** Approve Strategy 1 (`ON CONFLICT (id) DO NOTHING`) to insert the 79 missing `INITIAL_PRODUCTS` IDs while preserving all 35 existing rows.
- [ ] **Approval 4 — Resolution of 33 Colliding IDs & 2 Legacy-Only IDs:** Approve SKU-by-SKU canonical mapping, price authority, image mapping, and stock update for `vyo-fit-01` (`0` vs `24`). Confirm whether `vyo-ess-01` and `vyo-ess-02` stay active or are archived (`is_active = false`).
- [ ] **Approval 5 — 6 Expansion Products (`VERIFIED_EXPANSION_PRODUCTS`):** Approve or defer seeding the 6 `vyo-exp-*` products (`114` vs `120` total DB rows).
- [ ] **Approval 6 — Push & Deploy Phase 31/32 Fixes:** Approve committing/pushing the 7 local-only verified files to GitHub `main` and triggering a controlled Render redeploy.
- [ ] **Approval 7 — Live Payments & Email Activation:** Separately approve flipping `VYORA_DEMO_MODE=0`, `RAZORPAY_MODE=live` (with `rzp_live_*` credentials), verifying Brevo HTTPS email delivery, and enabling `NOTIFICATION_WORKER_ENABLED`.
- [ ] **Approval 8 — Deferred Content Items (from Phase 32):**
  - Authentic adult Wine Burgundy sherwani replacement photograph for `vyo-fash-01` (preserved as-is because no unused genuine adult photo exists).
  - Marketing statistics verification/alignment (`180+` Craft & Design Guilds vs `140+` master weaver clusters vs `48,000+` claims).
