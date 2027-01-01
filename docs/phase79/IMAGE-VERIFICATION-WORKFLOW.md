# VYORA — Image Verification Workflow & Remaining Blocker Report

## 1. End-to-End Vendor Photography Workflow

```text
1. OUTREACH      Send VENDOR-OUTREACH-TEMPLATE.md with exact SKU & shot list
       │
2. RECEIPT       Receive raw high-res photos + written usage permission proof
       │
3. INTAKE        Drop photos into assets/phase78-intake/<product-id>/
                 Copy metadata.template.json -> metadata.json & sign fields
       │
4. AUTO GATE     Run: npx tsx scripts/verify-phase78-intake.ts  (MANDATORY)
   (Phase 78)    Checks JPEG/PNG/WEBP dimensions, aspect 0.55–1.85, >=20KB,
                 SHA-256 uniqueness, sourceType, isAiGenerated===false,
                 usagePermissionVerified===true, and visuallyVerifiedBy
       │
5. ADMIN REVIEW  Complete ADMIN-APPROVAL-CHECKLIST.md against physical SKU
                 Inspect docs/phase78/OLD-VS-CANDIDATE-PREVIEW.md
       │
6. TRACKER       Update docs/phase79/VENDOR-SOURCING-TRACKER.csv status
       │
7. AUDIT & SYNC  Re-run npx tsx scripts/audit-phase76-images.ts (read-only)
                 Only after explicit admin approval, promote verified assets
```

## 2. Current Status & Remaining Blockers (Honest Baseline)
- **Total pending products in Phase 79 workflow:** **`16 / 16`** (`6` LIVE · `10` HISTORICAL — all `NOT_RECEIVED` / `PENDING_GENUINE_ASSET`)
- **Priority Blockers (Production Live Listings First):**
  1. **`vyo-stat-02` (LIVE) & `vyo-stat-04` (HIST):** High-priority `INCORRECT_IMAGE_ASSIGNMENT` — live fountain pen set shows a pen stand photo.
  2. **`vyo-fit-02` (LIVE) & `vyo-hist-fit-02` (HIST):** High-priority `GALLERY_CONTAMINATION` — live copper flask gallery contains a cork yoga mat photo.
  3. **`vyo-fash-02` (LIVE), `vyo-fash-09` (HIST), `vyo-hist-fash-03` (HIST):** Overlapping Chanderi kurta/suit/Anarkali primary & gallery images.
  4. **`vyo-bags-03` (LIVE) & `vyo-bags-08` (HIST):** Distinct leather tote vs. messenger satchel sharing one image.
  5. **`vyo-men-03` (LIVE) & `vyo-fash-05` (HIST):** Distinct silk chikankari vs. handspun khadi kurta sets sharing one image.
  6. **`vyo-beauty-03` (LIVE) & `vyo-hist-beauty-02` (HIST):** Distinct rose mist formulas sharing one bottle image; real printed INCI labels required.
  7. **`vyo-foot-02` (LIVE) & `vyo-hist-foot-01` (HIST):** Distinct plain tan vs. Zardozi embroidered mojaris sharing one image.
  8. **`vyo-jewel-08` (HIST — optional):** Dead 404 slot already removed (3 working URLs verified HTTP 200 OK); lifestyle shot optional.
- **Separate Catalogue Blockers (Unchanged & Protected):**
  - **25** `SAME_PRODUCT_DUPLICATE` historical rows remain **ARCHIVED**.
  - **345** Stage 4 proposed SKUs remain **`isActive: false` / `PENDING`** (`0 READY` until vendor photos, pricing, stock, and compliance specs are verified via `scripts/validate-pre-activation.ts`).
