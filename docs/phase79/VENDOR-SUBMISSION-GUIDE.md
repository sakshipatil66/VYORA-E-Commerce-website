# VYORA — Reusable Vendor Photography Submission Guide

**Version:** 1.0 (Phase 79) · **Scope:** All genuine vendor, manufacturer, and artisan product photography submitted for VYORA catalogue verification.

## 1. Accepted Technical Standards
- **File Formats:** `.jpg` / `.jpeg`, `.png`, or `.webp` (uncompressed or high-quality export, no screenshots or social-media thumbnails)
- **Minimum Resolution:**
  - **Recommended:** `1200px`+ on the shortest side (`1200×1600` for `3:4` apparel/vertical items; `1200×1200` for square jewellery/beauty/home/bags/footwear)
  - **Hard Automated Reject Floor:** Shortest side `< 600px`
- **Aspect Ratio:** Between **`0.55` and `1.85`** (no extreme wide banners or tall stitched strips)
- **Minimum File Size:** **`20 KB`** (rejects corrupt exports and low-bitrate previews)
- **Naming Convention:** `<product-id>_<view>_01.jpg` (e.g., `vyo-stat-04_front_01.jpg`, `vyo-stat-04_closeup_01.jpg`, `vyo-stat-04_packaging_01.jpg`)

## 2. Required Image Views (Match to Actual Physical SKU)
- **Front Hero (`front`):** Full product centred on clean neutral ivory, warm stone, or matte white surface in even natural daylight
- **Back View (`back`):** Rear panel, stitching, fastening, or back silhouette
- **Side / Profile (`side`):** Depth, gusset, heel height, thickness, or spout/cap profile
- **Close-Up / Macro (`closeup`):** Real fabric weave, embroidery, leather grain, brass finish, clasp, weld, or nib detail
- **Interior / Open (`interior`):** Bag compartments, brass vessel tin lining, box contents, or footbed cushioning (where applicable)
- **Packaging & Compliance (`packaging`):** Real printed outer carton/box and rear label panel (**INCI, FSSAI, MRP, batch, expiry, manufacturer address, care tag**) — **never edited or mocked**
- **Lifestyle / Scale (`lifestyle`):** Optional real scale shot in daylight (e.g., beside ruler, hand, or standard object)

## 3. Image Quality & Honesty Rules
- **True Colour:** Neutral white balance under diffused daylight; no heavy filters or misleading oversaturation.
- **Sharpness & Focus:** No motion blur, blown-out highlights, cropped edges, or harsh shadows obscuring product details.
- **Clean Frame:** No overlaid promotional text, watermarks, price tags, competitor logos, or fake badges.
- **Strictly Prohibited:**
  - AI-generated product photographs or synthetic mockups
  - Borrowed images from another SKU or unrelated variant
  - Fabricated manufacturer labels, BIS/AYUSH/FSSAI/Khadi/925 hallmark stamps, or warranty cards

## 4. Mandatory Usage Permission Confirmation
Every submission must include written permission from an authorized rights holder confirming:
1. Source classification: `vendor`, `manufacturer`, or `customer_owned`
2. Explicit commercial license / permission for VYORA to display the images on storefront, product pages, search, and marketing previews
3. Written reference ID (`permissionReference`): invoice number, signed email thread ID, brand line-sheet license URL, or photo release reference
4. Confirmation that `isAiGenerated` is **`false`**

## 5. Placing Verified Photos into Phase 78 Intake Folders
1. Locate the exact product folder under **`assets/phase78-intake/<product-id>/`** (do **not** place files into `src/assets/` or modify live URLs).
2. Copy `metadata.template.json` to **`metadata.json`** inside that same folder and fill out:
   - `productId`, `sourceType`, `usagePermissionVerified: true`, `permissionReference`, `isAiGenerated: false`, `visuallyVerifiedBy`, and `notes`.
3. Drop the original high-resolution photos into **`assets/phase78-intake/<product-id>/`**.
4. Run the **mandatory Phase 78 SHA-256 & binary validation gate**:
   ```bash
   npx tsx scripts/verify-phase78-intake.ts
   ```
5. Review `docs/phase78/PHASE-78-MANIFEST.json` and `docs/phase78/OLD-VS-CANDIDATE-PREVIEW.md`. Only files passing **every** check (resolution, aspect, file size, SHA-256 uniqueness, signed permission, `isAiGenerated: false`, and human verifier sign-off) become `VERIFIED_CANDIDATE_READY_FOR_REVIEW`.
