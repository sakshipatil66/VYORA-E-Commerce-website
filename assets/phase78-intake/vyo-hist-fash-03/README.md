# Photography Intake — `vyo-hist-fash-03` (HISTORICAL)

- **Product:** Chanderi Silk Flared Anarkali with Zari Yoke
- **Category:** fashion
- **Issue:** GALLERY_CONTAMINATION (primary image appears in live `vyo-fash-02` gallery)
- **Current Status:** `PENDING_GENUINE_ASSET`

## Required Views
- [ ] Full-length front hero emphasizing flared kalidar skirt volume
- [ ] Full back view
- [ ] Close-up embroidered zari yoke & neckline
- [ ] Hemline border & inner lining detail
- [ ] Dupatta drape shot

## Acceptance Criteria
- Source must be genuine `vendor`, `manufacturer`, or `customer_owned` photography.
- `usagePermissionVerified: true` and `isAiGenerated: false` in `metadata.json`.
- Minimum resolution: shortest side >= 600px (1000px+ recommended). Aspect ratio `0.55`–`1.85`. File >= 20KB.
- Visually verify colour, material, stitching, labels, and identity against exact SKU before sign-off.
- Must unmistakably show flared Anarkali silhouette.

Drop genuine photos into this folder alongside `metadata.json` (copy from `metadata.template.json`), then run:
```bash
npx tsx scripts/verify-phase78-intake.ts
```
