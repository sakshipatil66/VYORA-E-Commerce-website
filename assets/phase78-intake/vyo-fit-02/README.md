# Photography Intake — `vyo-fit-02` (LIVE)

- **Product:** Hammered Pure Tamba Copper Hydration Flask (1L)
- **Category:** fitness
- **Issue:** GALLERY_CONTAMINATION (live Copper Flask gallery contains yoga mat image)
- **Current Status:** `PENDING_GENUINE_ASSET`

## Required Views
- [ ] Clean front hero showing hammered copper finish & cap
- [ ] Open neck & threaded leak-proof silicone gasket close-up
- [ ] Interior unlined pure copper inspection shot
- [ ] Height/volume comparison beside standard glass
- [ ] Care card & real kraft box packaging

## Acceptance Criteria
- Source must be genuine `vendor`, `manufacturer`, or `customer_owned` photography.
- `usagePermissionVerified: true` and `isAiGenerated: false` in `metadata.json`.
- Minimum resolution: shortest side >= 600px (1000px+ recommended). Aspect ratio `0.55`–`1.85`. File >= 20KB.
- Visually verify colour, material, stitching, labels, and identity against exact SKU before sign-off.
- Never add unverified purity stamps; photograph actual factory seal/box.

Drop genuine photos into this folder alongside `metadata.json` (copy from `metadata.template.json`), then run:
```bash
npx tsx scripts/verify-phase78-intake.ts
```
