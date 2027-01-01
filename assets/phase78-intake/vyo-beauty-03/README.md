# Photography Intake — `vyo-beauty-03` (LIVE)

- **Product:** Pushkar Damask Rose & Vetiver Facial Mist
- **Category:** beauty
- **Issue:** SHARED_ASSET_DISTINCT_PRODUCT (shares primary photo with `vyo-hist-beauty-02`)
- **Current Status:** `PENDING_GENUINE_ASSET`

## Required Views
- [ ] Front hero showing real printed Pushkar Damask Rose & Vetiver label
- [ ] Rear compliance label panel (INCI, MRP, batch, expiry, mfg address)
- [ ] Atomizer spray nozzle close-up
- [ ] Outer packaging carton

## Acceptance Criteria
- Source must be genuine `vendor`, `manufacturer`, or `customer_owned` photography.
- `usagePermissionVerified: true` and `isAiGenerated: false` in `metadata.json`.
- Minimum resolution: shortest side >= 600px (1000px+ recommended). Aspect ratio `0.55`–`1.85`. File >= 20KB.
- Visually verify colour, material, stitching, labels, and identity against exact SKU before sign-off.
- Verify printed formula matches live Pushkar/Vetiver title — zero mock labels.

Drop genuine photos into this folder alongside `metadata.json` (copy from `metadata.template.json`), then run:
```bash
npx tsx scripts/verify-phase78-intake.ts
```
