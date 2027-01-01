import fs from 'node:fs';
import path from 'node:path';
import { ORDERED_CATEGORIES } from '../src/data/categories';
import { buildAdditiveSyncPlan } from '../src/data/historicalCatalogSync';

interface ProductLike {
  id: string;
  sku?: string;
  name: string;
  category: string;
  subCategory?: string;
  discountPrice?: number;
  originalPrice?: number;
  primaryImage?: string;
  secondaryImage?: string;
  images?: string[];
}

const LIVE_API_URL = 'https://vyora-api-b2xc.onrender.com/api/products';
const OUT_DIR = path.join(process.cwd(), 'docs', 'phase77');

const norm = (u: string) => u.trim().split('?')[0].toLowerCase();
const shortFile = (u: string) => u.trim().split('?')[0].split('/').pop() || u;
const escapeMd = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');

type OverlapClass =
  | 'INCORRECT_IMAGE_ASSIGNMENT'
  | 'GALLERY_CONTAMINATION'
  | 'SHARED_ASSET_DISTINCT_PRODUCT'
  | 'SAME_PRODUCT_DUPLICATE';

const PRIORITY_OVERRIDE: Record<string, { liveId: string; cls: OverlapClass; reason: string; action: string }> = {
  'vyo-stat-04': {
    liveId: 'vyo-stat-02',
    cls: 'INCORRECT_IMAGE_ASSIGNMENT',
    reason: 'Image filename (`monkey-mischiefs-hand-painted-pen-stand-in-metal-9-inch_1.jpg`) depicts a metal pen stand / desk organizer, NOT a solid brass fountain pen & ink set.',
    action: 'HIGH PRIORITY — Obtain separate genuine shoots for both `vyo-stat-02` (live) and `vyo-stat-04` (historical). Do not mark corrected until verified.'
  },
  'vyo-hist-fit-02': {
    liveId: 'vyo-fit-02',
    cls: 'GALLERY_CONTAMINATION',
    reason: 'Cork yoga mat image (`scoria-botanicals-cork-yoga-mat...jpg`) appears inside gallery of live *Hammered Pure Tamba Copper Hydration Flask 1L*.',
    action: 'HIGH PRIORITY — Replace live `vyo-fit-02` contaminated gallery slot with genuine copper bottle shots; capture unique cork mat photos for `vyo-hist-fit-02`.'
  },
  'vyo-hist-fash-03': {
    liveId: 'vyo-fash-02',
    cls: 'GALLERY_CONTAMINATION',
    reason: 'Historical flared Anarkali primary (`1_de75a08f...jpg`) appears inside gallery of live straight kurta set (`vyo-fash-02`).',
    action: 'Verify live `vyo-fash-02` gallery contents and capture dedicated full-length flared Anarkali photos for `vyo-hist-fash-03`.'
  },
  'vyo-essen-04': {
    liveId: 'vyo-ess-01',
    cls: 'GALLERY_CONTAMINATION',
    reason: 'Same Ashwagandha A2 Gir Cow Ghee formulation sharing a secondary gallery image (`ashwagandhagheelisting-01.jpg`).',
    action: 'Keep historical `vyo-essen-04` archived unless vendor confirms distinct jar size/packaging with genuine FSSAI-labelled photos.'
  },
  'vyo-bags-08': {
    liveId: 'vyo-bags-03',
    cls: 'SHARED_ASSET_DISTINCT_PRODUCT',
    reason: 'Messenger satchel (₹6,299) vs canvas & saddle leather work tote (₹4,499) share `16_fd913f53...jpg`.',
    action: 'Obtain unique genuine studio shots for both bag silhouettes before activating `vyo-bags-08`.'
  },
  'vyo-fash-05': {
    liveId: 'vyo-men-03',
    cls: 'SHARED_ASSET_DISTINCT_PRODUCT',
    reason: 'Handspun khadi kurta set vs Lucknowi Chikankari mulberry silk kurta set share `ka-1012-e101-07.jpg`.',
    action: 'Verify genuine fabric composition and shoot dedicated photos for both kurtas.'
  },
  'vyo-fash-09': {
    liveId: 'vyo-fash-02',
    cls: 'SHARED_ASSET_DISTINCT_PRODUCT',
    reason: 'Jaipuri Bandhani Chanderi silk suit set (₹5,799) vs Chanderi tissue gold-border kurta set (₹5,499) share `4_1880ab87...jpg`.',
    action: 'Confirm which physical garment `4_1880ab87...jpg` depicts; shoot authentic Bandhani suit set separately.'
  },
  'vyo-hist-beauty-02': {
    liveId: 'vyo-beauty-03',
    cls: 'SHARED_ASSET_DISTINCT_PRODUCT',
    reason: 'Kannauj rose water & sandalwood mist (₹899) vs Pushkar damask rose & vetiver mist (₹999) share `1rosewater1.jpg`.',
    action: 'Inspect real printed bottle label first; obtain separate authentic bottle + rear INCI/MRP compliance photos (zero fake labels).'
  },
  'vyo-hist-foot-01': {
    liveId: 'vyo-foot-02',
    cls: 'SHARED_ASSET_DISTINCT_PRODUCT',
    reason: 'Zardozi handcrafted leather mojaris (₹2,499) vs Jodhpur hand-sewn tan leather mojaris (₹3,299) share `dsc_9710.jpg`.',
    action: 'Capture close-up Zardozi embroidery vs plain hand-sewn leather shots for both products separately.'
  }
};

interface ShotSpec {
  id: string;
  scope: 'LIVE' | 'HISTORICAL';
  name: string;
  category: string;
  issue: string;
  shots: string[];
  complianceNote: string;
}

const PHOTOGRAPHY_SHOTLIST: ShotSpec[] = [
  {
    id: 'vyo-stat-04', scope: 'HISTORICAL', name: 'Hand-Painted Folk Art Wrought-Iron & Wood Desk Organizer', category: 'stationery',
    issue: 'INCORRECT_IMAGE_ASSIGNMENT (current image shared with live `vyo-stat-02`)',
    shots: ['Front 3/4 hero showing compartments & folk painting', 'Top-down compartment layout with real pens/stationery scale', 'Side & back welded iron/wood finish detail', 'Close-up hand-painted enamel artwork & smooth edge weld', 'Protective box/packaging shot'],
    complianceNote: 'Show actual product proportions (no misleading wide-angle distortion).'
  },
  {
    id: 'vyo-stat-02', scope: 'LIVE', name: 'Solid Brass Atelier Fountain Pen & Ink Set', category: 'stationery',
    issue: 'INCORRECT_IMAGE_ASSIGNMENT (live product currently displays a pen stand image)',
    shots: ['Hero flat-lay: uncapped brass fountain pen + ink bottle + presentation case', 'Close-up nib engraving & feed assembly', 'Closed pen beside ruler for scale', 'Open gift box interior & converter/cartridge contents', 'Writing sample on cotton paper'],
    complianceNote: 'Verify authentic brand/packaging markings before replacing live image.'
  },
  {
    id: 'vyo-hist-fit-02', scope: 'HISTORICAL', name: 'Botanical Meadow 6mm Extra-Thick Organic Cork Yoga Mat', category: 'fitness',
    issue: 'GALLERY_CONTAMINATION (image leaked into live `vyo-fit-02` gallery)',
    shots: ['Full overhead unrolled mat showing complete botanical print & dimensions', 'Macro cork surface texture & 6mm thickness edge profile with ruler', 'Underside natural rubber anti-slip grip close-up', 'Rolled mat with carry strap / packaging sleeve'],
    complianceNote: 'Genuine mat print & exact thickness only; do not apply fake eco badges.'
  },
  {
    id: 'vyo-fit-02', scope: 'LIVE', name: 'Hammered Pure Tamba Copper Hydration Flask (1L)', category: 'fitness',
    issue: 'GALLERY_CONTAMINATION (live Copper Flask gallery contains yoga mat image)',
    shots: ['Clean front hero showing hammered copper finish & cap', 'Open neck & threaded leak-proof silicone gasket close-up', 'Interior unlined pure copper inspection shot', 'Height/volume comparison beside standard glass', 'Care card & real kraft box packaging'],
    complianceNote: 'Never add unverified purity stamps; photograph actual factory seal/box.'
  },
  {
    id: 'vyo-bags-08', scope: 'HISTORICAL', name: 'Heritage Weave Full-Grain Leather Architect Messenger Satchel', category: 'bags',
    issue: 'SHARED_ASSET_DISTINCT_PRODUCT (shares primary photo with live `vyo-bags-03`)',
    shots: ['Front straight-on hero with flap closed', 'Back view with luggage pass-through / zip pocket', 'Side gusset & brass buckle hardware close-up', 'Open interior with padded laptop sleeve & organizer slots', 'Crossbody strap scale shot on neutral stand'],
    complianceNote: 'Confirm full-grain leather grain macro from actual inventory batch.'
  },
  {
    id: 'vyo-bags-03', scope: 'LIVE', name: 'Jaipur Canvas & Saddle Leather Work Tote', category: 'bags',
    issue: 'SHARED_ASSET_DISTINCT_PRODUCT (shares primary photo with `vyo-bags-08`)',
    shots: ['Front hero upright canvas & leather tote', 'Back clean panel view', 'Close-up canvas weave, leather trim stitching & base studs', 'Open top zipper & inner pocket compartment layout', 'Shoulder drop scale photo'],
    complianceNote: 'Ensure exact live SKU colorways match photographed leather tone.'
  },
  {
    id: 'vyo-fash-05', scope: 'HISTORICAL', name: "Pure Handspun Khadi Men's Festive Kurta Set", category: 'fashion',
    issue: 'SHARED_ASSET_DISTINCT_PRODUCT (shares primary photo with live `vyo-men-03`)',
    shots: ['Full-length front hero (kurta + matching bottom)', 'Full back view showing drape & shoulder fit', 'Macro handspun khadi slub weave close-up', 'Mandarin collar, placket & cuff button detail', 'Actual garment care/handloom tag (if issued — never fabricated)'],
    complianceNote: 'Never fabricate Handloom/Khadi certification tags.'
  },
  {
    id: 'vyo-men-03', scope: 'LIVE', name: 'Lucknowi Chikankari Mulberry Silk Kurta Set', category: 'fashion',
    issue: 'SHARED_ASSET_DISTINCT_PRODUCT (shares primary photo with `vyo-fash-05`)',
    shots: ['Full-length front hero highlighting Chikankari embroidery density', 'Full back view', 'Macro hand-embroidery stitchwork on mulberry silk sheen', 'Neckline, sleeve border & side slit finishing detail', 'Included matching bottom & silk lining close-up'],
    complianceNote: 'Confirm true fabric finish under neutral daylight (avoid oversaturation).'
  },
  {
    id: 'vyo-fash-09', scope: 'HISTORICAL', name: 'Pavitra Jaipuri Bandhani Chanderi Silk Suit Set', category: 'fashion',
    issue: 'SHARED_ASSET_DISTINCT_PRODUCT (shares primary photo with live `vyo-fash-02`)',
    shots: ['Full 3-piece flat-lay/drape: Bandhani kurta, bottom & dupatta', 'Front hero silhouette', 'Back silhouette', 'Macro Bandhani tie-dye knot texture & border work', 'Dupatta corner tassel & Chanderi sheen close-up'],
    complianceNote: 'Ensure authentic Bandhani motifs rather than printed imitation.'
  },
  {
    id: 'vyo-fash-02', scope: 'LIVE', name: 'Chanderi Tissue Gold-Border Kurta Set', category: 'fashion',
    issue: 'SHARED_ASSET_DISTINCT_PRODUCT + GALLERY_CONTAMINATION (overlaps `vyo-fash-09` & `vyo-hist-fash-03`)',
    shots: ['Full-length front hero showing straight kurta & gold tissue border', 'Back view confirming silhouette is straight kurta (not Anarkali)', 'Macro Chanderi tissue weave & metallic border edge', 'Bottom hem & dupatta flat-lay', 'Actual garment care label'],
    complianceNote: 'Confirm and remove any Anarkali gallery images after replacement upload.'
  },
  {
    id: 'vyo-hist-fash-03', scope: 'HISTORICAL', name: 'Chanderi Silk Flared Anarkali with Zari Yoke', category: 'fashion',
    issue: 'GALLERY_CONTAMINATION (primary image appears in live `vyo-fash-02` gallery)',
    shots: ['Full-length front hero emphasizing flared kalidar skirt volume', 'Full back view', 'Close-up embroidered zari yoke & neckline', 'Hemline border & inner lining detail', 'Dupatta drape shot'],
    complianceNote: 'Must unmistakably show flared Anarkali silhouette.'
  },
  {
    id: 'vyo-hist-beauty-02', scope: 'HISTORICAL', name: 'Kannauj Rose Water & Sandalwood Mist (200ml)', category: 'beauty',
    issue: 'SHARED_ASSET_DISTINCT_PRODUCT (shares primary photo with live `vyo-beauty-03`)',
    shots: ['Front hero showing real printed 200ml bottle label (Rose Water & Sandalwood)', 'Rear real label panel: INCI ingredients, MRP, batch, expiry & mfg license', 'Fine spray nozzle & cap detail', 'Outer carton packaging (front & back)'],
    complianceNote: 'STRICT: Real printed manufacturer labels only — NEVER generate fake labels or AYUSH/GMP logos.'
  },
  {
    id: 'vyo-beauty-03', scope: 'LIVE', name: 'Pushkar Damask Rose & Vetiver Facial Mist', category: 'beauty',
    issue: 'SHARED_ASSET_DISTINCT_PRODUCT (shares primary photo with `vyo-hist-beauty-02`)',
    shots: ['Front hero showing real printed Pushkar Damask Rose & Vetiver label', 'Rear compliance label panel (INCI, MRP, batch, expiry, mfg address)', 'Atomizer spray nozzle close-up', 'Outer packaging carton'],
    complianceNote: 'Verify printed formula matches live Pushkar/Vetiver title — zero mock labels.'
  },
  {
    id: 'vyo-hist-foot-01', scope: 'HISTORICAL', name: 'Jharokha Zardozi Handcrafted Leather Mojaris', category: 'footwear',
    issue: 'SHARED_ASSET_DISTINCT_PRODUCT (shares primary photo with live `vyo-foot-02`)',
    shots: ['3/4 pair hero showing embroidered Zardozi vamp clearly', 'Top-down pair view displaying insole cushioning', 'Side profile showing stitched heel & curved toe', 'Close-up Zardozi thread/bead craftsmanship', 'Bottom anti-slip leather/rubber sole shot'],
    complianceNote: 'Show exact stitch finish and genuine sole material.'
  },
  {
    id: 'vyo-foot-02', scope: 'LIVE', name: 'Jodhpur Hand-Sewn Tan Leather Mojaris', category: 'footwear',
    issue: 'SHARED_ASSET_DISTINCT_PRODUCT (shares primary photo with `vyo-hist-foot-01`)',
    shots: ['3/4 pair hero highlighting plain hand-sewn tan leather craft', 'Top-down view of leather lining & padded footbed', 'Side profile & heel counter stitching', 'Macro vegetable-tanned leather grain & welt stitch', 'Bottom sole grip view'],
    complianceNote: 'Distinguish clearly from Zardozi embroidered variant.'
  },
  {
    id: 'vyo-jewel-08', scope: 'HISTORICAL', name: 'Celeste 925 Sterling Silver Solitaire Tennis Bracelet', category: 'jewellery',
    issue: 'BROKEN_URL_REMOVED (dead 404 slot `SSB134_IG.jpg` cleaned from historical `src/data/products.ts`; 3 remaining URLs HTTP 200 OK)',
    shots: ['Optional replacement for removed 3rd slot: genuine wrist lifestyle/scale shot in daylight', 'Clasp safety latch & 925 hallmark stamp macro (real stamp only)'],
    complianceNote: 'Never fabricate 925 hallmark stamps or warranty certificates.'
  }
];

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const res = await fetch(LIVE_API_URL);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching live products`);
  const data = await res.json();
  const liveProducts: ProductLike[] = Array.isArray(data) ? data : data.products || [];

  const liveByNorm = new Map<string, { prod: ProductLike; field: string }[]>();
  for (const lp of liveProducts) {
    const add = (u: string | undefined, field: string) => {
      if (!u || !u.trim()) return;
      const n = norm(u);
      const arr = liveByNorm.get(n) || [];
      arr.push({ prod: lp, field });
      liveByNorm.set(n, arr);
    };
    add(lp.primaryImage, 'primaryImage');
    add(lp.secondaryImage, 'secondaryImage');
    (lp.images || []).forEach((u, i) => add(u, `images[${i}]`));
  }

  const plan = buildAdditiveSyncPlan(liveProducts as any, ORDERED_CATEGORIES.map((c) => c.id));
  const histEntries = [...(plan.directInserts || []), ...(plan.collisionRemappedInserts || [])].map((e) => ({
    targetId: e.targetId,
    origId: e.originalHistoricalId,
    strategy: e.strategy,
    product: e.product as ProductLike
  }));

  interface PairRecord {
    histTargetId: string;
    histOrigId: string;
    histName: string;
    histCategory: string;
    histPrice?: number;
    liveId: string;
    liveName: string;
    liveCategory: string;
    livePrice?: number;
    sharedFileCount: number;
    sampleFile: string;
    primaryBoth: boolean;
    classification: OverlapClass;
    rationale: string;
    recommendedAction: string;
  }

  const pairs = new Map<string, PairRecord>();

  for (const he of histEntries) {
    const p = he.product;
    const hRefs: { norm: string; field: string; raw: string }[] = [];
    const add = (u: string | undefined, field: string) => {
      if (!u || !u.trim()) return;
      hRefs.push({ norm: norm(u), field, raw: u.trim() });
    };
    add(p.primaryImage, 'primaryImage');
    add(p.secondaryImage, 'secondaryImage');
    (p.images || []).forEach((u, i) => add(u, `images[${i}]`));

    const seenPairFiles = new Map<string, Set<string>>();
    for (const hr of hRefs) {
      const hits = liveByNorm.get(hr.norm);
      if (!hits) continue;
      for (const lh of hits) {
        const key = `${he.targetId}::${lh.prod.id}`;
        const set = seenPairFiles.get(key) || new Set<string>();
        set.add(hr.norm);
        seenPairFiles.set(key, set);

        const ov = PRIORITY_OVERRIDE[he.targetId] || PRIORITY_OVERRIDE[he.origId];
        const isPrimaryBoth = hr.field === 'primaryImage' && lh.field === 'primaryImage';
        const existing = pairs.get(key);
        if (!existing) {
          const cls: OverlapClass = ov && ov.liveId === lh.prod.id
            ? ov.cls
            : isPrimaryBoth
            ? 'SAME_PRODUCT_DUPLICATE'
            : 'GALLERY_CONTAMINATION';
          pairs.set(key, {
            histTargetId: he.targetId,
            histOrigId: he.origId,
            histName: p.name,
            histCategory: p.category,
            histPrice: p.discountPrice,
            liveId: lh.prod.id,
            liveName: lh.prod.name,
            liveCategory: lh.prod.category,
            livePrice: lh.prod.discountPrice,
            sharedFileCount: set.size,
            sampleFile: shortFile(hr.raw),
            primaryBoth: isPrimaryBoth,
            classification: cls,
            rationale: ov && ov.liveId === lh.prod.id
              ? ov.reason
              : isPrimaryBoth
              ? `Same core product line / primary studio photo (\`${shortFile(hr.raw)}\`) between historical and live catalog.`
              : `Shared gallery asset (\`${shortFile(hr.raw)}\`) detected outside primary-to-primary match.`,
            recommendedAction: ov && ov.liveId === lh.prod.id
              ? ov.action
              : isPrimaryBoth
              ? 'Keep historical row ARCHIVED to avoid duplicate storefront listings; preserve live product untouched.'
              : 'Audit gallery attachment and remove mismatched image only after replacement is verified.'
          });
        } else {
          existing.sharedFileCount = set.size;
          if (isPrimaryBoth) existing.primaryBoth = true;
        }
      }
    }
  }

  const pairList = Array.from(pairs.values()).sort((a, b) => {
    const order: Record<OverlapClass, number> = {
      INCORRECT_IMAGE_ASSIGNMENT: 0,
      GALLERY_CONTAMINATION: 1,
      SHARED_ASSET_DISTINCT_PRODUCT: 2,
      SAME_PRODUCT_DUPLICATE: 3
    };
    return order[a.classification] - order[b.classification] || a.histTargetId.localeCompare(b.histTargetId);
  });

  // 1. ALL-34-OVERLAP-CLASSIFICATIONS.md
  const cLines: string[] = [
    '# VYORA — Phase 77 Complete Classification of All 34 Historical/Live Overlap Pairs',
    '',
    `**Total distinct overlapping pairs:** **${pairList.length}**`,
    `- \`INCORRECT_IMAGE_ASSIGNMENT\`: **${pairList.filter((p) => p.classification === 'INCORRECT_IMAGE_ASSIGNMENT').length}**`,
    `- \`GALLERY_CONTAMINATION\`: **${pairList.filter((p) => p.classification === 'GALLERY_CONTAMINATION').length}**`,
    `- \`SHARED_ASSET_DISTINCT_PRODUCT\`: **${pairList.filter((p) => p.classification === 'SHARED_ASSET_DISTINCT_PRODUCT').length}**`,
    `- \`SAME_PRODUCT_DUPLICATE\`: **${pairList.filter((p) => p.classification === 'SAME_PRODUCT_DUPLICATE').length}**`,
    '',
    '**All items remain `PENDING` — zero images marked corrected until genuine replacement assets are physically verified.**',
    '',
    '| # | Classification | Hist Target ID | Hist Product (₹) | Live ID | Live Product (₹) | Shared Files | Primary Match? | Rationale & Recommended Action |',
    '| :---: | :--- | :--- | :--- | :--- | :--- | :---: | :---: | :--- |'
  ];
  pairList.forEach((p, idx) => {
    cLines.push(
      `| ${idx + 1} | **${p.classification}** | \`${p.histTargetId}\` | ${escapeMd(p.histName)} (₹${p.histPrice ?? '—'}) | \`${p.liveId}\` | ${escapeMd(p.liveName)} (₹${p.livePrice ?? '—'}) | ${p.sharedFileCount} | ${p.primaryBoth ? 'YES' : 'NO'} | ${escapeMd(p.rationale)} — *${escapeMd(p.recommendedAction)}* |`
    );
  });
  fs.writeFileSync(path.join(OUT_DIR, 'ALL-34-OVERLAP-CLASSIFICATIONS.md'), cLines.join('\n'), 'utf8');

  // 2. PRODUCT-PHOTOGRAPHY-SHOTLIST.md
  const sLines: string[] = [
    '# VYORA — Phase 77 Product-Wise Genuine Photography Shot List',
    '',
    '**Hard Integrity Rule:** Never assign a photo unless the physical product identity is verified. Never fabricate brand logos, manufacturer labels, AYUSH/FSSAI/BIS/hallmark stamps, or compliance packaging.',
    '',
    `Covered SKUs: **${PHOTOGRAPHY_SHOTLIST.length}** (**15** priority overlap products + **1** broken-slot replacement optional shot for \`vyo-jewel-08\`).`,
    ''
  ];
  for (const spec of PHOTOGRAPHY_SHOTLIST) {
    sLines.push(`## \`${spec.id}\` (${spec.scope}) — ${spec.name}`);
    sLines.push(`- **Category:** ${spec.category}`);
    sLines.push(`- **Issue:** ${spec.issue}`);
    sLines.push(`- **Status:** \`PENDING_GENUINE_ASSET\``);
    sLines.push(`- **Required Shots:**`);
    spec.shots.forEach((sh) => sLines.push(`  - [ ] ${sh}`));
    sLines.push(`- **Compliance / Verification Note:** ${spec.complianceNote}`, '');
  }
  fs.writeFileSync(path.join(OUT_DIR, 'PRODUCT-PHOTOGRAPHY-SHOTLIST.md'), sLines.join('\n'), 'utf8');

  // 3. PROPOSED-REPLACEMENT-ASSET-MANIFEST.json
  const manifest = {
    schemaVersion: '1.0',
    phase: 'Phase 77',
    generatedAt: new Date().toISOString(),
    liveMutationAllowed: false,
    dbWritePerformed: false,
    stage4ProductsActivated: 0,
    phase72ReviewProductsStatus: 'PENDING_VERIFICATION',
    summary: {
      totalAffectedAssetsInShotlist: PHOTOGRAPHY_SHOTLIST.length,
      totalOverlapPairsClassified: pairList.length,
      incorrectImageAssignments: pairList.filter((p) => p.classification === 'INCORRECT_IMAGE_ASSIGNMENT').length,
      galleryContaminationCases: pairList.filter((p) => p.classification === 'GALLERY_CONTAMINATION').length,
      sharedAssetsDistinctProducts: pairList.filter((p) => p.classification === 'SHARED_ASSET_DISTINCT_PRODUCT').length,
      sameProductDuplicates: pairList.filter((p) => p.classification === 'SAME_PRODUCT_DUPLICATE').length,
      markedCorrected: 0
    },
    items: PHOTOGRAPHY_SHOTLIST.map((s) => ({
      productId: s.id,
      scope: s.scope,
      productName: s.name,
      category: s.category,
      issue: s.issue,
      requiredShots: s.shots,
      complianceNote: s.complianceNote,
      replacementAssetPaths: [],
      status: 'PENDING_GENUINE_ASSET',
      markedCorrected: false
    }))
  };
  fs.writeFileSync(path.join(OUT_DIR, 'PROPOSED-REPLACEMENT-ASSET-MANIFEST.json'), JSON.stringify(manifest, null, 2), 'utf8');

  console.log(`Generated Phase 77 deliverables in ${OUT_DIR}:`);
  console.log(`  - ALL-34-OVERLAP-CLASSIFICATIONS.md (${pairList.length} pairs)`);
  console.log(`  - PRODUCT-PHOTOGRAPHY-SHOTLIST.md (${PHOTOGRAPHY_SHOTLIST.length} products)`);
  console.log('  - PROPOSED-REPLACEMENT-ASSET-MANIFEST.json (markedCorrected: 0)');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
