# Photography Intake — `vyo-foot-02` (LIVE)

- **Product:** Jodhpur Hand-Sewn Tan Leather Mojaris
- **Category:** footwear
- **Issue:** SHARED_ASSET_DISTINCT_PRODUCT (shares primary photo with `vyo-hist-foot-01`)
- **Current Status:** `PENDING_GENUINE_ASSET`

## Required Views
- [ ] 3/4 pair hero highlighting plain hand-sewn tan leather craft
- [ ] Top-down view of leather lining & padded footbed
- [ ] Side profile & heel counter stitching
- [ ] Macro vegetable-tanned leather grain & welt stitch
- [ ] Bottom sole grip view

## Acceptance Criteria
- Source must be genuine `vendor`, `manufacturer`, or `customer_owned` photography.
- `usagePermissionVerified: true` and `isAiGenerated: false` in `metadata.json`.
- Minimum resolution: shortest side >= 600px (1000px+ recommended). Aspect ratio `0.55`–`1.85`. File >= 20KB.
- Visually verify colour, material, stitching, labels, and identity against exact SKU before sign-off.
- Distinguish clearly from Zardozi embroidered variant.

Drop genuine photos into this folder alongside `metadata.json` (copy from `metadata.template.json`), then run:
```bash
npx tsx scripts/verify-phase78-intake.ts
```
