# Photography Intake — `vyo-fash-09` (HISTORICAL)

- **Product:** Pavitra Jaipuri Bandhani Chanderi Silk Suit Set
- **Category:** fashion
- **Issue:** SHARED_ASSET_DISTINCT_PRODUCT (shares primary photo with live `vyo-fash-02`)
- **Current Status:** `PENDING_GENUINE_ASSET`

## Required Views
- [ ] Full 3-piece flat-lay/drape: Bandhani kurta, bottom & dupatta
- [ ] Front hero silhouette
- [ ] Back silhouette
- [ ] Macro Bandhani tie-dye knot texture & border work
- [ ] Dupatta corner tassel & Chanderi sheen close-up

## Acceptance Criteria
- Source must be genuine `vendor`, `manufacturer`, or `customer_owned` photography.
- `usagePermissionVerified: true` and `isAiGenerated: false` in `metadata.json`.
- Minimum resolution: shortest side >= 600px (1000px+ recommended). Aspect ratio `0.55`–`1.85`. File >= 20KB.
- Visually verify colour, material, stitching, labels, and identity against exact SKU before sign-off.
- Ensure authentic Bandhani motifs rather than printed imitation.

Drop genuine photos into this folder alongside `metadata.json` (copy from `metadata.template.json`), then run:
```bash
npx tsx scripts/verify-phase78-intake.ts
```
