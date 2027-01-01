import fs from 'node:fs';
import path from 'node:path';
import { ORDERED_CATEGORIES } from '../src/data/categories';
import { INITIAL_PRODUCTS } from '../src/data/products';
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
  colorImages?: Record<string, string>;
  colorHoverImages?: Record<string, string>;
  colorGalleries?: Record<string, string[]>;
}

interface UrlRef {
  url: string;
  norm: string;
  field: string;
}

const LIVE_API_URL = 'https://vyora-api-b2xc.onrender.com/api/products';
const OUT_DIR = path.join(process.cwd(), 'docs', 'phase76');

function normUrl(u: string): string {
  return u.trim().split('?')[0].toLowerCase();
}

function collectUrlRefs(p: ProductLike): UrlRef[] {
  const refs: UrlRef[] = [];
  const add = (u: string | undefined, field: string) => {
    if (!u || !u.trim()) return;
    refs.push({ url: u.trim(), norm: normUrl(u), field });
  };
  add(p.primaryImage, 'primaryImage');
  add(p.secondaryImage, 'secondaryImage');
  (p.images || []).forEach((u, i) => add(u, `images[${i}]`));
  if (p.colorImages) {
    Object.entries(p.colorImages).forEach(([k, u]) => add(u, `colorImages.${k}`));
  }
  if (p.colorHoverImages) {
    Object.entries(p.colorHoverImages).forEach(([k, u]) => add(u, `colorHoverImages.${k}`));
  }
  if (p.colorGalleries) {
    Object.entries(p.colorGalleries).forEach(([k, list]) => {
      (list || []).forEach((u, i) => add(u, `colorGalleries.${k}[${i}]`));
    });
  }
  return refs;
}

/** Collect unique URLs strictly from primaryImage, secondaryImage, and images[] (standard catalogue set). */
function collectCoreRefs(p: ProductLike): UrlRef[] {
  const refs: UrlRef[] = [];
  const add = (u: string | undefined, field: string) => {
    if (!u || !u.trim()) return;
    refs.push({ url: u.trim(), norm: normUrl(u), field });
  };
  add(p.primaryImage, 'primaryImage');
  add(p.secondaryImage, 'secondaryImage');
  (p.images || []).forEach((u, i) => add(u, `images[${i}]`));
  return refs;
}

type OverlapClass =
  | 'INCORRECT_IMAGE_ASSIGNMENT'
  | 'GALLERY_CONTAMINATION'
  | 'SHARED_ASSET_DISTINCT_PRODUCT'
  | 'SAME_PRODUCT_DUPLICATE';

const PRIORITY_CLASSIFICATIONS: Record<string, { classification: OverlapClass; liveId: string; rationale: string; replacementSpec: string; adminAction: string }> = {
  'vyo-stat-04': {
    classification: 'INCORRECT_IMAGE_ASSIGNMENT',
    liveId: 'vyo-stat-02',
    rationale: 'Image filename `monkey-mischiefs-hand-painted-pen-stand-in-metal-9-inch_1.jpg` literally depicts a hand-painted metal pen stand / desk organizer, matching historical `vyo-stat-04` rather than live `vyo-stat-02` (*Solid Brass Atelier Fountain Pen & Ink Set*).',
    replacementSpec: 'Shoot/obtain separate studio assets: (1) Solid brass fountain pen + ink bottle for live `vyo-stat-02`; (2) Distinct clean studio photo of folk-art wrought-iron & wood desk organizer for historical `vyo-stat-04`.',
    adminAction: 'HIGH PRIORITY — Verify live `vyo-stat-02` imagery in Admin immediately; replace live image only after vendor confirms actual fountain pen photo.'
  },
  'vyo-hist-fit-02': {
    classification: 'GALLERY_CONTAMINATION',
    liveId: 'vyo-fit-02',
    rationale: 'Cork yoga mat image (`scoria-botanicals-cork-yoga-mat...jpg`) appears inside the gallery of live `vyo-fit-02` (*Hammered Pure Tamba Copper Hydration Flask 1L*), which is a completely unrelated product category.',
    replacementSpec: 'Clean cork yoga mat gallery photos (unrolled mat, close-up cork grip, rolled with strap) for historical `vyo-hist-fit-02`; copper bottle lifestyle/interior shots for live `vyo-fit-02`.',
    adminAction: 'HIGH PRIORITY — Remove cork yoga mat image(s) from live `vyo-fit-02` gallery once verified copper bottle gallery replacements are uploaded.'
  },
  'vyo-bags-08': {
    classification: 'SHARED_ASSET_DISTINCT_PRODUCT',
    liveId: 'vyo-bags-03',
    rationale: 'Historical `vyo-bags-08` (*Architect Messenger Satchel*, ₹6,299) vs live `vyo-bags-03` (*Jaipur Canvas & Saddle Leather Work Tote*, ₹4,499) share primary vendor photo (`16_fd913f53...jpg`) despite different bag silhouettes & price tiers.',
    replacementSpec: 'Unique messenger satchel front, side gusset, flap/strap interior, and laptop fit shots distinct from live work tote.',
    adminAction: 'Verify with leather supplier whether these are separate physical SKUs; keep `vyo-bags-08` inactive until unique imagery is approved.'
  },
  'vyo-fash-05': {
    classification: 'SHARED_ASSET_DISTINCT_PRODUCT',
    liveId: 'vyo-men-03',
    rationale: 'Historical `vyo-fash-05` (*Pure Handspun Khadi Men\'s Festive Kurta Set*) vs live `vyo-men-03` (*Lucknowi Chikankari Mulberry Silk Kurta Set*) share `ka-1012-e101-07.jpg` despite different fabrics (khadi vs mulberry silk chikankari).',
    replacementSpec: 'Authentic handspun khadi texture close-up, front/back full kurta & pajama silhouette, weave mark/label photo.',
    adminAction: 'Confirm fabric composition & Handloom certificate before replacing image; keep inactive until verified.'
  },
  'vyo-fash-09': {
    classification: 'SHARED_ASSET_DISTINCT_PRODUCT',
    liveId: 'vyo-fash-02',
    rationale: 'Historical `vyo-fash-09` (*Pavitra Jaipuri Bandhani Chanderi Silk Suit Set*, ₹5,799) vs live `vyo-fash-02` (*Chanderi Tissue Gold-Border Kurta Set*, ₹5,499) share `4_1880ab87...jpg` despite distinct tie-dye Bandhani vs tissue weave descriptions.',
    replacementSpec: 'Authentic Bandhani Chanderi suit set hero, dupatta pattern close-up, neckline embroidery detail, back view.',
    adminAction: 'Confirm whether live `vyo-fash-02` matches its gold tissue photo; hold `vyo-fash-09` pending dedicated Bandhani shoot.'
  },
  'vyo-hist-fash-03': {
    classification: 'GALLERY_CONTAMINATION',
    liveId: 'vyo-fash-02',
    rationale: 'Historical `vyo-hist-fash-03` (*Chanderi Silk Flared Anarkali with Zari Yoke*, ₹4,999) primary image (`1_de75a08f...jpg`) appears inside the secondary/gallery array of live `vyo-fash-02` (*Chanderi Tissue Gold-Border Kurta Set*, ₹5,499).',
    replacementSpec: 'Dedicated flared Anarkali full-length spin/flare view, zari yoke close-up, dupatta drape, and hem border shot.',
    adminAction: 'Verify whether `1_de75a08f...jpg` inside live `vyo-fash-02` gallery actually shows the straight kurta set or an Anarkali; remove if mismatched.'
  },
  'vyo-hist-beauty-02': {
    classification: 'SHARED_ASSET_DISTINCT_PRODUCT',
    liveId: 'vyo-beauty-03',
    rationale: 'Historical `vyo-hist-beauty-02` (*Kannauj Rose Water & Sandalwood Mist 200ml*, ₹899) vs live `vyo-beauty-03` (*Pushkar Damask Rose & Vetiver Facial Mist*, ₹999) share `1rosewater1.jpg` despite different botanicals and regional origins.',
    replacementSpec: 'Distinct labelled 200ml bottle front shot + rear INCI ingredients/origin/MRP/batch compliance label photo.',
    adminAction: 'Check which formula `1rosewater1.jpg` depicts on the printed bottle label; do not activate duplicate formula image.'
  },
  'vyo-hist-foot-01': {
    classification: 'SHARED_ASSET_DISTINCT_PRODUCT',
    liveId: 'vyo-foot-02',
    rationale: 'Historical `vyo-hist-foot-01` (*Jharokha Zardozi Handcrafted Leather Mojaris*, ₹2,499) vs live `vyo-foot-02` (*Jodhpur Hand-Sewn Tan Leather Mojaris*, ₹3,299) share `dsc_9710.jpg` despite Zardozi embroidery vs plain hand-sewn leather styling.',
    replacementSpec: 'Close-up embroidered Zardozi vamp view, 3/4 angle, side heel profile, cushioned footbed, sole grip shot.',
    adminAction: 'Verify live `vyo-foot-02` matches `dsc_9710.jpg` accurately; hold `vyo-hist-foot-01` for unique mojari photography.'
  }
};

async function checkUrlStatus(url: string): Promise<{ status: number | string; ok: boolean; contentType: string }> {
  const tryReq = async (method: 'HEAD' | 'GET') => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(url, { method, signal: ctrl.signal, redirect: 'follow' });
      clearTimeout(timer);
      return { status: res.status, ok: res.ok, contentType: res.headers.get('content-type') || '' };
    } catch (e) {
      clearTimeout(timer);
      return { status: e instanceof Error ? e.name : 'ERR', ok: false, contentType: '' };
    }
  };
  let result = await tryReq('HEAD');
  if (result.status === 405 || result.status === 403 || !result.ok) {
    // Some Shopify/CDN origins reject HEAD or timeout; verify via GET cleanly
    result = await tryReq('GET');
  }
  return result;
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIdx = 0;
  const worker = async () => {
    while (true) {
      const i = nextIdx++;
      if (i >= items.length) break;
      results[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function escapeMd(s: string): string {
  return s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function shortFile(u: string): string {
  const clean = u.split('?')[0];
  const parts = clean.split('/');
  return parts[parts.length - 1] || u;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // 1. Read-only fetch of live 35 Render products
  const res = await fetch(LIVE_API_URL);
  if (!res.ok) throw new Error(`Failed to fetch live Render API: HTTP ${res.status}`);
  const liveData = await res.json();
  const liveProducts: ProductLike[] = Array.isArray(liveData) ? liveData : liveData.products || [];

  // 2. Load 112 historical products + targetIds via read-only sync planner
  const plan = buildAdditiveSyncPlan(liveProducts as any, ORDERED_CATEGORIES.map((c) => c.id));
  const histEntries = [...(plan.directInserts || []), ...(plan.collisionRemappedInserts || [])].map((entry) => ({
    origId: entry.originalHistoricalId,
    targetId: entry.targetId,
    strategy: entry.strategy,
    product: entry.product as ProductLike
  }));

  // 3. Index live image URLs (both core primary/secondary/images and extended color* galleries)
  const liveCoreByNorm = new Map<string, { prod: ProductLike; fields: string[]; rawUrl: string }[]>();
  const liveAllByNorm = new Map<string, { prod: ProductLike; fields: string[]; rawUrl: string }[]>();

  for (const lp of liveProducts) {
    const coreGrouped = new Map<string, { fields: string[]; rawUrl: string }>();
    for (const r of collectCoreRefs(lp)) {
      const g = coreGrouped.get(r.norm) || { fields: [], rawUrl: r.url };
      g.fields.push(r.field);
      coreGrouped.set(r.norm, g);
    }
    for (const [norm, info] of coreGrouped.entries()) {
      const arr = liveCoreByNorm.get(norm) || [];
      arr.push({ prod: lp, fields: info.fields, rawUrl: info.rawUrl });
      liveCoreByNorm.set(norm, arr);
    }

    const allGrouped = new Map<string, { fields: string[]; rawUrl: string }>();
    for (const r of collectUrlRefs(lp)) {
      const g = allGrouped.get(r.norm) || { fields: [], rawUrl: r.url };
      g.fields.push(r.field);
      allGrouped.set(r.norm, g);
    }
    for (const [norm, info] of allGrouped.entries()) {
      const arr = liveAllByNorm.get(norm) || [];
      arr.push({ prod: lp, fields: info.fields, rawUrl: info.rawUrl });
      liveAllByNorm.set(norm, arr);
    }
  }

  // 4. Find internal duplicates inside live 35 & inside historical 112
  const liveInternalDups = Array.from(liveCoreByNorm.entries()).filter(([, owners]) => owners.length > 1);

  const histCoreByNorm = new Map<string, { entry: (typeof histEntries)[number]; fields: string[]; rawUrl: string }[]>();
  for (const entry of histEntries) {
    const grouped = new Map<string, { fields: string[]; rawUrl: string }>();
    for (const r of collectCoreRefs(entry.product)) {
      const g = grouped.get(r.norm) || { fields: [], rawUrl: r.url };
      g.fields.push(r.field);
      grouped.set(r.norm, g);
    }
    for (const [norm, info] of grouped.entries()) {
      const arr = histCoreByNorm.get(norm) || [];
      arr.push({ entry, fields: info.fields, rawUrl: info.rawUrl });
      histCoreByNorm.set(norm, arr);
    }
  }
  const histInternalDups = Array.from(histCoreByNorm.entries()).filter(([, owners]) => owners.length > 1);

  // 5. Find ALL cross-set shared URL entries (core primary+secondary+images AND check extended)
  interface SharedUrlMapping {
    norm: string;
    rawUrl: string;
    file: string;
    histTargetId: string;
    histOrigId: string;
    histName: string;
    histFields: string[];
    liveId: string;
    liveName: string;
    liveFields: string[];
    classification: OverlapClass;
    inPrimaryBoth: boolean;
  }

  const sharedUrlMappings: SharedUrlMapping[] = [];
  const overlappingHistSet = new Set<string>();
  const overlappingLiveSet = new Set<string>();
  const pairMap = new Map<string, {
    histTargetId: string;
    histOrigId: string;
    histName: string;
    histCat: string;
    histPrice?: number;
    liveId: string;
    liveName: string;
    liveCat: string;
    livePrice?: number;
    sharedUrls: string[];
    histFields: Set<string>;
    liveFields: Set<string>;
    classification: OverlapClass;
    primaryBoth: boolean;
  }>();

  for (const entry of histEntries) {
    const histGrouped = new Map<string, { fields: string[]; rawUrl: string }>();
    for (const r of collectCoreRefs(entry.product)) {
      const g = histGrouped.get(r.norm) || { fields: [], rawUrl: r.url };
      g.fields.push(r.field);
      histGrouped.set(r.norm, g);
    }

    for (const [norm, hInfo] of histGrouped.entries()) {
      const liveHits = liveCoreByNorm.get(norm);
      if (!liveHits) continue;
      for (const lHit of liveHits) {
        overlappingHistSet.add(entry.targetId);
        overlappingLiveSet.add(lHit.prod.id);

        const priInfo = PRIORITY_CLASSIFICATIONS[entry.targetId] || PRIORITY_CLASSIFICATIONS[entry.origId];
        const inPrimaryBoth = hInfo.fields.includes('primaryImage') && lHit.fields.includes('primaryImage');
        const classification: OverlapClass = priInfo
          ? priInfo.classification
          : inPrimaryBoth
          ? 'SAME_PRODUCT_DUPLICATE'
          : 'GALLERY_CONTAMINATION';

        sharedUrlMappings.push({
          norm,
          rawUrl: hInfo.rawUrl,
          file: shortFile(hInfo.rawUrl),
          histTargetId: entry.targetId,
          histOrigId: entry.origId,
          histName: entry.product.name,
          histFields: hInfo.fields,
          liveId: lHit.prod.id,
          liveName: lHit.prod.name,
          liveFields: lHit.fields,
          classification,
          inPrimaryBoth
        });

        const pairKey = `${entry.targetId}::${lHit.prod.id}`;
        const existing = pairMap.get(pairKey) || {
          histTargetId: entry.targetId,
          histOrigId: entry.origId,
          histName: entry.product.name,
          histCat: entry.product.category,
          histPrice: entry.product.discountPrice,
          liveId: lHit.prod.id,
          liveName: lHit.prod.name,
          liveCat: lHit.prod.category,
          livePrice: lHit.prod.discountPrice,
          sharedUrls: [],
          histFields: new Set<string>(),
          liveFields: new Set<string>(),
          classification,
          primaryBoth: false
        };
        existing.sharedUrls.push(shortFile(hInfo.rawUrl));
        hInfo.fields.forEach((f) => existing.histFields.add(f));
        lHit.fields.forEach((f) => existing.liveFields.add(f));
        if (inPrimaryBoth) existing.primaryBoth = true;
        pairMap.set(pairKey, existing);
      }
    }
  }

  // Also check if extended color* maps introduce any extra overlaps not in core
  const extendedOnlyOverlaps: string[] = [];
  for (const entry of histEntries) {
    const coreNorms = new Set(collectCoreRefs(entry.product).map((r) => r.norm));
    for (const r of collectUrlRefs(entry.product)) {
      if (coreNorms.has(r.norm)) continue;
      if (liveAllByNorm.has(r.norm)) {
        extendedOnlyOverlaps.push(`${entry.targetId}.${r.field} -> ${shortFile(r.url)}`);
      }
    }
  }

  // 6. Validate HTTP reachability of ALL unique core URLs across Live 35 + Historical 112
  const allUniqueUrls = new Map<string, string>();
  for (const lp of liveProducts) {
    for (const r of collectCoreRefs(lp)) {
      if (!allUniqueUrls.has(r.norm)) allUniqueUrls.set(r.norm, r.url);
    }
  }
  for (const entry of histEntries) {
    for (const r of collectCoreRefs(entry.product)) {
      if (!allUniqueUrls.has(r.norm)) allUniqueUrls.set(r.norm, r.url);
    }
  }

  const uniqueList = Array.from(allUniqueUrls.entries());
  console.log(`Checking HTTP reachability of ${uniqueList.length} unique image URLs (read-only)...`);
  const urlStatusMap = new Map<string, { status: number | string; ok: boolean; contentType: string }>();
  const checked = await mapWithConcurrency(uniqueList, 12, async ([norm, raw]) => {
    const st = await checkUrlStatus(raw);
    return { norm, raw, st };
  });
  let reachableCount = 0;
  const brokenUrls: { url: string; status: number | string; contentType: string }[] = [];
  for (const item of checked) {
    urlStatusMap.set(item.norm, item.st);
    if (item.st.ok) reachableCount++;
    else brokenUrls.push({ url: item.raw, status: item.st.status, contentType: item.st.contentType });
  }

  // 7. Write Deliverable 1: LIVE-35-IMAGE-REPORT.md
  const liveLines: string[] = [
    '# VYORA — Phase 76 Live Production 35-Product Image Report',
    '',
    '- **Source:** `GET https://vyora-api-b2xc.onrender.com/api/products` (read-only)',
    `- **Live Products Audited:** ${liveProducts.length}`,
    `- **Live Products Sharing ≥1 Core Image URL with Historical 112:** ${overlappingLiveSet.size}`,
    `- **Internal Live Duplicate Image URLs:** ${liveInternalDups.length}`,
    '',
    '| # | Live ID | SKU | Category | Name | Price (₹) | Core URLs | Primary OK? | Broken URLs | Overlaps w/ Hist | Primary Filename |',
    '| :---: | :--- | :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |'
  ];
  liveProducts.forEach((p, idx) => {
    const refs = collectCoreRefs(p);
    const uniq = Array.from(new Set(refs.map((r) => r.norm)));
    const primSt = p.primaryImage ? urlStatusMap.get(normUrl(p.primaryImage)) : undefined;
    const broken = uniq.filter((n) => !urlStatusMap.get(n)?.ok).length;
    const histOverlapCount = sharedUrlMappings.filter((m) => m.liveId === p.id).length;
    liveLines.push(
      `| ${idx + 1} | ${p.id} | ${p.sku || '—'} | ${p.category} | ${escapeMd(p.name)} | ${p.discountPrice ?? '—'} | ${uniq.length} | ${primSt?.ok ? `OK (${primSt.status})` : `FAIL (${primSt?.status ?? 'MISSING'})`} | ${broken} | ${histOverlapCount} | \`${p.primaryImage ? shortFile(p.primaryImage) : 'MISSING'}\` |`
    );
  });
  fs.writeFileSync(path.join(OUT_DIR, 'LIVE-35-IMAGE-REPORT.md'), liveLines.join('\n'), 'utf8');

  // 8. Write Deliverable 2: HISTORICAL-112-IMAGE-REPORT.md
  const histLines: string[] = [
    '# VYORA — Phase 76 Historical 112-Product Image Report',
    '',
    '- **Source:** `INITIAL_PRODUCTS` + `buildAdditiveSyncPlan` (read-only)',
    `- **Historical Products Audited:** ${histEntries.length}`,
    `- **Historical Products Sharing ≥1 Core Image URL with Live 35:** ${overlappingHistSet.size}`,
    `- **Internal Historical Duplicate Image URLs:** ${histInternalDups.length}`,
    '',
    '| # | Target ID | Orig ID | Strategy | Category | Name | Price (₹) | Core URLs | Primary OK? | Broken | Shared w/ Live | Classification |',
    '| :---: | :--- | :--- | :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |'
  ];
  histEntries.forEach((e, idx) => {
    const p = e.product;
    const refs = collectCoreRefs(p);
    const uniq = Array.from(new Set(refs.map((r) => r.norm)));
    const primSt = p.primaryImage ? urlStatusMap.get(normUrl(p.primaryImage)) : undefined;
    const broken = uniq.filter((n) => !urlStatusMap.get(n)?.ok).length;
    const overlaps = sharedUrlMappings.filter((m) => m.histTargetId === e.targetId);
    const cls = overlaps.length > 0 ? overlaps[0].classification : 'UNIQUE_CLEAN';
    histLines.push(
      `| ${idx + 1} | ${e.targetId} | ${e.origId} | ${e.strategy} | ${p.category} | ${escapeMd(p.name)} | ${p.discountPrice ?? '—'} | ${uniq.length} | ${primSt?.ok ? `OK (${primSt.status})` : `FAIL (${primSt?.status ?? 'MISSING'})`} | ${broken} | ${overlaps.length} | **${cls}** |`
    );
  });
  fs.writeFileSync(path.join(OUT_DIR, 'HISTORICAL-112-IMAGE-REPORT.md'), histLines.join('\n'), 'utf8');

  // 9. Write Deliverable 3: SHARED-URL-MAPPINGS.md (every single shared URL entry!)
  const mapLines: string[] = [
    '# VYORA — Phase 76 Complete Shared Image URL Mappings',
    '',
    `- **Total Shared Core URL Entries (Hist × Live):** **${sharedUrlMappings.length}**`,
    `- **Distinct Historical Products Overlapping Live:** **${overlappingHistSet.size}** / 112`,
    `- **Distinct Live Products Overlapping Historical:** **${overlappingLiveSet.size}** / 35`,
    `- **Extended Color-Map-Only Extra Overlaps:** **${extendedOnlyOverlaps.length}**`,
    '',
    '| # | Classification | Hist Target ID | Hist Orig ID | Hist Field(s) | Live ID | Live Field(s) | Image Filename | HTTP Status |',
    '| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |'
  ];
  sharedUrlMappings.forEach((m, idx) => {
    const st = urlStatusMap.get(m.norm);
    mapLines.push(
      `| ${idx + 1} | ${m.classification} | ${m.histTargetId} | ${m.histOrigId} | \`${m.histFields.join(', ')}\` | ${m.liveId} | \`${m.liveFields.join(', ')}\` | \`${escapeMd(m.file)}\` | ${st?.ok ? `OK (${st.status})` : `FAIL (${st?.status})`} |`
    );
  });
  fs.writeFileSync(path.join(OUT_DIR, 'SHARED-URL-MAPPINGS.md'), mapLines.join('\n'), 'utf8');

  // 10. Write Deliverable 4: PHASE-76-INTEGRITY-REPORT.md (Master report)
  const classCounts = new Map<OverlapClass, number>();
  for (const pair of pairMap.values()) {
    classCounts.set(pair.classification, (classCounts.get(pair.classification) || 0) + 1);
  }

  const reportLines: string[] = [
    '# VYORA — Phase 76 Production Catalogue Image Integrity & Reconciliation Report',
    '',
    '**STRICT READ-ONLY AUDIT — Zero DB writes · Zero live mutations · Zero image replacements · Zero activations · Zero pushes/deploys.**',
    '',
    '## 1. Executive Summary',
    `- **Live Production Products Audited:** **${liveProducts.length}** (Internal duplicates: **${liveInternalDups.length}**)`,
    `- **Historical Repository Products Audited:** **${histEntries.length}** (Internal duplicates: **${histInternalDups.length}**)`,
    `- **Distinct Historical Products Sharing ≥1 Core Image URL with Live:** **${overlappingHistSet.size}** / 112`,
    `- **Total Shared Core URL Entries (primary + secondary + images[]):** **${sharedUrlMappings.length}**`,
    `- **Unique Image URLs Checked (HTTP HEAD/GET):** **${uniqueList.length}** — Reachable: **${reachableCount}** · Failed/Unreachable: **${brokenUrls.length}**`,
    `- **Extended \`color*\` Gallery Extra Overlaps:** **${extendedOnlyOverlaps.length}**`,
    '',
    '## 2. Overlap Classification Summary (Distinct Hist × Live Product Pairs)',
    `- Total distinct overlapping pairs: **${pairMap.size}**`,
    `- \`INCORRECT_IMAGE_ASSIGNMENT\`: **${classCounts.get('INCORRECT_IMAGE_ASSIGNMENT') || 0}**`,
    `- \`GALLERY_CONTAMINATION\`: **${classCounts.get('GALLERY_CONTAMINATION') || 0}**`,
    `- \`SHARED_ASSET_DISTINCT_PRODUCT\`: **${classCounts.get('SHARED_ASSET_DISTINCT_PRODUCT') || 0}**`,
    `- \`SAME_PRODUCT_DUPLICATE\`: **${classCounts.get('SAME_PRODUCT_DUPLICATE') || 0}**`,
    '',
    '## 3. Deep-Dive Audit of 8 Priority Overlap Pairs',
    '',
    '| Historical ID | Live ID | Classification | Primary Match? | Evidence & Rationale | Replacement Photography Required | Admin Action |',
    '| :--- | :--- | :--- | :---: | :--- | :--- | :--- |'
  ];

  for (const [key, info] of Object.entries(PRIORITY_CLASSIFICATIONS)) {
    const pair = Array.from(pairMap.values()).find((p) => (p.histTargetId === key || p.histOrigId === key) && p.liveId === info.liveId);
    reportLines.push(
      `| \`${key}\` | \`${info.liveId}\` | **${info.classification}** | ${pair?.primaryBoth ? 'YES' : 'NO (gallery)'} | ${info.rationale} | ${info.replacementSpec} | ${info.adminAction} |`
    );
  }

  reportLines.push('', '## 4. Product-Wise Replacement Photography Checklist (Priority + Gallery Overlaps)', '');
  const replacementPairs = Array.from(pairMap.values()).filter((p) => p.classification !== 'SAME_PRODUCT_DUPLICATE');
  reportLines.push('| # | Hist ID | Product Name | Category | Classification | Status |');
  reportLines.push('| :---: | :--- | :--- | :--- | :--- | :---: |');
  replacementPairs.forEach((p, idx) => {
    const note = PRIORITY_CLASSIFICATIONS[p.histTargetId] || PRIORITY_CLASSIFICATIONS[p.histOrigId];
    reportLines.push(
      `| ${idx + 1} | \`${p.histTargetId}\` | ${escapeMd(p.histName)} | ${p.histCat} | **${p.classification}** | PENDING ${note ? '— See §3' : '— Unique photo required'} |`
    );
  });

  reportLines.push('', '## 5. Broken / Unreachable Image URLs', '');
  if (brokenUrls.length === 0) {
    reportLines.push('All checked unique image URLs returned HTTP 2xx OK.');
  } else {
    reportLines.push('| # | HTTP Status | Content-Type | URL |');
    reportLines.push('| :---: | :---: | :--- | :--- |');
    brokenUrls.forEach((b, idx) => {
      reportLines.push(`| ${idx + 1} | \`${b.status}\` | ${b.contentType || '—'} | ${b.url} |`);
    });
  }

  reportLines.push('', '## 6. Internal Duplicates', '');
  reportLines.push(`- **Inside Live 35:** ${liveInternalDups.length}`);
  for (const [norm, owners] of liveInternalDups) {
    reportLines.push(`  - \`${shortFile(norm)}\` → ${owners.map((o) => o.prod.id).join(', ')}`);
  }
  reportLines.push(`- **Inside Historical 112:** ${histInternalDups.length}`);
  for (const [norm, owners] of histInternalDups) {
    reportLines.push(`  - \`${shortFile(norm)}\` → ${owners.map((o) => o.entry.targetId).join(', ')}`);
  }

  fs.writeFileSync(path.join(OUT_DIR, 'PHASE-76-INTEGRITY-REPORT.md'), reportLines.join('\n'), 'utf8');

  // Compact stdout summary for final verification
  console.log('\n=== PHASE 76 AUDIT SUMMARY ===');
  console.log(`Live products: ${liveProducts.length} | Internal live dups: ${liveInternalDups.length}`);
  console.log(`Historical products: ${histEntries.length} | Internal hist dups: ${histInternalDups.length}`);
  console.log(`Distinct historical products overlapping live: ${overlappingHistSet.size} / 112`);
  console.log(`Distinct live products overlapping historical: ${overlappingLiveSet.size} / 35`);
  console.log(`Total shared core URL entries: ${sharedUrlMappings.length}`);
  console.log(`Extended color-map-only extra overlaps: ${extendedOnlyOverlaps.length}`);
  console.log(`Unique URLs checked: ${uniqueList.length} | Reachable: ${reachableCount} | Broken: ${brokenUrls.length}`);
  console.log('Classifications (distinct pairs):', Object.fromEntries(classCounts.entries()));
  console.log(`Written 4 reports to ${OUT_DIR}`);
  if (brokenUrls.length > 0) {
    console.log('Sample broken URLs:', brokenUrls.slice(0, 10));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
