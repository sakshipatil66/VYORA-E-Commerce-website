import { INITIAL_PRODUCTS } from './products';
import { ORDERED_CATEGORIES, type CategoryMeta } from './categories';
import type { Product } from '../types';

export interface ExistingCatalogProductRef {
  id: string;
  sku?: string | null;
  name?: string | null;
}

export interface PlannedAdditiveProductInsert {
  originalHistoricalId: string;
  originalHistoricalSku: string;
  targetId: string;
  targetSku: string;
  strategy: 'direct' | 'remapped_collision';
  product: Product;
}

export interface PlannedCategoryInsert {
  id: string;
  label: string;
  description: string;
  image: string;
}

export interface AdditiveSyncPlan {
  existingProductCount: number;
  sourceCatalogCount: number;
  directInserts: PlannedAdditiveProductInsert[];
  collisionRemappedInserts: PlannedAdditiveProductInsert[];
  skippedAlreadyPresent: {
    originalHistoricalId: string;
    matchedExistingId: string;
    matchedVia: 'direct_id' | 'historical_id';
  }[];
  categoryInserts: PlannedCategoryInsert[];
  totalPlannedProductInserts: number;
}

export function toDerivedSku(productId: string): string {
  const normalized = productId
    .trim()
    .replace(/^vyo-/i, '')
    .replace(/[^A-Za-z0-9_-]/g, '')
    .toUpperCase();
  return `VY-${normalized || 'ITEM'}`.slice(0, 40);
}

export function toHistoricalBackupId(productId: string): string {
  const suffix = productId.trim().replace(/^vyo-/i, '');
  return `vyo-hist-${suffix}`;
}

const normalizeName = (value: string | null | undefined): string =>
  (value || '').trim().toLowerCase();

export function buildAdditiveSyncPlan(
  existingProducts: ExistingCatalogProductRef[],
  existingCategoryIds: string[],
  sourceProducts: Product[] = INITIAL_PRODUCTS,
  sourceCategories: CategoryMeta[] = ORDERED_CATEGORIES
): AdditiveSyncPlan {
  const existingByIdLower = new Map<string, ExistingCatalogProductRef>();
  for (const item of existingProducts) {
    existingByIdLower.set(item.id.trim().toLowerCase(), item);
  }

  const usedIdsLower = new Set<string>(existingByIdLower.keys());
  const usedSkus = new Set<string>(
    existingProducts
      .map((item) => (item.sku || '').trim().toUpperCase())
      .filter(Boolean)
  );

  const directInserts: PlannedAdditiveProductInsert[] = [];
  const collisionRemappedInserts: PlannedAdditiveProductInsert[] = [];
  const skippedAlreadyPresent: AdditiveSyncPlan['skippedAlreadyPresent'] = [];

  for (const product of sourceProducts) {
    const originalId = product.id.trim();
    const originalSku = toDerivedSku(originalId);
    const historicalId = toHistoricalBackupId(originalId);
    const sourceNameNorm = normalizeName(product.name);

    const existingHist = existingByIdLower.get(historicalId.toLowerCase());
    if (existingHist) {
      skippedAlreadyPresent.push({
        originalHistoricalId: originalId,
        matchedExistingId: existingHist.id,
        matchedVia: 'historical_id'
      });
      continue;
    }

    const existingDirect = existingByIdLower.get(originalId.toLowerCase());
    if (existingDirect) {
      const existingNameNorm = normalizeName(existingDirect.name);
      if (existingNameNorm && existingNameNorm === sourceNameNorm) {
        skippedAlreadyPresent.push({
          originalHistoricalId: originalId,
          matchedExistingId: existingDirect.id,
          matchedVia: 'direct_id'
        });
        continue;
      }
    }

    const hasIdCollision = usedIdsLower.has(originalId.toLowerCase());
    const hasSkuCollision = usedSkus.has(originalSku);

    if (!hasIdCollision && !hasSkuCollision) {
      const preparedProduct: Product = {
        ...product,
        id: originalId,
        sku: originalSku
      };
      usedIdsLower.add(originalId.toLowerCase());
      existingByIdLower.set(originalId.toLowerCase(), {
        id: originalId,
        sku: originalSku,
        name: product.name
      });
      usedSkus.add(originalSku);
      directInserts.push({
        originalHistoricalId: originalId,
        originalHistoricalSku: originalSku,
        targetId: originalId,
        targetSku: originalSku,
        strategy: 'direct',
        product: preparedProduct
      });
      continue;
    }

    let targetId = historicalId;
    let idAttempt = 2;
    while (usedIdsLower.has(targetId.toLowerCase())) {
      targetId = `${historicalId}-${idAttempt}`;
      idAttempt += 1;
    }

    let targetSku = toDerivedSku(targetId);
    let skuAttempt = 2;
    while (usedSkus.has(targetSku)) {
      const basePrefix = toDerivedSku(targetId).slice(0, 34);
      targetSku = `${basePrefix}-${skuAttempt}`;
      skuAttempt += 1;
    }

    const preparedProduct: Product = {
      ...product,
      id: targetId,
      sku: targetSku
    };

    usedIdsLower.add(targetId.toLowerCase());
    existingByIdLower.set(targetId.toLowerCase(), {
      id: targetId,
      sku: targetSku,
      name: product.name
    });
    usedSkus.add(targetSku);

    collisionRemappedInserts.push({
      originalHistoricalId: originalId,
      originalHistoricalSku: originalSku,
      targetId,
      targetSku,
      strategy: 'remapped_collision',
      product: preparedProduct
    });
  }

  const existingCategoryLower = new Set(existingCategoryIds.map((id) => id.trim().toLowerCase()));
  const categoryInserts: PlannedCategoryInsert[] = sourceCategories
    .filter((cat) => !existingCategoryLower.has(cat.id.toLowerCase()))
    .map((cat) => ({
      id: cat.id,
      label: cat.label,
      description: cat.description,
      image: cat.bannerImage
    }));

  return {
    existingProductCount: existingProducts.length,
    sourceCatalogCount: sourceProducts.length,
    directInserts,
    collisionRemappedInserts,
    skippedAlreadyPresent,
    categoryInserts,
    totalPlannedProductInserts: directInserts.length + collisionRemappedInserts.length
  };
}
