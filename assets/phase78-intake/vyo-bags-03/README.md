# Photography Intake — `vyo-bags-03` (LIVE)

- **Product:** Jaipur Canvas & Saddle Leather Work Tote
- **Category:** bags
- **Issue:** SHARED_ASSET_DISTINCT_PRODUCT (shares primary photo with `vyo-bags-08`)
- **Current Status:** `PENDING_GENUINE_ASSET`

## Required Views
- [ ] Front hero upright canvas & leather tote
- [ ] Back clean panel view
- [ ] Close-up canvas weave, leather trim stitching & base studs
- [ ] Open top zipper & inner pocket compartment layout
- [ ] Shoulder drop scale photo

## Acceptance Criteria
- Source must be genuine `vendor`, `manufacturer`, or `customer_owned` photography.
- `usagePermissionVerified: true` and `isAiGenerated: false` in `metadata.json`.
- Minimum resolution: shortest side >= 600px (1000px+ recommended). Aspect ratio `0.55`–`1.85`. File >= 20KB.
- Visually verify colour, material, stitching, labels, and identity against exact SKU before sign-off.
- Ensure exact live SKU colorways match photographed leather tone.

Drop genuine photos into this folder alongside `metadata.json` (copy from `metadata.template.json`), then run:
```bash
npx tsx scripts/verify-phase78-intake.ts
```
