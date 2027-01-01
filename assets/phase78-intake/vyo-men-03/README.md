# Photography Intake — `vyo-men-03` (LIVE)

- **Product:** Lucknowi Chikankari Mulberry Silk Kurta Set
- **Category:** fashion
- **Issue:** SHARED_ASSET_DISTINCT_PRODUCT (shares primary photo with `vyo-fash-05`)
- **Current Status:** `PENDING_GENUINE_ASSET`

## Required Views
- [ ] Full-length front hero highlighting Chikankari embroidery density
- [ ] Full back view
- [ ] Macro hand-embroidery stitchwork on mulberry silk sheen
- [ ] Neckline, sleeve border & side slit finishing detail
- [ ] Included matching bottom & silk lining close-up

## Acceptance Criteria
- Source must be genuine `vendor`, `manufacturer`, or `customer_owned` photography.
- `usagePermissionVerified: true` and `isAiGenerated: false` in `metadata.json`.
- Minimum resolution: shortest side >= 600px (1000px+ recommended). Aspect ratio `0.55`–`1.85`. File >= 20KB.
- Visually verify colour, material, stitching, labels, and identity against exact SKU before sign-off.
- Confirm true fabric finish under neutral daylight (avoid oversaturation).

Drop genuine photos into this folder alongside `metadata.json` (copy from `metadata.template.json`), then run:
```bash
npx tsx scripts/verify-phase78-intake.ts
```
