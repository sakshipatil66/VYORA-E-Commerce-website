# VYORA — Phase 76 Production Catalogue Image Integrity & Reconciliation Report

**STRICT READ-ONLY AUDIT — Zero DB writes · Zero live mutations · Zero image replacements · Zero activations · Zero pushes/deploys.**

## 1. Executive Summary
- **Live Production Products Audited:** **35** (Internal duplicates: **0**)
- **Historical Repository Products Audited:** **112** (Internal duplicates: **0**)
- **Distinct Historical Products Sharing ≥1 Core Image URL with Live:** **34** / 112
- **Total Shared Core URL Entries (primary + secondary + images[]):** **99**
- **Unique Image URLs Checked (HTTP HEAD/GET):** **419** — Reachable: **419** · Failed/Unreachable: **0**
- **Extended `color*` Gallery Extra Overlaps:** **68**

## 2. Overlap Classification Summary (Distinct Hist × Live Product Pairs)
- Total distinct overlapping pairs: **34**
- `INCORRECT_IMAGE_ASSIGNMENT`: **1**
- `GALLERY_CONTAMINATION`: **3**
- `SHARED_ASSET_DISTINCT_PRODUCT`: **5**
- `SAME_PRODUCT_DUPLICATE`: **25**

## 3. Deep-Dive Audit of 8 Priority Overlap Pairs

| Historical ID | Live ID | Classification | Primary Match? | Evidence & Rationale | Replacement Photography Required | Admin Action |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- |
| `vyo-stat-04` | `vyo-stat-02` | **INCORRECT_IMAGE_ASSIGNMENT** | YES | Image filename `monkey-mischiefs-hand-painted-pen-stand-in-metal-9-inch_1.jpg` literally depicts a hand-painted metal pen stand / desk organizer, matching historical `vyo-stat-04` rather than live `vyo-stat-02` (*Solid Brass Atelier Fountain Pen & Ink Set*). | Shoot/obtain separate studio assets: (1) Solid brass fountain pen + ink bottle for live `vyo-stat-02`; (2) Distinct clean studio photo of folk-art wrought-iron & wood desk organizer for historical `vyo-stat-04`. | HIGH PRIORITY — Verify live `vyo-stat-02` imagery in Admin immediately; replace live image only after vendor confirms actual fountain pen photo. |
| `vyo-hist-fit-02` | `vyo-fit-02` | **GALLERY_CONTAMINATION** | NO (gallery) | Cork yoga mat image (`scoria-botanicals-cork-yoga-mat...jpg`) appears inside the gallery of live `vyo-fit-02` (*Hammered Pure Tamba Copper Hydration Flask 1L*), which is a completely unrelated product category. | Clean cork yoga mat gallery photos (unrolled mat, close-up cork grip, rolled with strap) for historical `vyo-hist-fit-02`; copper bottle lifestyle/interior shots for live `vyo-fit-02`. | HIGH PRIORITY — Remove cork yoga mat image(s) from live `vyo-fit-02` gallery once verified copper bottle gallery replacements are uploaded. |
| `vyo-bags-08` | `vyo-bags-03` | **SHARED_ASSET_DISTINCT_PRODUCT** | YES | Historical `vyo-bags-08` (*Architect Messenger Satchel*, ₹6,299) vs live `vyo-bags-03` (*Jaipur Canvas & Saddle Leather Work Tote*, ₹4,499) share primary vendor photo (`16_fd913f53...jpg`) despite different bag silhouettes & price tiers. | Unique messenger satchel front, side gusset, flap/strap interior, and laptop fit shots distinct from live work tote. | Verify with leather supplier whether these are separate physical SKUs; keep `vyo-bags-08` inactive until unique imagery is approved. |
| `vyo-fash-05` | `vyo-men-03` | **SHARED_ASSET_DISTINCT_PRODUCT** | YES | Historical `vyo-fash-05` (*Pure Handspun Khadi Men's Festive Kurta Set*) vs live `vyo-men-03` (*Lucknowi Chikankari Mulberry Silk Kurta Set*) share `ka-1012-e101-07.jpg` despite different fabrics (khadi vs mulberry silk chikankari). | Authentic handspun khadi texture close-up, front/back full kurta & pajama silhouette, weave mark/label photo. | Confirm fabric composition & Handloom certificate before replacing image; keep inactive until verified. |
| `vyo-fash-09` | `vyo-fash-02` | **SHARED_ASSET_DISTINCT_PRODUCT** | YES | Historical `vyo-fash-09` (*Pavitra Jaipuri Bandhani Chanderi Silk Suit Set*, ₹5,799) vs live `vyo-fash-02` (*Chanderi Tissue Gold-Border Kurta Set*, ₹5,499) share `4_1880ab87...jpg` despite distinct tie-dye Bandhani vs tissue weave descriptions. | Authentic Bandhani Chanderi suit set hero, dupatta pattern close-up, neckline embroidery detail, back view. | Confirm whether live `vyo-fash-02` matches its gold tissue photo; hold `vyo-fash-09` pending dedicated Bandhani shoot. |
| `vyo-hist-fash-03` | `vyo-fash-02` | **GALLERY_CONTAMINATION** | NO (gallery) | Historical `vyo-hist-fash-03` (*Chanderi Silk Flared Anarkali with Zari Yoke*, ₹4,999) primary image (`1_de75a08f...jpg`) appears inside the secondary/gallery array of live `vyo-fash-02` (*Chanderi Tissue Gold-Border Kurta Set*, ₹5,499). | Dedicated flared Anarkali full-length spin/flare view, zari yoke close-up, dupatta drape, and hem border shot. | Verify whether `1_de75a08f...jpg` inside live `vyo-fash-02` gallery actually shows the straight kurta set or an Anarkali; remove if mismatched. |
| `vyo-hist-beauty-02` | `vyo-beauty-03` | **SHARED_ASSET_DISTINCT_PRODUCT** | YES | Historical `vyo-hist-beauty-02` (*Kannauj Rose Water & Sandalwood Mist 200ml*, ₹899) vs live `vyo-beauty-03` (*Pushkar Damask Rose & Vetiver Facial Mist*, ₹999) share `1rosewater1.jpg` despite different botanicals and regional origins. | Distinct labelled 200ml bottle front shot + rear INCI ingredients/origin/MRP/batch compliance label photo. | Check which formula `1rosewater1.jpg` depicts on the printed bottle label; do not activate duplicate formula image. |
| `vyo-hist-foot-01` | `vyo-foot-02` | **SHARED_ASSET_DISTINCT_PRODUCT** | YES | Historical `vyo-hist-foot-01` (*Jharokha Zardozi Handcrafted Leather Mojaris*, ₹2,499) vs live `vyo-foot-02` (*Jodhpur Hand-Sewn Tan Leather Mojaris*, ₹3,299) share `dsc_9710.jpg` despite Zardozi embroidery vs plain hand-sewn leather styling. | Close-up embroidered Zardozi vamp view, 3/4 angle, side heel profile, cushioned footbed, sole grip shot. | Verify live `vyo-foot-02` matches `dsc_9710.jpg` accurately; hold `vyo-hist-foot-01` for unique mojari photography. |

## 4. Product-Wise Replacement Photography Checklist (Priority + Gallery Overlaps)

| # | Hist ID | Product Name | Category | Classification | Status |
| :---: | :--- | :--- | :--- | :--- | :---: |
| 1 | `vyo-fash-05` | Pure Handspun Khadi Men's Festive Kurta Set | fashion | **SHARED_ASSET_DISTINCT_PRODUCT** | PENDING — See §3 |
| 2 | `vyo-fash-09` | Pavitra Jaipuri Bandhani Chanderi Silk Suit Set | fashion | **SHARED_ASSET_DISTINCT_PRODUCT** | PENDING — See §3 |
| 3 | `vyo-stat-04` | Hand-Painted Folk Art Wrought-Iron & Wood Desk Organizer | stationery | **INCORRECT_IMAGE_ASSIGNMENT** | PENDING — See §3 |
| 4 | `vyo-essen-04` | Ashwagandha-Infused Vedic Cultured A2 Gir Cow Ghee (250g) | essentials | **GALLERY_CONTAMINATION** | PENDING — Unique photo required |
| 5 | `vyo-bags-08` | Heritage Weave Full-Grain Leather Architect Messenger Satchel | bags | **SHARED_ASSET_DISTINCT_PRODUCT** | PENDING — See §3 |
| 6 | `vyo-hist-fash-03` | Chanderi Silk Flared Anarkali with Zari Yoke | fashion | **GALLERY_CONTAMINATION** | PENDING — See §3 |
| 7 | `vyo-hist-beauty-02` | Kannauj Rose Water & Sandalwood Mist (200ml) | beauty | **SHARED_ASSET_DISTINCT_PRODUCT** | PENDING — See §3 |
| 8 | `vyo-hist-foot-01` | Jharokha Zardozi Handcrafted Leather Mojaris | footwear | **SHARED_ASSET_DISTINCT_PRODUCT** | PENDING — See §3 |
| 9 | `vyo-hist-fit-02` | Botanical Meadow 6mm Extra-Thick Organic Cork Yoga Mat | fitness | **GALLERY_CONTAMINATION** | PENDING — See §3 |

## 5. Broken / Unreachable Image URLs

All checked unique image URLs returned HTTP 2xx OK.

## 6. Internal Duplicates

- **Inside Live 35:** 0
- **Inside Historical 112:** 0