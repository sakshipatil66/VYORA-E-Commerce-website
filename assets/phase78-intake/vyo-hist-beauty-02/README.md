# Photography Intake — `vyo-hist-beauty-02` (HISTORICAL)

- **Product:** Kannauj Rose Water & Sandalwood Mist (200ml)
- **Category:** beauty
- **Issue:** SHARED_ASSET_DISTINCT_PRODUCT (shares primary photo with live `vyo-beauty-03`)
- **Current Status:** `PENDING_GENUINE_ASSET`

## Required Views
- [ ] Front hero showing real printed 200ml bottle label (Rose Water & Sandalwood)
- [ ] Rear real label panel: INCI ingredients, MRP, batch, expiry & mfg license
- [ ] Fine spray nozzle & cap detail
- [ ] Outer carton packaging (front & back)

## Acceptance Criteria
- Source must be genuine `vendor`, `manufacturer`, or `customer_owned` photography.
- `usagePermissionVerified: true` and `isAiGenerated: false` in `metadata.json`.
- Minimum resolution: shortest side >= 600px (1000px+ recommended). Aspect ratio `0.55`–`1.85`. File >= 20KB.
- Visually verify colour, material, stitching, labels, and identity against exact SKU before sign-off.
- STRICT: Real printed manufacturer labels only — NEVER generate fake labels or AYUSH/GMP logos.

Drop genuine photos into this folder alongside `metadata.json` (copy from `metadata.template.json`), then run:
```bash
npx tsx scripts/verify-phase78-intake.ts
```
