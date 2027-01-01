# Photography Intake — `vyo-bags-08` (HISTORICAL)

- **Product:** Heritage Weave Full-Grain Leather Architect Messenger Satchel
- **Category:** bags
- **Issue:** SHARED_ASSET_DISTINCT_PRODUCT (shares primary photo with live `vyo-bags-03`)
- **Current Status:** `PENDING_GENUINE_ASSET`

## Required Views
- [ ] Front straight-on hero with flap closed
- [ ] Back view with luggage pass-through / zip pocket
- [ ] Side gusset & brass buckle hardware close-up
- [ ] Open interior with padded laptop sleeve & organizer slots
- [ ] Crossbody strap scale shot on neutral stand

## Acceptance Criteria
- Source must be genuine `vendor`, `manufacturer`, or `customer_owned` photography.
- `usagePermissionVerified: true` and `isAiGenerated: false` in `metadata.json`.
- Minimum resolution: shortest side >= 600px (1000px+ recommended). Aspect ratio `0.55`–`1.85`. File >= 20KB.
- Visually verify colour, material, stitching, labels, and identity against exact SKU before sign-off.
- Confirm full-grain leather grain macro from actual inventory batch.

Drop genuine photos into this folder alongside `metadata.json` (copy from `metadata.template.json`), then run:
```bash
npx tsx scripts/verify-phase78-intake.ts
```
