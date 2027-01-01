import fs from 'node:fs';
import path from 'node:path';
import { INITIAL_PRODUCTS } from '../src/data/products';
import { STAGE4_EXPANSION_BATCHES } from '../src/data/stage4ExpansionBatches';

interface LiveApiProduct {
  id: string;
  sku?: string;
  name?: string;
  primaryImage?: string;
  image?: string;
  images?: string[];
  category?: string;
}

const LIVE_API_URL = 'https://vyora-api-b2xc.onrender.com/api/products';

async function fetchLiveProducts(): Promise<{ products: LiveApiProduct[]; reachable: boolean; error?: string }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(LIVE_API_URL, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) {
      return { products: [], reachable: false, error: `HTTP ${res.status}` };
    }
    const data = await res.json();
    const list: LiveApiProduct[] = Array.isArray(data)
      ? data
      : Array.isArray(data?.products)
      ? data.products
      : [];
    return { products: list, reachable: true };
  } catch (err) {
    return { products: [], reachable: false, error: err instanceof Error ? err.message : String(err) };
  }
}

async function main() {
  const repoRoot = process.cwd();
  const live = await fetchLiveProducts();

  const seenIds = new Map<string, string>();
  const seenSkus = new Map<string, string>();
  const seenImages = new Map<string, string[]>();

  const idCollisions: string[] = [];
  const skuCollisions: string[] = [];
  const honestyViolations: string[] = [];
  const missingLocalAssets: string[] = [];

  const registerRecord = (source: string, id: string, sku: string | undefined, img: string | undefined) => {
    const idKey = id.trim().toLowerCase();
    if (seenIds.has(idKey)) {
      idCollisions.push(`ID "${id}" in ${source} collides with ${seenIds.get(idKey)}`);
    } else {
      seenIds.set(idKey, source);
    }

    if (sku) {
      const skuKey = sku.trim().toLowerCase();
      if (seenSkus.has(skuKey)) {
        skuCollisions.push(`SKU "${sku}" in ${source} collides with ${seenSkus.get(skuKey)}`);
      } else {
        seenSkus.set(skuKey, source);
      }
    }

    if (img && img.trim().length > 0) {
      const normImg = img.trim();
      const arr = seenImages.get(normImg) || [];
      arr.push(`${source}:${id}`);
      seenImages.set(normImg, arr);
    }
  };

  // Live Render products (reference set)
  const liveImageSet = new Set<string>();
  const liveIdSet = new Set<string>();
  for (const p of live.products) {
    liveIdSet.add(p.id.trim().toLowerCase());
    const img = p.primaryImage || p.image || (p.images && p.images[0]) || '';
    if (img) liveImageSet.add(img.trim());
  }

  // Register Historical 112 (distinct from live IDs for Phase 72 check)
  const histIds = new Set<string>();
  for (const p of INITIAL_PRODUCTS) {
    histIds.add(p.id.trim().toLowerCase());
    registerRecord('HIST', p.id, p.sku, p.primaryImage || p.images?.[0] || '');
  }

  // Register Stage 4 proposed 345
  const byDept = new Map<string, number>();
  const byCat = new Map<string, number>();
  const bySubCat = new Set<string>();
  const uniqueSubCatNames = new Set<string>();
  const byBatch = new Map<number, number>();
  let verifiedLocalAssetCount = 0;
  let pendingImageCount = 0;

  for (const p of STAGE4_EXPANSION_BATCHES) {
    const idKey = p.id.trim().toLowerCase();
    if (liveIdSet.has(idKey)) {
      idCollisions.push(`Stage4 ID "${p.id}" collides with LIVE product`);
    }
    registerRecord('STAGE4', p.id, p.sku, p.primaryImage);

    // Count distributions
    byDept.set(p.departmentLabel, (byDept.get(p.departmentLabel) || 0) + 1);
    byCat.set(p.category, (byCat.get(p.category) || 0) + 1);
    bySubCat.add(`${p.departmentLabel}::${p.subCategory}`);
    uniqueSubCatNames.add(p.subCategory);
    byBatch.set(p.batchNumber, (byBatch.get(p.batchNumber) || 0) + 1);

    // Honesty checks
    if (p.isActive !== false) honestyViolations.push(`${p.id}: isActive must be false`);
    if (p.inStock !== false) honestyViolations.push(`${p.id}: inStock must be false`);
    if (p.stockQuantity !== 0) honestyViolations.push(`${p.id}: stockQuantity must be 0`);
    if (p.rating !== 0) honestyViolations.push(`${p.id}: rating must be 0`);
    if (p.reviewCount !== 0) honestyViolations.push(`${p.id}: reviewCount must be 0`);
    if (p.discountPercent !== 0) honestyViolations.push(`${p.id}: discountPercent must be 0`);
    if (p.originalPrice !== p.proposedPrice) honestyViolations.push(`${p.id}: originalPrice must equal proposedPrice`);
    if (p.priceStatus !== 'needs_vendor_verification') honestyViolations.push(`${p.id}: invalid priceStatus`);

    if (p.imageStatus === 'verified_local_asset') {
      verifiedLocalAssetCount++;
      if (!p.primaryImage) {
        missingLocalAssets.push(`${p.id}: empty primaryImage for verified_local_asset`);
      } else {
        const relPath = p.primaryImage.replace(/^\/+/, '');
        const fullPath = path.join(repoRoot, relPath);
        if (!fs.existsSync(fullPath)) {
          missingLocalAssets.push(`${p.id}: file missing on disk -> ${relPath}`);
        }
      }
      if (liveImageSet.has(p.primaryImage)) {
        idCollisions.push(`Stage4 image "${p.primaryImage}" duplicates a LIVE product image`);
      }
    } else {
      pendingImageCount++;
      if (p.primaryImage !== '') {
        honestyViolations.push(`${p.id}: pending_verification must have empty primaryImage`);
      }
    }
  }

  const duplicateImages = Array.from(seenImages.entries()).filter(([, owners]) => owners.length > 1);
  const stage4DupImages = duplicateImages.filter(([, owners]) => owners.some((o) => o.startsWith('STAGE4:')));

  console.log('=== STAGE 4 EXPANSION VALIDATION (READ-ONLY) ===');
  console.log(`Live Render API reachable: ${live.reachable} (count: ${live.products.length}${live.error ? `, error: ${live.error}` : ''})`);
  console.log(`Historical repo INITIAL_PRODUCTS: ${INITIAL_PRODUCTS.length}`);
  console.log(`Stage 4 Proposed SKUs: ${STAGE4_EXPANSION_BATCHES.length}`);
  console.log(`Unique Department+Subcategory pairs (Stage 4): ${bySubCat.size} (unique names: ${uniqueSubCatNames.size})`);
  console.log(`Verified local asset images: ${verifiedLocalAssetCount} (missing on disk: ${missingLocalAssets.length})`);
  console.log(`Pending verification (missing image flagged): ${pendingImageCount}`);
  console.log(`ID collisions (Hist vs Stage4 vs Live): ${idCollisions.length}`);
  console.log(`SKU collisions (Hist vs Stage4): ${skuCollisions.length}`);
  console.log(`Duplicate images touching Stage 4: ${stage4DupImages.length}`);
  console.log(`Duplicate images inside Hist only: ${duplicateImages.length - stage4DupImages.length}`);
  console.log(`Honesty invariant violations: ${honestyViolations.length}`);

  console.log('\n--- By Batch ---');
  for (const [b, c] of Array.from(byBatch.entries()).sort((a, b) => a[0] - b[0])) {
    console.log(`  Batch ${b}: ${c}`);
  }

  console.log('\n--- By Department (13) ---');
  for (const [d, c] of byDept.entries()) {
    console.log(`  ${d}: ${c}`);
  }

  console.log('\n--- By Existing Backend Category Key (12) ---');
  for (const [cat, c] of Array.from(byCat.entries()).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${cat}: ${c}`);
  }

  const hasFailures =
    idCollisions.length > 0 ||
    skuCollisions.length > 0 ||
    stage4DupImages.length > 0 ||
    honestyViolations.length > 0 ||
    missingLocalAssets.length > 0;

  if (hasFailures) {
    console.error('\nFAILURES FOUND:');
    console.error({ idCollisions, skuCollisions, stage4DupImages, honestyViolations, missingLocalAssets });
    process.exit(1);
  }
  console.log('\nVALIDATION PASSED: 0 collisions, 0 duplicate Stage 4 images, 0 honesty violations.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
