# Photography Intake — `vyo-stat-02` (LIVE)

- **Product:** Solid Brass Atelier Fountain Pen & Ink Set
- **Category:** stationery
- **Issue:** INCORRECT_IMAGE_ASSIGNMENT (live product currently displays a pen stand image)
- **Current Status:** `PENDING_GENUINE_ASSET`

## Required Views
- [ ] Hero flat-lay: uncapped brass fountain pen + ink bottle + presentation case
- [ ] Close-up nib engraving & feed assembly
- [ ] Closed pen beside ruler for scale
- [ ] Open gift box interior & converter/cartridge contents
- [ ] Writing sample on cotton paper

## Acceptance Criteria
- Source must be genuine `vendor`, `manufacturer`, or `customer_owned` photography.
- `usagePermissionVerified: true` and `isAiGenerated: false` in `metadata.json`.
- Minimum resolution: shortest side >= 600px (1000px+ recommended). Aspect ratio `0.55`–`1.85`. File >= 20KB.
- Visually verify colour, material, stitching, labels, and identity against exact SKU before sign-off.
- Verify authentic brand/packaging markings before replacing live image.

Drop genuine photos into this folder alongside `metadata.json` (copy from `metadata.template.json`), then run:
```bash
npx tsx scripts/verify-phase78-intake.ts
```
