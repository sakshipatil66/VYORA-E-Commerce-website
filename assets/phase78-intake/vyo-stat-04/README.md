# Photography Intake — `vyo-stat-04` (HISTORICAL)

- **Product:** Hand-Painted Folk Art Wrought-Iron & Wood Desk Organizer
- **Category:** stationery
- **Issue:** INCORRECT_IMAGE_ASSIGNMENT (current image shared with live `vyo-stat-02`)
- **Current Status:** `PENDING_GENUINE_ASSET`

## Required Views
- [ ] Front 3/4 hero showing compartments & folk painting
- [ ] Top-down compartment layout with real pens/stationery scale
- [ ] Side & back welded iron/wood finish detail
- [ ] Close-up hand-painted enamel artwork & smooth edge weld
- [ ] Protective box/packaging shot

## Acceptance Criteria
- Source must be genuine `vendor`, `manufacturer`, or `customer_owned` photography.
- `usagePermissionVerified: true` and `isAiGenerated: false` in `metadata.json`.
- Minimum resolution: shortest side >= 600px (1000px+ recommended). Aspect ratio `0.55`–`1.85`. File >= 20KB.
- Visually verify colour, material, stitching, labels, and identity against exact SKU before sign-off.
- Show actual product proportions (no misleading wide-angle distortion).

Drop genuine photos into this folder alongside `metadata.json` (copy from `metadata.template.json`), then run:
```bash
npx tsx scripts/verify-phase78-intake.ts
```
