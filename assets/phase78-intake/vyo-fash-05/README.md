# Photography Intake — `vyo-fash-05` (HISTORICAL)

- **Product:** Pure Handspun Khadi Men's Festive Kurta Set
- **Category:** fashion
- **Issue:** SHARED_ASSET_DISTINCT_PRODUCT (shares primary photo with live `vyo-men-03`)
- **Current Status:** `PENDING_GENUINE_ASSET`

## Required Views
- [ ] Full-length front hero (kurta + matching bottom)
- [ ] Full back view showing drape & shoulder fit
- [ ] Macro handspun khadi slub weave close-up
- [ ] Mandarin collar, placket & cuff button detail
- [ ] Actual garment care/handloom tag (if issued — never fabricated)

## Acceptance Criteria
- Source must be genuine `vendor`, `manufacturer`, or `customer_owned` photography.
- `usagePermissionVerified: true` and `isAiGenerated: false` in `metadata.json`.
- Minimum resolution: shortest side >= 600px (1000px+ recommended). Aspect ratio `0.55`–`1.85`. File >= 20KB.
- Visually verify colour, material, stitching, labels, and identity against exact SKU before sign-off.
- Never fabricate Handloom/Khadi certification tags.

Drop genuine photos into this folder alongside `metadata.json` (copy from `metadata.template.json`), then run:
```bash
npx tsx scripts/verify-phase78-intake.ts
```
