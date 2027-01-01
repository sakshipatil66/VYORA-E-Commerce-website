# Photography Intake — `vyo-hist-fit-02` (HISTORICAL)

- **Product:** Botanical Meadow 6mm Extra-Thick Organic Cork Yoga Mat
- **Category:** fitness
- **Issue:** GALLERY_CONTAMINATION (image leaked into live `vyo-fit-02` gallery)
- **Current Status:** `PENDING_GENUINE_ASSET`

## Required Views
- [ ] Full overhead unrolled mat showing complete botanical print & dimensions
- [ ] Macro cork surface texture & 6mm thickness edge profile with ruler
- [ ] Underside natural rubber anti-slip grip close-up
- [ ] Rolled mat with carry strap / packaging sleeve

## Acceptance Criteria
- Source must be genuine `vendor`, `manufacturer`, or `customer_owned` photography.
- `usagePermissionVerified: true` and `isAiGenerated: false` in `metadata.json`.
- Minimum resolution: shortest side >= 600px (1000px+ recommended). Aspect ratio `0.55`–`1.85`. File >= 20KB.
- Visually verify colour, material, stitching, labels, and identity against exact SKU before sign-off.
- Genuine mat print & exact thickness only; do not apply fake eco badges.

Drop genuine photos into this folder alongside `metadata.json` (copy from `metadata.template.json`), then run:
```bash
npx tsx scripts/verify-phase78-intake.ts
```
