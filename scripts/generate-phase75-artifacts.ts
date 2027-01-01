import fs from 'node:fs';
import path from 'node:path';
import { STAGE4_EXPANSION_BATCHES, STAGE4_BATCH_SUMMARY, type Stage4DepartmentId, type Stage4ProposedProduct } from '../src/data/stage4ExpansionBatches';

const OUT_DIR = path.join(process.cwd(), 'docs', 'phase75');

const VENDOR_PHOTO_GUIDANCE: Record<Stage4DepartmentId, { eligible: 'Yes — Brand/Vendor Line Sheet' | 'Partial — Verify Authenticity' | 'Studio Shoot Preferred'; shots: string }> = {
  womens_fashion: { eligible: 'Partial — Verify Authenticity', shots: 'Front, back, fabric weave/embroidery close-up, drape/silhouette, size label' },
  mens_fashion: { eligible: 'Partial — Verify Authenticity', shots: 'Front, back, collar/cuff close-up, fabric swatch, flat-lay/pocket view' },
  kids_baby: { eligible: 'Partial — Verify Authenticity', shots: 'Front flat-lay, back fastening, soft lining/fabric close-up, trim detail' },
  jewellery: { eligible: 'Studio Shoot Preferred', shots: 'Macro hero on neutral card, clasp/back, scale reference on stand/hand, hallmark stamp' },
  beauty: { eligible: 'Yes — Brand/Vendor Line Sheet', shots: 'Front labelled bottle/box, rear INCI/MRP/expiry compliance panel, texture swatch' },
  footwear: { eligible: 'Yes — Brand/Vendor Line Sheet', shots: '3/4 hero angle, side profile, top-down footbed/insole, anti-slip sole grip' },
  bags_accessories: { eligible: 'Partial — Verify Authenticity', shots: 'Front, back/strap, open interior compartments, hardware/zipper close-up, scale shot' },
  home_kitchen: { eligible: 'Partial — Verify Authenticity', shots: 'Hero lifestyle/tabletop, close-up material finish, interior (kalai/lining), base/lid view' },
  electronics: { eligible: 'Yes — Brand/Vendor Line Sheet', shots: '3/4 hero, ports/controls close-up, in-box accessories flat-lay, BIS/rating plate' },
  grocery_essentials: { eligible: 'Yes — Brand/Vendor Line Sheet', shots: 'Front labelled pack, rear FSSAI/nutrition/ingredients/MRP/best-before panel, open texture' },
  toys_stationery: { eligible: 'Yes — Brand/Vendor Line Sheet', shots: 'Complete pieces laid out, packaging with age-grade/safety badge, material close-up' },
  sports_fitness: { eligible: 'Yes — Brand/Vendor Line Sheet', shots: 'Hero product, in-use/unrolled scale, texture/grip close-up, included pouch/straps' },
  gifts_lifestyle: { eligible: 'Studio Shoot Preferred', shots: 'Closed gift trunk/box, open contents flat-lay, individual hero piece, note card/seal' }
};

const STUDIO_VERIFICATIONS = [
  {
    id: 'vyo-exp-wf-014',
    sku: 'VY-EXP-WF-014',
    name: 'Burgundy Linen-Cotton Midi Wrap Dress',
    file: '/src/assets/images/exp_women_western_dress_1798777497869.jpg',
    verdict: 'NEEDS_COPY_FIX',
    visualObservation: 'Burgundy/wine linen-cotton A-line midi wrap-front dress on hanger with short cuffed sleeves and 4 tortoiseshell front side buttons.',
    actionRequired: 'Update description (currently mentions 3/4 puffed sleeves and waist tie belt) to match short cuffed sleeves & side button closure, or reshoot correct sample.'
  },
  {
    id: 'vyo-exp-mf-025',
    sku: 'VY-EXP-MF-025',
    name: 'Heavyweight Plum-Wine Cotton Fleece Pullover Hoodie',
    file: '/src/assets/images/exp_men_casual_hoodie_1798777498289.jpg',
    verdict: 'NEEDS_SECONDARY_SHOT',
    visualObservation: 'Deep plum-wine/aubergine folded cotton fleece pullover hoodie with matte tonal drawstrings and ribbed cuffs/hem on stone surface.',
    actionRequired: 'Primary matches fabric & color. Add full front flat-lay/worn photo confirming kangaroo pocket, lining weight, and fit.'
  },
  {
    id: 'vyo-exp-kb-005',
    sku: 'VY-EXP-KB-005',
    name: 'Girls Block-Printed Festive Cotton Dress — Deep Wine & Gold',
    file: '/src/assets/images/exp_kids_ethnic_dress_1798777497841.jpg',
    verdict: 'NEEDS_COLOR_AND_TITLE_FIX',
    visualObservation: 'Sleeveless square-neck ivory & dusty rose/mauve floral block-printed cotton frock with gold gota/mirror hem and waist trim.',
    actionRequired: 'Title/color currently say "Deep Wine" — update to "Dusty Rose & Ivory with Gold Trim" (sleeveless) or reshoot a deep wine variant.'
  },
  {
    id: 'vyo-exp-bt-011',
    sku: 'VY-EXP-BT-011',
    name: '20% Vitamin C & Kashmiri Saffron Glow Serum — 30ml',
    file: '/src/assets/images/exp_beauty_vitamin_c_serum_1798777498482.jpg',
    verdict: 'NEEDS_COMPLIANCE_PACKAGING_SHOT',
    visualObservation: 'Unlabelled frosted amber glass dropper bottle with brushed gold collar, white bulb, and Kashmiri saffron threads on travertine slab.',
    actionRequired: 'Acceptable hero styling concept only. Before activation, attach real printed-label front + rear INCI, MRP, batch, expiry & manufacturer panel.'
  },
  {
    id: 'vyo-exp-hk-001',
    sku: 'VY-EXP-HK-001',
    name: 'Hand-Hammered Brass Tin-Lined Cooking Handi (2.2L)',
    file: '/src/assets/images/exp_kitchen_brass_cookware_1798777498996.jpg',
    verdict: 'NEEDS_SECONDARY_SHOT',
    visualObservation: 'Heavy hammered brass handi with riveted twin brass handles and matching hammered lid with silvered tin rim on stone counter.',
    actionRequired: 'Exterior matches spec accurately. Add open interior shot verifying food-safe kalai tin lining + base dimensions before activation.'
  },
  {
    id: 'vyo-exp-sf-001',
    sku: 'VY-EXP-SF-001',
    name: 'Woven Fabric Non-Slip Resistance Band Set (3 Levels)',
    file: '/src/assets/images/exp_fitness_resistance_set_1798777498804.jpg',
    verdict: 'NEEDS_COLOR_FIX',
    visualObservation: 'Unbleached cotton drawstring pouch containing 3 rolled woven fabric resistance bands in deep wine/burgundy, oatmeal/tan, and dark charcoal.',
    actionRequired: 'Color array currently reads ["Wine", "Blush", "Ivory"] — update to ["Wine", "Sand/Tan", "Charcoal"] to match actual product photo.'
  }
];

function csvCell(val: string | number | boolean): string {
  const s = String(val);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function getMissingSpecsList(p: Stage4ProposedProduct): string[] {
  const base = ['Vendor MRP', 'Selling Price', 'HSN/GST', 'Weight & Dimensions', 'Confirmed Stock Qty', 'Brand/Vendor'];
  if (p.departmentId === 'beauty') base.push('INCI List', 'Shelf Life/Expiry', 'Cosmetic License');
  if (p.departmentId === 'grocery_essentials') base.push('FSSAI No.', 'Nutrition Panel', 'Best Before', 'Storage');
  if (p.departmentId === 'electronics') base.push('BIS Cert', 'Warranty Terms', 'Box Contents');
  if (p.departmentId === 'jewellery') base.push('Purity/Plating Spec', 'Weight (g)');
  if (['womens_fashion', 'mens_fashion', 'kids_baby'].includes(p.departmentId)) base.push('Size Chart (cm)', 'Wash Care', 'Origin');
  if (p.departmentId === 'footwear') base.push('Size Chart (cm)', 'Sole Spec', 'Origin');
  if (p.departmentId === 'home_kitchen') base.push('Care Guide', 'Origin');
  if (p.departmentId === 'toys_stationery') base.push('Age Grade/Safety Cert', 'Origin');
  return base;
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const pendingPhotos = STAGE4_EXPANSION_BATCHES.filter((p) => p.imageStatus === 'pending_verification');

  // 1. Photography Checklist Markdown (6 verified studio + all 339 pending)
  const photoLines: string[] = [
    '# VYORA — Phase 75 Product Photography Checklist',
    '',
    `- **Total Stage 4 Proposed SKUs:** ${STAGE4_EXPANSION_BATCHES.length}`,
    `- **Existing Studio Images Visually Audited:** ${STUDIO_VERIFICATIONS.length} (0 rubber-stamped READY — all 6 require minor copy/color/secondary/compliance photo follow-up)`,
    `- **Pending Unique Images Required:** ${pendingPhotos.length}`,
    `- **Hard Rule:** Zero duplicate photos across unrelated products. Zero blank placeholders or stock stand-ins in production.`,
    '',
    '## A. Audit of 6 Existing Studio Assets',
    '',
    '| ID | SKU | Product Name | Asset Path | Verdict | Visual Observation | Required Follow-Up |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- |'
  ];

  for (const s of STUDIO_VERIFICATIONS) {
    photoLines.push(`| ${s.id} | ${s.sku} | ${s.name} | \`${s.file}\` | **${s.verdict}** | ${s.visualObservation} | ${s.actionRequired} |`);
  }

  photoLines.push('', '## B. Vendor-Provided Photography Eligibility by Department', '');
  photoLines.push('| Department | Pending Count | Genuine Vendor Photo Eligible? | Required Shot List |');
  photoLines.push('| :--- | :---: | :--- | :--- |');

  const deptCounts = new Map<Stage4DepartmentId, { label: string; count: number }>();
  for (const p of pendingPhotos) {
    const cur = deptCounts.get(p.departmentId) || { label: p.departmentLabel, count: 0 };
    cur.count += 1;
    deptCounts.set(p.departmentId, cur);
  }
  for (const [deptId, info] of deptCounts.entries()) {
    const g = VENDOR_PHOTO_GUIDANCE[deptId];
    photoLines.push(`| ${info.label} | ${info.count} | ${g.eligible} | ${g.shots} |`);
  }

  photoLines.push('', `## C. Complete Product-Wise Pending Photography Checklist (${pendingPhotos.length} SKUs)`, '');
  photoLines.push('| # | Batch | ID | SKU | Department | Subcategory | Product Name | Primary Color(s) | Vendor Photo Eligible | Required Shots | Status |');
  photoLines.push('| :---: | :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |');

  pendingPhotos.forEach((p, i) => {
    const g = VENDOR_PHOTO_GUIDANCE[p.departmentId];
    photoLines.push(
      `| ${i + 1} | B${p.batchNumber} | ${p.id} | ${p.sku} | ${p.departmentLabel} | ${p.subCategory} | ${p.name} | ${p.colors.join(', ')} | ${g.eligible} | ${g.shots} | PENDING |`
    );
  });

  fs.writeFileSync(path.join(OUT_DIR, 'PHOTOGRAPHY-CHECKLIST.md'), photoLines.join('\n'), 'utf8');

  // 2. Vendor Verification Sheet CSV (all 345 SKUs)
  const csvHeader = [
    'Batch',
    'ID',
    'SKU',
    'Department',
    'CategoryKey',
    'SubCategory',
    'ProductName',
    'Gender',
    'IndicativeMRP_Unverified',
    'IndicativeSellingPrice_Unverified',
    'PriceStatus',
    'Material',
    'Colors',
    'Sizes',
    'ConfirmedStock',
    'ImageStatus',
    'StudioAuditNote',
    'VendorPhotoEligible',
    'MissingSpecifications',
    'ActivationStatus'
  ].join(',');

  const studioMap = new Map(STUDIO_VERIFICATIONS.map((s) => [s.id, s]));
  const csvRows = [csvHeader];
  for (const p of STAGE4_EXPANSION_BATCHES) {
    const g = VENDOR_PHOTO_GUIDANCE[p.departmentId];
    const st = studioMap.get(p.id);
    csvRows.push(
      [
        `Batch ${p.batchNumber}`,
        p.id,
        p.sku,
        p.departmentLabel,
        p.category,
        p.subCategory,
        p.name,
        p.gender,
        p.originalPrice,
        p.proposedPrice,
        p.priceStatus,
        p.material,
        p.colors.join(' / '),
        p.sizes.join(' / '),
        p.stockQuantity,
        p.imageStatus,
        st ? st.verdict : 'PENDING_PHOTO',
        g.eligible,
        getMissingSpecsList(p).join('; '),
        'PENDING'
      ]
        .map(csvCell)
        .join(',')
    );
  }
  fs.writeFileSync(path.join(OUT_DIR, 'VENDOR-VERIFICATION-SHEET.csv'), csvRows.join('\n'), 'utf8');

  // 3. Six Controlled Activation Manifests (Batch 1..6)
  for (const meta of STAGE4_BATCH_SUMMARY) {
    const items = STAGE4_EXPANSION_BATCHES.filter((p) => p.batchNumber === meta.batch);
    const verifiedImagesInBatch = items.filter((p) => p.imageStatus === 'verified_local_asset').length;
    const pendingImagesInBatch = items.length - verifiedImagesInBatch;
    const manifest = {
      schemaVersion: '1.0',
      phase: 'Phase 75',
      batchNumber: meta.batch,
      batchLabel: meta.label,
      departments: meta.departments,
      generatedAt: new Date().toISOString(),
      activationAllowed: false,
      dbWritePerformed: false,
      targetEnvironment: 'STAGING_ONLY_UNTIL_APPROVED',
      summary: {
        totalProducts: items.length,
        readyCount: 0,
        pendingCount: items.length,
        studioImagesPresent: verifiedImagesInBatch,
        pendingImagesCount: pendingImagesInBatch
      },
      requiredPreActivationCommand: `npx tsx scripts/validate-pre-activation.ts --batch=${meta.batch}`,
      products: items.map((p) => {
        const st = studioMap.get(p.id);
        const blockers: string[] = [];
        if (p.imageStatus !== 'verified_local_asset') blockers.push('MISSING_IMAGE');
        if (st) blockers.push(`STUDIO_IMAGE_REVIEW:${st.verdict}`);
        blockers.push('UNVERIFIED_PRICING', 'UNCONFIRMED_STOCK', 'MISSING_VENDOR_COMPLIANCE_SPECS');
        return {
          id: p.id,
          sku: p.sku,
          department: p.departmentLabel,
          category: p.category,
          subCategory: p.subCategory,
          name: p.name,
          isActive: false,
          inStock: false,
          stockQuantity: 0,
          indicativeMrpUnverified: p.originalPrice,
          indicativeSellingPriceUnverified: p.proposedPrice,
          priceStatus: p.priceStatus,
          imageStatus: p.imageStatus,
          primaryImage: p.primaryImage,
          missingSpecs: getMissingSpecsList(p),
          activationStatus: 'PENDING',
          blockers
        };
      })
    };
    fs.writeFileSync(path.join(OUT_DIR, `batch-${meta.batch}-manifest.json`), JSON.stringify(manifest, null, 2), 'utf8');
  }

  console.log(`Generated Phase 75 artefacts in ${OUT_DIR}:`);
  console.log(`  - PHOTOGRAPHY-CHECKLIST.md (${STUDIO_VERIFICATIONS.length} studio audited + ${pendingPhotos.length} pending rows)`);
  console.log(`  - VENDOR-VERIFICATION-SHEET.csv (${STAGE4_EXPANSION_BATCHES.length} rows)`);
  console.log('  - batch-1-manifest.json .. batch-6-manifest.json (6 controlled manifests, activationAllowed: false)');
}

main();
