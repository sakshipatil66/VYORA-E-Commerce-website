# Photography Intake — `vyo-hist-foot-01` (HISTORICAL)

- **Product:** Jharokha Zardozi Handcrafted Leather Mojaris
- **Category:** footwear
- **Issue:** SHARED_ASSET_DISTINCT_PRODUCT (shares primary photo with live `vyo-foot-02`)
- **Current Status:** `PENDING_GENUINE_ASSET`

## Required Views
- [ ] 3/4 pair hero showing embroidered Zardozi vamp clearly
- [ ] Top-down pair view displaying insole cushioning
- [ ] Side profile showing stitched heel & curved toe
- [ ] Close-up Zardozi thread/bead craftsmanship
- [ ] Bottom anti-slip leather/rubber sole shot

## Acceptance Criteria
- Source must be genuine `vendor`, `manufacturer`, or `customer_owned` photography.
- `usagePermissionVerified: true` and `isAiGenerated: false` in `metadata.json`.
- Minimum resolution: shortest side >= 600px (1000px+ recommended). Aspect ratio `0.55`–`1.85`. File >= 20KB.
- Visually verify colour, material, stitching, labels, and identity against exact SKU before sign-off.
- Show exact stitch finish and genuine sole material.

Drop genuine photos into this folder alongside `metadata.json` (copy from `metadata.template.json`), then run:
```bash
npx tsx scripts/verify-phase78-intake.ts
```
