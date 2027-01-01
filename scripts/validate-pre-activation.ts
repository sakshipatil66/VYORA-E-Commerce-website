import fs from 'node:fs';
import path from 'node:path';
import { INITIAL_PRODUCTS } from '../src/data/products';
import { STAGE4_EXPANSION_BATCHES, type Stage4ProposedProduct } from '../src/data/stage4ExpansionBatches';

interface LiveApiProduct {
  id: string;
  sku?: string;
  name?: string;
  primaryImage?: string;
  secondaryImage?: string;
  images?: string[];
  category?: string;
}

export interface ProductGateResult {
  id: string;
  sku: string;
  batchNumber: number;
  name: string;
  status: 'READY' | 'PENDING';
  blockers: string[];
}

const LIVE_API_URL = 'https://vyora-api-b2xc.onrender.com/api/products';

function normalizeUrl(url: string): string {
  return url.trim().split('?')[0].toLowerCase();
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function getDepartmentMissingSpecs(p: Stage4ProposedProduct): string[] {
  const missing: string[] = [];
  // Universal e-commerce legal/operational fields not yet confirmed on proposed Stage 4 records
  missing.push('verified_vendor_mrp', 'verified_selling_price', 'hsn_gst_rate', 'weight_dimensions', 'confirmed_stock_qty', 'brand_supplier_name');

  if (p.departmentId === 'beauty') missing.push('inci_ingredients', 'batch_expiry_shelf_life', 'cosmetic_license_mfg_addr');
  if (p.departmentId === 'grocery_essentials') missing.push('fssai_license_no', 'nutrition_facts_label', 'best_before_shelf_life', 'storage_instructions');
  if (p.departmentId === 'electronics') missing.push('bis_certification_if_applicable', 'warranty_terms', 'box_contents_specs');
  if (p.departmentId === 'jewellery') missing.push('metal_purity_hallmark_or_plating_micron', 'item_weight_grams');
  if (p.departmentId === 'womens_fashion' || p.departmentId === 'mens_fashion' || p.departmentId === 'kids_baby') {
    missing.push('garment_size_chart_cm', 'wash_care_instructions', 'country_of_origin');
  }
  if (p.departmentId === 'footwear') missing.push('foot_length_size_chart_cm', 'sole_material_spec', 'country_of_origin');
  if (p.departmentId === 'home_kitchen') missing.push('care_instructions', 'country_of_origin');
  if (p.departmentId === 'toys_stationery') missing.push('age_grading_safety_cert', 'country_of_origin');
  return missing;
}

/** Visual audit discrepancies identified during Phase 75 direct studio image inspection. */
export const STUDIO_IMAGE_VISUAL_FLAGS: Record<string, string> = {
  'vyo-exp-wf-014': 'visual_spec_mismatch:photo_shows_short_cuffed_sleeves_and_4_front_buttons_not_3_4_sleeves_or_waist_tie_belt',
  'vyo-exp-mf-025': 'secondary_angle_needed:folded_flatlay_does_not_show_kangaroo_pocket_or_full_fit',
  'vyo-exp-kb-005': 'visual_color_mismatch:photo_shows_dusty_rose_ivory_sleeveless_dress_not_deep_wine',
  'vyo-exp-bt-011': 'missing_compliance_shot:unlabelled_bottle_requires_printed_label_inci_mrp_photo',
  'vyo-exp-hk-001': 'secondary_angle_needed:interior_photo_required_to_confirm_kalai_tin_lining',
  'vyo-exp-sf-001': 'visual_color_mismatch:photo_shows_wine_tan_charcoal_bands_not_wine_blush_ivory'
};

async function fetchLiveProducts(): Promise<{ products: LiveApiProduct[]; reachable: boolean; error?: string }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(LIVE_API_URL, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return { products: [], reachable: false, error: `HTTP ${res.status}` };
    const data = await res.json();
    const products: LiveApiProduct[] = Array.isArray(data) ? data : Array.isArray(data?.products) ? data.products : [];
    return { products, reachable: true };
  } catch (err) {
    return { products: [], reachable: false, error: err instanceof Error ? err.message : String(err) };
  }
}

async function main() {
  const args = process.argv.slice(2);
  const batchArg = args.find((a) => a.startsWith('--batch='));
  const targetBatch = batchArg ? Number(batchArg.split('=')[1]) : null;
  const allowReportOnly = args.includes('--report-only');
  const repoRoot = process.cwd();

  const targetProducts = targetBatch
    ? STAGE4_EXPANSION_BATCHES.filter((p) => p.batchNumber === targetBatch)
    : STAGE4_EXPANSION_BATCHES;

  if (targetBatch && (Number.isNaN(targetBatch) || targetBatch < 1 || targetBatch > 6 || targetProducts.length === 0)) {
    console.error(`Invalid --batch=${batchArg}. Expected 1..6.`);
    process.exit(2);
  }

  const live = await fetchLiveProducts();

  // Build global identifier registries across Live + Historical + ALL Stage 4
  const idOwners = new Map<string, string[]>();
  const skuOwners = new Map<string, string[]>();
  const nameOwners = new Map<string, string[]>();
  const imageOwners = new Map<string, string[]>();

  const pushOwner = (map: Map<string, string[]>, key: string, owner: string) => {
    if (!key) return;
    const arr = map.get(key) || [];
    arr.push(owner);
    map.set(key, arr);
  };

  for (const p of live.products) {
    const tag = `LIVE:${p.id}`;
    pushOwner(idOwners, p.id.trim().toLowerCase(), tag);
    if (p.sku) pushOwner(skuOwners, p.sku.trim().toLowerCase(), tag);
    if (p.name) pushOwner(nameOwners, normalizeName(p.name), tag);
    const urls = [p.primaryImage, p.secondaryImage, ...(p.images || [])].filter((u): u is string => Boolean(u && u.trim()));
    for (const u of new Set(urls.map(normalizeUrl))) {
      pushOwner(imageOwners, u, tag);
    }
  }

  for (const p of INITIAL_PRODUCTS) {
    const tag = `HIST:${p.id}`;
    pushOwner(idOwners, p.id.trim().toLowerCase(), tag);
    if (p.sku) pushOwner(skuOwners, p.sku.trim().toLowerCase(), tag);
    if (p.name) pushOwner(nameOwners, normalizeName(p.name), tag);
    const urls = [p.primaryImage, p.secondaryImage, ...(p.images || [])].filter((u): u is string => Boolean(u && u.trim()));
    for (const u of new Set(urls.map(normalizeUrl))) {
      pushOwner(imageOwners, u, tag);
    }
  }

  for (const p of STAGE4_EXPANSION_BATCHES) {
    const tag = `STAGE4:${p.id}`;
    pushOwner(idOwners, p.id.trim().toLowerCase(), tag);
    pushOwner(skuOwners, p.sku.trim().toLowerCase(), tag);
    pushOwner(nameOwners, normalizeName(p.name), tag);
    if (p.primaryImage.trim()) {
      pushOwner(imageOwners, normalizeUrl(p.primaryImage), tag);
    }
  }

  const results: ProductGateResult[] = [];
  const blockerFreq = new Map<string, number>();

  for (const p of targetProducts) {
    const blockers: string[] = [];

    // 1. Image presence, disk existence, and visual verification gate
    if (!p.primaryImage || !p.primaryImage.trim()) {
      blockers.push('MISSING_IMAGE');
    } else if (p.primaryImage.startsWith('/src/')) {
      const fullPath = path.join(repoRoot, p.primaryImage.replace(/^\/+/, ''));
      if (!fs.existsSync(fullPath)) {
        blockers.push('MISSING_IMAGE_FILE_ON_DISK');
      }
    }
    if (p.imageStatus !== 'verified_local_asset') {
      blockers.push('IMAGE_NOT_VERIFIED');
    }
    if (STUDIO_IMAGE_VISUAL_FLAGS[p.id]) {
      blockers.push(`STUDIO_IMAGE_REVIEW:${STUDIO_IMAGE_VISUAL_FLAGS[p.id]}`);
    }

    // 2. Pricing verification gate
    if ((p.priceStatus as string) !== 'verified') {
      blockers.push('UNVERIFIED_PRICING');
    }
    if (!(p.proposedPrice > 0) || !(p.originalPrice >= p.proposedPrice)) {
      blockers.push('INVALID_PRICE_BOUNDS');
    }

    // 3. Stock confirmation gate
    if (!p.inStock || p.stockQuantity <= 0) {
      blockers.push('UNCONFIRMED_STOCK');
    }

    // 4. Specification completeness gate
    if (!p.description?.trim() || !p.material?.trim() || !p.colors?.length || !p.sizes?.length) {
      blockers.push('MISSING_CORE_SPEC');
    }
    if (getDepartmentMissingSpecs(p).length > 0) {
      blockers.push('MISSING_VENDOR_COMPLIANCE_SPECS');
    }

    // 5. Global uniqueness gate (ID / SKU / Name / Image URL)
    const idDup = idOwners.get(p.id.trim().toLowerCase()) || [];
    if (idDup.length > 1) blockers.push(`DUPLICATE_ID(${idDup.join(',')})`);

    const skuDup = skuOwners.get(p.sku.trim().toLowerCase()) || [];
    if (skuDup.length > 1) blockers.push(`DUPLICATE_SKU(${skuDup.join(',')})`);

    const nameDup = nameOwners.get(normalizeName(p.name)) || [];
    if (nameDup.length > 1) blockers.push(`DUPLICATE_NAME(${nameDup.join(',')})`);

    if (p.primaryImage.trim()) {
      const imgDup = imageOwners.get(normalizeUrl(p.primaryImage)) || [];
      if (imgDup.length > 1) blockers.push(`DUPLICATE_IMAGE_URL(${imgDup.join(',')})`);
    }

    for (const b of blockers) {
      const key = b.split(':')[0].split('(')[0];
      blockerFreq.set(key, (blockerFreq.get(key) || 0) + 1);
    }

    results.push({
      id: p.id,
      sku: p.sku,
      batchNumber: p.batchNumber,
      name: p.name,
      status: blockers.length === 0 ? 'READY' : 'PENDING',
      blockers
    });
  }

  const readyCount = results.filter((r) => r.status === 'READY').length;
  const pendingCount = results.filter((r) => r.status === 'PENDING').length;

  // Duplicate audit summary across entire Live + Hist + Stage 4 graph
  const s4IdDups = Array.from(idOwners.entries()).filter(([, v]) => v.length > 1 && v.some((o) => o.startsWith('STAGE4:')));
  const s4SkuDups = Array.from(skuOwners.entries()).filter(([, v]) => v.length > 1 && v.some((o) => o.startsWith('STAGE4:')));
  const s4NameDups = Array.from(nameOwners.entries()).filter(([, v]) => v.length > 1 && v.some((o) => o.startsWith('STAGE4:')));
  const s4ImgDups = Array.from(imageOwners.entries()).filter(([, v]) => v.length > 1 && v.some((o) => o.startsWith('STAGE4:')));

  const liveVsHistImgDups = Array.from(imageOwners.entries()).filter(
    ([, v]) => v.some((o) => o.startsWith('LIVE:')) && v.some((o) => o.startsWith('HIST:'))
  );
  const liveVsHistNameDups = Array.from(nameOwners.entries()).filter(
    ([, v]) => v.some((o) => o.startsWith('LIVE:')) && v.some((o) => o.startsWith('HIST:'))
  );
  const liveVsHistIdDups = Array.from(idOwners.entries()).filter(
    ([, v]) => v.some((o) => o.startsWith('LIVE:')) && v.some((o) => o.startsWith('HIST:'))
  );

  console.log('=== VYORA PHASE 75 PRE-ACTIVATION VALIDATION GATE ===');
  console.log(`Scope: ${targetBatch ? `Batch ${targetBatch}` : 'All 6 Stage 4 Batches'}`);
  console.log(`Live Render API reachable: ${live.reachable} (live count: ${live.products.length}${live.error ? `, error: ${live.error}` : ''})`);
  console.log(`Historical catalogue checked: ${INITIAL_PRODUCTS.length}`);
  console.log(`Stage 4 products evaluated: ${results.length}`);
  console.log(`READY for activation: ${readyCount}`);
  console.log(`REJECTED / PENDING activation: ${pendingCount}`);
  console.log('\n--- Blocker Counts (evaluated scope) ---');
  for (const [key, cnt] of Array.from(blockerFreq.entries()).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${key}: ${cnt}`);
  }
  console.log('\n--- Cross-Catalogue Duplicate Audit ---');
  console.log(`  Stage 4 ID collisions (vs Live/Hist/Stage4): ${s4IdDups.length}`);
  console.log(`  Stage 4 SKU collisions (vs Live/Hist/Stage4): ${s4SkuDups.length}`);
  console.log(`  Stage 4 exact Name collisions (vs Live/Hist/Stage4): ${s4NameDups.length}`);
  console.log(`  Stage 4 Image URL collisions (vs Live/Hist/Stage4): ${s4ImgDups.length}`);
  console.log(`  Live vs Hist ID overlaps (remapped by sync script): ${liveVsHistIdDups.length}`);
  console.log(`  Live vs Hist exact Name overlaps: ${liveVsHistNameDups.length}`);
  console.log(`  Live vs Hist Image URL overlaps (primary + gallery): ${liveVsHistImgDups.length}`);

  if (pendingCount > 0 && !allowReportOnly) {
    console.log('\nGATE RESULT: BLOCKED — Activation denied. Resolve all PENDING blockers before promoting any product to live.');
    process.exit(1);
  }
  console.log(pendingCount === 0 ? '\nGATE RESULT: PASS — All evaluated products meet activation requirements.' : '\nREPORT-ONLY MODE COMPLETE (activation still blocked).');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
