# VYORA — Manual Admin Approval Checklist (Per Product)

Use this checklist **after** a vendor delivers physical images into `assets/phase78-intake/<product-id>/` and **before** any image is ever promoted to a live or historical product record.

## Product Header
- **Product ID:** `____________________` · **SKU:** `____________________` · **Scope:** `LIVE` / `HISTORICAL`
- **Vendor / Brand:** `____________________` · **Reviewer:** `____________________` · **Date:** `____________________`

## Gate 1 — Physical File & Permission Verification
- [ ] All files are placed directly inside `assets/phase78-intake/<product-id>/`
- [ ] `metadata.json` exists (copied from `metadata.template.json`, not left blank)
- [ ] `sourceType` is `vendor`, `manufacturer`, or `customer_owned`
- [ ] `usagePermissionVerified` is `true` with a verifiable `permissionReference` (email/invoice/release ID attached)
- [ ] `isAiGenerated` is explicitly confirmed `false`

## Gate 2 — Automated Phase 78 SHA-256 & Binary Quality Gate (Mandatory)
- [ ] Executed `npx tsx scripts/verify-phase78-intake.ts`
- [ ] Zero `FILE_TOO_SMALL`, `LOW_RESOLUTION`, `BAD_ASPECT_RATIO`, or `UNREADABLE_DIMENSIONS` rejections
- [ ] Zero `DUPLICATE_FILE_HASH` collisions across any intake folder
- [ ] Status in `docs/phase78/PHASE-78-MANIFEST.json` updated to `VERIFIED_CANDIDATE_READY_FOR_REVIEW`

## Gate 3 — Visual Identity & Truthfulness Audit
- [ ] Product silhouette, stitching, handles/sleeves/buttons, and geometry match the exact title & description
- [ ] Colour matches listed swatches accurately under neutral daylight (no heavy filter shift)
- [ ] Zero watermarks, competitor logos, promotional text overlays, or fake certification badges
- [ ] For beauty/pantry/apparel: real printed manufacturer label/care tag matches formula/origin/ingredients (**no fabricated labels**)
- [ ] Minimum required views received (`front`, `back`, `side`, `closeup`, `interior`/`packaging` as required in `README.md`)

## Gate 4 — Final Decision (Record in `VENDOR-SOURCING-TRACKER.csv`)
- [ ] **`APPROVED_FOR_CUTOVER`** — Meets all gates; queued for explicit manual admin update (never auto-published)
- [ ] **`REWORK_REQUESTED`** — Missing angle, blurry shot, colour mismatch, or missing label/permission proof
- [ ] **`REJECTED`** — Wrong SKU, AI-generated, duplicate, or unpermitted source
