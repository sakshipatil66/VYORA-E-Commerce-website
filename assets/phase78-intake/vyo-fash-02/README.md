# Photography Intake — `vyo-fash-02` (LIVE)

- **Product:** Chanderi Tissue Gold-Border Kurta Set
- **Category:** fashion
- **Issue:** SHARED_ASSET_DISTINCT_PRODUCT + GALLERY_CONTAMINATION (overlaps `vyo-fash-09` & `vyo-hist-fash-03`)
- **Current Status:** `PENDING_GENUINE_ASSET`

## Required Views
- [ ] Full-length front hero showing straight kurta & gold tissue border
- [ ] Back view confirming silhouette is straight kurta (not Anarkali)
- [ ] Macro Chanderi tissue weave & metallic border edge
- [ ] Bottom hem & dupatta flat-lay
- [ ] Actual garment care label

## Acceptance Criteria
- Source must be genuine `vendor`, `manufacturer`, or `customer_owned` photography.
- `usagePermissionVerified: true` and `isAiGenerated: false` in `metadata.json`.
- Minimum resolution: shortest side >= 600px (1000px+ recommended). Aspect ratio `0.55`–`1.85`. File >= 20KB.
- Visually verify colour, material, stitching, labels, and identity against exact SKU before sign-off.
- Confirm and remove any Anarkali gallery images after replacement upload.

Drop genuine photos into this folder alongside `metadata.json` (copy from `metadata.template.json`), then run:
```bash
npx tsx scripts/verify-phase78-intake.ts
```
