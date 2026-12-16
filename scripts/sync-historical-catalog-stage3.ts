import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { ORDERED_CATEGORIES, type CategoryMeta } from '../src/data/categories';
import {
  buildAdditiveSyncPlan,
  type AdditiveSyncPlan,
  type PlannedAdditiveProductInsert
} from '../src/data/historicalCatalogSync';
import { INITIAL_PRODUCTS } from '../src/data/products';
import { loadEnvironment } from '../src/db/connect';
import { createPostgresAdapter } from '../src/db/postgres-adapter';
import type { DbClient, DbExecutor } from '../src/db/types';
import type { Product } from '../src/types';

export const TARGET_RECOVERY_BRANCH = 'pre-stage3-backup-2026-12-16' as const;

export const EXPECTED_RECOVERY_BASELINE = {
  products: 35,
  users: 11,
  orders: 14,
  existingHistProducts: 0
} as const;

export const EXPECTED_SYNC_DELTAS = {
  directInserts: 79,
  remappedInserts: 33,
  totalInserts: 112,
  finalProducts: 147
} as const;

export interface OverlappingArchiveMeta {
  overlapsExistingId: string;
  reason: string;
}

/**
 * Approved near-duplicate historical products to insert with is_active = 0 (Archived)
 * so existing Neon storefront listings remain uncluttered while preserving catalog parity.
 */
export const APPROVED_ARCHIVED_OVERLAPPING_PRODUCTS: Readonly<
  Record<string, OverlappingArchiveMeta>
> = {
  'vyo-essen-01': {
    overlapsExistingId: 'vyo-ess-02',
    reason: 'Overlaps existing Pampore GI-Tagged Grade-A1 Mongra Saffron in essentials'
  },
  'vyo-essen-04': {
    overlapsExistingId: 'vyo-ess-01',
    reason: 'Overlaps existing A2 Gir Cow Bilona Ashwagandha Cultured Ghee in essentials'
  },
  'vyo-elec-06': {
    overlapsExistingId: 'vyo-elec-03',
    reason: 'Overlaps existing Hybrid ANC Headphones in electronics'
  },
  'vyo-hist-fash-07': {
    overlapsExistingId: 'vyo-fash-07',
    reason: 'Overlaps existing Kashi Pure Katan Silk Banarasi Saree in fashion'
  },
  'vyo-hist-bags-01': {
    overlapsExistingId: 'vyo-bags-01',
    reason: 'Overlaps existing Royal Bengal Leather Duffle Bag in bags'
  },
  'vyo-hist-fit-01': {
    overlapsExistingId: 'vyo-fit-01',
    reason: 'Overlaps existing Organic Cork & Natural Rubber Yoga Mat in fitness'
  },
  'vyo-hist-home-01': {
    overlapsExistingId: 'vyo-home-01',
    reason: 'Overlaps existing Moradabad Hand-Hammered Brass Urli in home'
  },
  'vyo-hist-home-02': {
    overlapsExistingId: 'vyo-home-02',
    reason: 'Overlaps existing Mulmul Cotton Dohar in home'
  }
};

export const APPROVED_ARCHIVED_TARGET_IDS: ReadonlySet<string> = new Set(
  Object.keys(APPROVED_ARCHIVED_OVERLAPPING_PRODUCTS)
);

export interface ExistingProductRowSnapshot {
  id: string;
  category: string;
  name: string;
  price: number;
  stock: number;
  sku: string | null;
  is_active: number | null;
  low_stock_threshold: number | null;
  updated_at: string | null;
  data_json: string;
}

export interface DatabaseFingerprint {
  products: number;
  users: number;
  orders: number;
  existingHistProducts: number;
}

export interface PreparedSyncProductRecord {
  planItem: PlannedAdditiveProductInsert;
  sourceProduct: Product;
  sqlRow: {
    id: string;
    category: string;
    name: string;
    price: number;
    stock: number;
    sku: string;
    is_active: 0 | 1;
    low_stock_threshold: number;
    updated_at: string;
    data_json: string;
  };
  parsedProduct: Product;
  archiveReason: string | null;
}

export interface ProductReferenceAuditItem {
  sourceProductOrigin: 'existing' | 'historical_direct' | 'historical_remapped';
  sourceProductOriginalId: string;
  sourceProductTargetId: string;
  sourceProductName: string;
  sourceIsActive: boolean;
  field: 'frequentlyBoughtTogetherIds';
  referencedId: string;
  resolutionStatus:
    | 'resolves_to_different_existing_product'
    | 'resolves_to_direct_historical_product'
    | 'resolves_to_same_existing_product'
    | 'dangling_missing_target';
  resolvedTargetId: string | null;
  resolvedTargetName: string | null;
  intendedHistoricalTargetId: string | null;
  intendedHistoricalName: string | null;
  note: string;
}

export interface ProductReferenceAuditReport {
  totalReferencesChecked: number;
  resolvesToDifferentProductCount: number;
  danglingMissingTargetCount: number;
  rewrittenCount: 0;
  items: ProductReferenceAuditItem[];
}

export interface RollbackPlanReport {
  targetBranch: string;
  primaryMethod: string;
  precheckSql: string;
  surgicalSqlTransaction: string;
  insertedIds: string[];
  preservedExistingIds: string[];
  expectedPostRollbackProductCount: number;
}

export interface OfflineSnapshotInput {
  products: ExistingProductRowSnapshot[];
  categories?: string[];
  usersCount: number;
  ordersCount: number;
}

export interface PostgresTargetGuardInput {
  databaseUrl: string;
  confirmBranch: string;
  expectedEndpoint: string;
  expectedDatabase: string;
  forbiddenProductionHosts?: string[];
}

export interface ValidatedPostgresTarget {
  targetHost: string;
  databaseName: string;
  operatorConfirmedBranch: string;
  productionHostCheckPerformed: boolean;
}

export interface TargetVerificationReport {
  operatorConfirmedBranch: string;
  branchIdentityIndependentlyVerified: false;
  endpointHostMatched: boolean;
  databaseNameMatched: boolean;
  knownProductionHostsChecked: boolean;
  limitationNote: string;
}

export interface PostSyncAuditReport {
  clean: boolean;
  unexpectedChangesDetected: boolean;
  expectedProductCount: number;
  actualProductCount: number;
  expectedHistProductCount: number;
  actualHistProductCount: number;
  plannedAdditionalInserts: number;
  alreadyPresentHistoricalCount: number;
  verifiedArchivedCount: number;
  verifiedActiveHistoricalCount: number;
  duplicateSkus: string[];
  sqlJsonParityErrors: string[];
  anomalies: string[];
}

export interface Stage3SyncOptions {
  apply?: boolean;
  postSyncCheck?: boolean;
  db?: DbClient;
  snapshot?: OfflineSnapshotInput;
  sourceProducts?: Product[];
  sourceCategories?: CategoryMeta[];
  expectedBaseline?: DatabaseFingerprint;
  expectedEndpoint?: string;
  expectedDatabase?: string;
  confirmedBranch?: string;
  knownProductionHostsChecked?: boolean;
  batchTimestamp?: string;
  /**
   * Internal test-only hooks for verifying idempotency and ACID mid-transaction rollback.
   * Not exposed via CLI flags.
   */
  testHooks?: {
    allowNonBaselineIdempotencyPass?: boolean;
    onBeforeProductInsert?: (index: number, record: PreparedSyncProductRecord) => void | Promise<void>;
    onAfterProductInsert?: (index: number, record: PreparedSyncProductRecord) => void | Promise<void>;
  };
}

export interface Stage3SyncReport {
  ok: boolean;
  mode: 'dry-run' | 'apply';
  postSyncCheck: boolean;
  targetBranch: string;
  targetSource: 'database' | 'offline-snapshot';
  targetHost: string | null;
  databaseName: string | null;
  targetVerification: TargetVerificationReport;
  fingerprint: DatabaseFingerprint;
  planSummary: {
    existingProductCount: number;
    sourceCatalogCount: number;
    directInsertCount: number;
    remappedInsertCount: number;
    totalPlannedInserts: number;
    skippedAlreadyPresentCount: number;
    activeInsertCount: number;
    archivedInsertCount: number;
    categoryInsertCount: number;
    expectedFinalProductCount: number;
  };
  appliedCounts: {
    productsInserted: number;
    categoriesInserted: number;
    finalProductCount: number;
    finalActiveCount: number;
    finalArchivedCount: number;
    originalRowsPreservedCount: number;
  } | null;
  postSyncAudit: PostSyncAuditReport | null;
  insertedIds: string[];
  directInsertedIds: string[];
  remappedInsertedIds: {
    originalHistoricalId: string;
    originalHistoricalSku: string;
    targetId: string;
    targetSku: string;
    isActive: boolean;
  }[];
  archivedInsertedIds: {
    targetId: string;
    targetSku: string;
    overlapsExistingId: string;
    reason: string;
  }[];
  preservedExistingIds: string[];
  referenceAudit: ProductReferenceAuditReport;
  rollbackPlan: RollbackPlanReport;
}

export interface SurgicalRollbackResult {
  ok: true;
  deletedCount: number;
  remainingProductCount: number;
  preservedExistingIds: string[];
  checkedTables: string[];
}

export function redactSecrets(input: unknown): string {
  const raw = input instanceof Error ? input.message : String(input ?? '');
  return raw
    .replace(/(postgres(?:ql)?:\/\/)([^/@\s]+@)/gi, '$1***@')
    .replace(/([?&](?:password|pass|pwd|token|secret|api_key|apikey)=)[^&\s]+/gi, '$1***')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1***');
}

const normalizeLower = (value: string | null | undefined): string =>
  (value || '').trim().toLowerCase();

const normalizeUpper = (value: string | null | undefined): string =>
  (value || '').trim().toUpperCase();

const isLocalhostHost = (host: string): boolean => {
  const lower = host.trim().toLowerCase();
  return lower === 'localhost' || lower === '127.0.0.1' || lower === '::1';
};

const SUSPECTED_PROD_HOST_LABELS = new Set([
  'main',
  'prod',
  'production',
  'live',
  'primary'
]);

const isSuspectedProductionHost = (host: string): boolean => {
  const lower = host.trim().toLowerCase();
  if (SUSPECTED_PROD_HOST_LABELS.has(lower)) return true;
  const parts = lower.split(/[.-]/).filter(Boolean);
  return parts.some((part) => part === 'prod' || part === 'production');
};

export function validatePostgresTargetSafety(
  input: PostgresTargetGuardInput
): ValidatedPostgresTarget {
  const branch = (input.confirmBranch || '').trim();
  if (branch !== TARGET_RECOVERY_BRANCH) {
    throw new Error(
      `Target branch confirmation mismatch. Expected "${TARGET_RECOVERY_BRANCH}", received "${branch || '(missing)'}".`
    );
  }

  const expectedEndpointRaw = (input.expectedEndpoint || '').trim().toLowerCase();
  if (!expectedEndpointRaw) {
    throw new Error(
      'Explicit recovery endpoint verification is required (--expected-endpoint=<neon-host> or VYORA_EXPECTED_PG_HOST). Branch-name confirmation alone is not sufficient.'
    );
  }
  if (
    expectedEndpointRaw.includes('://') ||
    expectedEndpointRaw.includes('@') ||
    expectedEndpointRaw.includes('/') ||
    expectedEndpointRaw.includes(':') ||
    /\s/.test(expectedEndpointRaw)
  ) {
    throw new Error(
      'Expected endpoint must be a bare PostgreSQL hostname without protocol, credentials, port, or path.'
    );
  }

  const expectedDb = (input.expectedDatabase || '').trim();
  if (!expectedDb) {
    throw new Error(
      'Explicit expected database name is required (--expected-db=<db-name> or VYORA_EXPECTED_PG_DB).'
    );
  }

  let parsed: URL;
  try {
    parsed = new URL((input.databaseUrl || '').trim());
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URI.');
  }

  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error(
      `DATABASE_URL must use postgres:// or postgresql:// (received "${parsed.protocol}").`
    );
  }

  const targetHost = parsed.hostname.trim().toLowerCase();
  if (!targetHost) {
    throw new Error('DATABASE_URL is missing a target hostname.');
  }

  if (targetHost !== expectedEndpointRaw) {
    throw new Error(
      `PostgreSQL endpoint mismatch: DATABASE_URL host "${targetHost}" does not match expected recovery endpoint "${expectedEndpointRaw}". Note: hostname matching alone cannot independently prove Neon branch identity.`
    );
  }

  const forbiddenHosts = (input.forbiddenProductionHosts || [])
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

  if (forbiddenHosts.includes(targetHost)) {
    throw new Error(
      `Refusing operation against known production endpoint "${targetHost}".`
    );
  }

  if (isSuspectedProductionHost(targetHost)) {
    throw new Error(
      `Refusing operation against production-labeled endpoint "${targetHost}".`
    );
  }

  const databaseName = parsed.pathname.replace(/^\/+/, '').trim();
  if (!databaseName) {
    throw new Error('DATABASE_URL is missing a target database name.');
  }

  if (databaseName !== expectedDb) {
    throw new Error(
      `PostgreSQL database mismatch: expected "${expectedDb}", received "${databaseName}".`
    );
  }

  const sslMode = (parsed.searchParams.get('sslmode') || '').trim().toLowerCase();
  const sslFlag = (parsed.searchParams.get('ssl') || '').trim().toLowerCase();
  if (
    !isLocalhostHost(targetHost) &&
    (sslMode === 'disable' || sslFlag === 'false' || sslFlag === '0' || sslFlag === 'disable')
  ) {
    throw new Error('Refusing non-TLS PostgreSQL connection to remote Neon endpoint.');
  }

  return {
    targetHost,
    databaseName,
    operatorConfirmedBranch: branch,
    productionHostCheckPerformed: forbiddenHosts.length > 0
  };
}

const hashProductRow = (row: ExistingProductRowSnapshot): string =>
  createHash('sha256')
    .update(
      JSON.stringify([
        row.id,
        row.category,
        row.name,
        Number(row.price),
        Number(row.stock),
        row.sku ?? null,
        row.is_active === null || row.is_active === undefined ? null : Number(row.is_active),
        row.low_stock_threshold === null || row.low_stock_threshold === undefined
          ? null
          : Number(row.low_stock_threshold),
        row.updated_at ?? '',
        row.data_json
      ])
    )
    .digest('hex');

export async function readDatabaseFingerprint(
  executor: DbExecutor
): Promise<DatabaseFingerprint> {
  const prodRow = await executor.get<{ count: number | string }>(
    'SELECT COUNT(*) AS count FROM products'
  );
  const userRow = await executor.get<{ count: number | string }>(
    'SELECT COUNT(*) AS count FROM users'
  );
  const orderRow = await executor.get<{ count: number | string }>(
    'SELECT COUNT(*) AS count FROM orders'
  );
  const histRow = await executor.get<{ count: number | string }>(
    "SELECT COUNT(*) AS count FROM products WHERE LOWER(id) LIKE 'vyo-hist-%'"
  );

  return {
    products: Number(prodRow?.count ?? 0),
    users: Number(userRow?.count ?? 0),
    orders: Number(orderRow?.count ?? 0),
    existingHistProducts: Number(histRow?.count ?? 0)
  };
}

export function assertFingerprintMatches(
  actual: DatabaseFingerprint,
  expected: DatabaseFingerprint
): void {
  const mismatches: string[] = [];
  if (actual.products !== expected.products) {
    mismatches.push(`products=${actual.products} (expected ${expected.products})`);
  }
  if (actual.users !== expected.users) {
    mismatches.push(`users=${actual.users} (expected ${expected.users})`);
  }
  if (actual.orders !== expected.orders) {
    mismatches.push(`orders=${actual.orders} (expected ${expected.orders})`);
  }
  if (actual.existingHistProducts !== expected.existingHistProducts) {
    mismatches.push(
      `vyo-hist-*=${actual.existingHistProducts} (expected ${expected.existingHistProducts})`
    );
  }

  if (mismatches.length > 0) {
    throw new Error(
      `Target database fingerprint mismatch for branch "${TARGET_RECOVERY_BRANCH}": ${mismatches.join(', ')}. Aborting without writes.`
    );
  }
}

export function prepareSyncProductRecords(
  plan: AdditiveSyncPlan,
  sourceProducts: Product[],
  batchTimestamp: string,
  archivedTargetIds: ReadonlySet<string> = APPROVED_ARCHIVED_TARGET_IDS
): PreparedSyncProductRecord[] {
  const sourceById = new Map<string, Product>(sourceProducts.map((p) => [p.id, p]));
  const allPlanned = [...plan.directInserts, ...plan.collisionRemappedInserts];

  return allPlanned.map((planItem) => {
    const sourceProduct = sourceById.get(planItem.originalHistoricalId);
    if (!sourceProduct) {
      throw new Error(
        `Missing source product definition for planned insert "${planItem.originalHistoricalId}".`
      );
    }

    const archiveMeta = APPROVED_ARCHIVED_OVERLAPPING_PRODUCTS[planItem.targetId];
    const shouldArchive = archivedTargetIds.has(planItem.targetId);
    const isActiveBool = !shouldArchive;
    const isActiveSql: 0 | 1 = isActiveBool ? 1 : 0;
    const lowStockThreshold = sourceProduct.lowStockThreshold ?? 10;

    // Preserve every field of sourceProduct verbatim, updating only target ID, target SKU,
    // initial archive visibility flag, threshold default, and sync timestamp.
    const preparedProduct: Product = {
      ...sourceProduct,
      id: planItem.targetId,
      sku: planItem.targetSku,
      isActive: isActiveBool,
      lowStockThreshold,
      updatedAt: batchTimestamp
    };

    const sqlRow = {
      id: planItem.targetId,
      category: preparedProduct.category,
      name: preparedProduct.name,
      price: Number(preparedProduct.discountPrice),
      stock: Number(preparedProduct.stockQuantity),
      sku: planItem.targetSku,
      is_active: isActiveSql,
      low_stock_threshold: Number(lowStockThreshold),
      updated_at: batchTimestamp,
      data_json: JSON.stringify(preparedProduct)
    };

    const record: PreparedSyncProductRecord = {
      planItem,
      sourceProduct,
      sqlRow,
      parsedProduct: preparedProduct,
      archiveReason: archiveMeta ? archiveMeta.reason : null
    };

    validatePreparedProductRecord(record);
    return record;
  });
}

export function validatePreparedProductRecord(record: PreparedSyncProductRecord): void {
  const { sourceProduct, parsedProduct, sqlRow, planItem } = record;
  const reparsed = JSON.parse(sqlRow.data_json) as Product;

  if (sqlRow.id !== planItem.targetId || reparsed.id !== planItem.targetId) {
    throw new Error(
      `ID consistency check failed for ${planItem.targetId}: sql=${sqlRow.id}, json=${reparsed.id}`
    );
  }
  if (
    normalizeUpper(sqlRow.sku) !== normalizeUpper(planItem.targetSku) ||
    normalizeUpper(reparsed.sku) !== normalizeUpper(planItem.targetSku)
  ) {
    throw new Error(
      `SKU consistency check failed for ${planItem.targetId}: sql=${sqlRow.sku}, json=${reparsed.sku}`
    );
  }
  if (sqlRow.category !== sourceProduct.category || reparsed.category !== sourceProduct.category) {
    throw new Error(`Category mismatch for ${planItem.targetId}`);
  }
  if (sqlRow.name !== sourceProduct.name || reparsed.name !== sourceProduct.name) {
    throw new Error(`Name mismatch for ${planItem.targetId}`);
  }
  if (
    Number(sqlRow.price) !== Number(sourceProduct.discountPrice) ||
    Number(reparsed.discountPrice) !== Number(sourceProduct.discountPrice)
  ) {
    throw new Error(`Price mismatch for ${planItem.targetId}`);
  }
  if (
    Number(sqlRow.stock) !== Number(sourceProduct.stockQuantity) ||
    Number(reparsed.stockQuantity) !== Number(sourceProduct.stockQuantity)
  ) {
    throw new Error(`Stock mismatch for ${planItem.targetId}`);
  }
  if (Boolean(reparsed.isActive) !== (sqlRow.is_active === 1)) {
    throw new Error(`Active flag mismatch for ${planItem.targetId}`);
  }
  if (!reparsed.primaryImage || !Array.isArray(reparsed.images) || reparsed.images.length === 0) {
    throw new Error(`Missing product images for ${planItem.targetId}`);
  }

  // Verify all historical fields (images, description, variants, metadata, FBT, reviews, etc.)
  // were preserved byte-for-byte relative to sourceProduct.
  const excludedKeys = new Set(['id', 'sku', 'isActive', 'lowStockThreshold', 'updatedAt']);
  for (const key of Object.keys(sourceProduct) as (keyof Product)[]) {
    if (excludedKeys.has(String(key))) continue;
    if (!isDeepStrictEqual(sourceProduct[key], parsedProduct[key])) {
      throw new Error(
        `Historical field "${String(key)}" drifted during preparation for ${planItem.targetId}.`
      );
    }
    if (!isDeepStrictEqual(sourceProduct[key], reparsed[key])) {
      throw new Error(
        `Historical JSON field "${String(key)}" failed round-trip parity for ${planItem.targetId}.`
      );
    }
  }
}

export function verifyIdAndCaseInsensitiveSkuUniqueness(
  existingRows: readonly ExistingProductRowSnapshot[],
  preparedRecords: readonly PreparedSyncProductRecord[]
): void {
  const seenIdsLower = new Map<string, string>();
  const seenSkusLower = new Map<string, string>();

  for (const row of existingRows) {
    const idLower = normalizeLower(row.id);
    if (!idLower) {
      throw new Error('Existing product row contains an empty id.');
    }
    if (seenIdsLower.has(idLower)) {
      throw new Error(`Existing database has duplicate case-insensitive product id "${row.id}".`);
    }
    seenIdsLower.set(idLower, row.id);

    const skuLower = normalizeLower(row.sku);
    if (skuLower) {
      if (seenSkusLower.has(skuLower)) {
        throw new Error(
          `Existing database already contains duplicate case-insensitive SKU "${row.sku}" (${seenSkusLower.get(skuLower)} vs ${row.id}).`
        );
      }
      seenSkusLower.set(skuLower, row.id);
    }
  }

  for (const record of preparedRecords) {
    const { id, sku } = record.sqlRow;
    const idLower = normalizeLower(id);
    const skuLower = normalizeLower(sku);

    if (!idLower || !skuLower) {
      throw new Error(`Planned product insert is missing a non-empty id/sku (id="${id}", sku="${sku}").`);
    }

    if (seenIdsLower.has(idLower)) {
      throw new Error(
        `Pre-flight uniqueness check aborted: planned product ID "${id}" collides with existing/duplicate ID "${seenIdsLower.get(idLower)}".`
      );
    }

    if (seenSkusLower.has(skuLower)) {
      throw new Error(
        `Pre-flight uniqueness check aborted: planned SKU "${sku}" for "${id}" collides (case-insensitively) with SKU already used by "${seenSkusLower.get(skuLower)}".`
      );
    }

    seenIdsLower.set(idLower, id);
    seenSkusLower.set(skuLower, id);
  }
}

export function auditProductReferences(
  existingRows: readonly ExistingProductRowSnapshot[],
  plan: AdditiveSyncPlan,
  preparedRecords: readonly PreparedSyncProductRecord[]
): ProductReferenceAuditReport {
  const existingById = new Map<string, { id: string; name: string; isActive: boolean; parsed: Product | null }>();
  for (const row of existingRows) {
    let parsed: Product | null = null;
    try {
      parsed = JSON.parse(row.data_json) as Product;
    } catch {
      parsed = null;
    }
    existingById.set(row.id, {
      id: row.id,
      name: row.name,
      isActive: row.is_active === null || row.is_active === undefined ? true : Number(row.is_active) !== 0,
      parsed
    });
  }

  const plannedByTargetId = new Map<string, PreparedSyncProductRecord>();
  const remappedByOriginalId = new Map<string, PreparedSyncProductRecord>();
  for (const record of preparedRecords) {
    plannedByTargetId.set(record.sqlRow.id, record);
    if (record.planItem.strategy === 'remapped_collision') {
      remappedByOriginalId.set(record.planItem.originalHistoricalId, record);
    }
  }

  const resolvePostSyncTarget = (id: string): { id: string; name: string; source: 'existing' | 'planned' } | null => {
    const existing = existingById.get(id);
    if (existing) {
      return { id: existing.id, name: existing.name, source: 'existing' };
    }
    const planned = plannedByTargetId.get(id);
    if (planned) {
      return { id: planned.sqlRow.id, name: planned.sqlRow.name, source: 'planned' };
    }
    return null;
  };

  const items: ProductReferenceAuditItem[] = [];

  // 1. Check existing rows' frequentlyBoughtTogetherIds (if any)
  for (const existing of existingById.values()) {
    const fbt = existing.parsed?.frequentlyBoughtTogetherIds;
    if (!Array.isArray(fbt) || fbt.length === 0) continue;
    for (const refId of fbt) {
      const target = resolvePostSyncTarget(refId);
      items.push({
        sourceProductOrigin: 'existing',
        sourceProductOriginalId: existing.id,
        sourceProductTargetId: existing.id,
        sourceProductName: existing.name,
        sourceIsActive: existing.isActive,
        field: 'frequentlyBoughtTogetherIds',
        referencedId: refId,
        resolutionStatus: target ? 'resolves_to_same_existing_product' : 'dangling_missing_target',
        resolvedTargetId: target?.id ?? null,
        resolvedTargetName: target?.name ?? null,
        intendedHistoricalTargetId: null,
        intendedHistoricalName: null,
        note: target
          ? `Existing product reference "${refId}" resolves cleanly to existing product.`
          : `Existing product reference "${refId}" has no target in post-sync catalog.`
      });
    }
  }

  // 2. Check all planned historical products' frequentlyBoughtTogetherIds without rewriting them
  for (const record of preparedRecords) {
    const fbt = record.parsedProduct.frequentlyBoughtTogetherIds;
    if (!Array.isArray(fbt) || fbt.length === 0) continue;

    const originType =
      record.planItem.strategy === 'remapped_collision'
        ? 'historical_remapped'
        : 'historical_direct';

    for (const refId of fbt) {
      const resolved = resolvePostSyncTarget(refId);
      const remappedIntended = remappedByOriginalId.get(refId);

      if (!resolved) {
        items.push({
          sourceProductOrigin: originType,
          sourceProductOriginalId: record.planItem.originalHistoricalId,
          sourceProductTargetId: record.sqlRow.id,
          sourceProductName: record.sqlRow.name,
          sourceIsActive: record.sqlRow.is_active === 1,
          field: 'frequentlyBoughtTogetherIds',
          referencedId: refId,
          resolutionStatus: 'dangling_missing_target',
          resolvedTargetId: null,
          resolvedTargetName: null,
          intendedHistoricalTargetId: remappedIntended?.sqlRow.id ?? null,
          intendedHistoricalName: remappedIntended?.sqlRow.name ?? null,
          note: `Reference "${refId}" does not exist in post-sync catalog; preserved verbatim without silent rewrite.`
        });
        continue;
      }

      if (remappedIntended && resolved.source === 'existing') {
        items.push({
          sourceProductOrigin: originType,
          sourceProductOriginalId: record.planItem.originalHistoricalId,
          sourceProductTargetId: record.sqlRow.id,
          sourceProductName: record.sqlRow.name,
          sourceIsActive: record.sqlRow.is_active === 1,
          field: 'frequentlyBoughtTogetherIds',
          referencedId: refId,
          resolutionStatus: 'resolves_to_different_existing_product',
          resolvedTargetId: resolved.id,
          resolvedTargetName: resolved.name,
          intendedHistoricalTargetId: remappedIntended.sqlRow.id,
          intendedHistoricalName: remappedIntended.sqlRow.name,
          note: `Unmodified "${refId}" resolves to existing Neon product "${resolved.name}" (${resolved.id}) instead of remapped historical product "${remappedIntended.sqlRow.name}" (${remappedIntended.sqlRow.id}). Preserved verbatim per policy.`
        });
      } else {
        items.push({
          sourceProductOrigin: originType,
          sourceProductOriginalId: record.planItem.originalHistoricalId,
          sourceProductTargetId: record.sqlRow.id,
          sourceProductName: record.sqlRow.name,
          sourceIsActive: record.sqlRow.is_active === 1,
          field: 'frequentlyBoughtTogetherIds',
          referencedId: refId,
          resolutionStatus: 'resolves_to_direct_historical_product',
          resolvedTargetId: resolved.id,
          resolvedTargetName: resolved.name,
          intendedHistoricalTargetId: resolved.id,
          intendedHistoricalName: resolved.name,
          note: `Resolves directly to "${resolved.name}" (${resolved.id}).`
        });
      }
    }
  }

  // Also ensure plan counts aren't ignored in unused reference check
  void plan;

  return {
    totalReferencesChecked: items.length,
    resolvesToDifferentProductCount: items.filter(
      (i) => i.resolutionStatus === 'resolves_to_different_existing_product'
    ).length,
    danglingMissingTargetCount: items.filter(
      (i) => i.resolutionStatus === 'dangling_missing_target'
    ).length,
    rewrittenCount: 0,
    items
  };
}

export function buildRollbackPlanReport(
  insertedIds: readonly string[],
  preservedExistingIds: readonly string[]
): RollbackPlanReport {
  const quoteList = (ids: readonly string[]) =>
    ids.map((id) => `'${id.replace(/'/g, "''")}'`).join(', ');

  const insertedSqlList = insertedIds.length > 0 ? quoteList(insertedIds) : "'__NONE__'";
  const preservedSqlList =
    preservedExistingIds.length > 0 ? quoteList(preservedExistingIds) : "'__NONE__'";

  const precheckSql = [
    '-- 1. Relational foreign/product_id checks (all must be 0)',
    `SELECT 'cart_items' AS tbl, COUNT(*) AS refs FROM cart_items WHERE product_id IN (${insertedSqlList})`,
    `UNION ALL SELECT 'wishlists', COUNT(*) FROM wishlists WHERE product_id IN (${insertedSqlList})`,
    `UNION ALL SELECT 'product_reviews', COUNT(*) FROM product_reviews WHERE product_id IN (${insertedSqlList})`,
    `UNION ALL SELECT 'inventory_logs', COUNT(*) FROM inventory_logs WHERE product_id IN (${insertedSqlList})`,
    `UNION ALL SELECT 'return_items', COUNT(*) FROM return_items WHERE product_id IN (${insertedSqlList})`,
    '',
    '-- 2. Malformed JSON fail-closed checks (all must be 0)',
    `UNION ALL SELECT 'orders_malformed_json', COUNT(*) FROM orders WHERE NOT pg_input_is_valid(data_json, 'jsonb')`,
    `UNION ALL SELECT 'payment_intents_malformed_json', COUNT(*) FROM payment_intents WHERE NOT pg_input_is_valid(data_json, 'jsonb')`,
    `UNION ALL SELECT 'products_malformed_json', COUNT(*) FROM products WHERE NOT pg_input_is_valid(data_json, 'jsonb')`,
    `UNION ALL SELECT 'home_banners_malformed_json', COUNT(*) FROM home_banners WHERE NOT pg_input_is_valid(data_json, 'jsonb')`,
    `UNION ALL SELECT 'cms_settings_malformed_json', COUNT(*) FROM cms_settings WHERE NOT pg_input_is_valid(content_json, 'jsonb')`,
    '',
    '-- 3. JSON-based product reference checks (all must be 0)',
    `UNION ALL SELECT 'orders_json_items', COUNT(*) FROM orders o WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(o.data_json::jsonb->'items', '[]'::jsonb)) item WHERE COALESCE(item->>'productId', item->>'product_id', item->'product'->>'id', item->>'id') IN (${insertedSqlList}))`,
    `UNION ALL SELECT 'payment_intents_json_refs', COUNT(*) FROM payment_intents pi WHERE (pi.data_json::jsonb->>'productId') IN (${insertedSqlList}) OR (pi.data_json::jsonb->>'product_id') IN (${insertedSqlList}) OR EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(pi.data_json::jsonb->'items', '[]'::jsonb)) item WHERE COALESCE(item->>'productId', item->>'product_id', item->'product'->>'id', item->>'id') IN (${insertedSqlList})) OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(COALESCE(pi.data_json::jsonb->'productIds', '[]'::jsonb)) pid WHERE pid IN (${insertedSqlList}))`,
    `UNION ALL SELECT 'other_products_fbt_json', COUNT(*) FROM products p WHERE p.id NOT IN (${insertedSqlList}) AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(COALESCE(p.data_json::jsonb->'frequentlyBoughtTogetherIds', '[]'::jsonb)) ref_id WHERE ref_id IN (${insertedSqlList}))`,
    `UNION ALL SELECT 'home_banners_json_refs', COUNT(*) FROM home_banners hb WHERE (hb.data_json::jsonb->>'productId') IN (${insertedSqlList}) OR (hb.data_json::jsonb->>'product_id') IN (${insertedSqlList}) OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(COALESCE(hb.data_json::jsonb->'productIds', '[]'::jsonb)) pid WHERE pid IN (${insertedSqlList}))`,
    `UNION ALL SELECT 'cms_settings_json_refs', COUNT(*) FROM cms_settings cs WHERE (cs.content_json::jsonb->>'productId') IN (${insertedSqlList}) OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(COALESCE(cs.content_json::jsonb->'featuredProductIds', '[]'::jsonb)) pid WHERE pid IN (${insertedSqlList}));`
  ].join('\n');

  const surgicalSqlTransaction = [
    'BEGIN;',
    `DELETE FROM products WHERE id IN (${insertedSqlList}) AND id NOT IN (${preservedSqlList});`,
    `-- Verify COUNT(*) = ${preservedExistingIds.length} before COMMIT`,
    'COMMIT;'
  ].join('\n');

  return {
    targetBranch: TARGET_RECOVERY_BRANCH,
    primaryMethod:
      `Reset or discard Neon recovery branch "${TARGET_RECOVERY_BRANCH}" in Neon Console (zero impact on main).`,
    precheckSql,
    surgicalSqlTransaction,
    insertedIds: [...insertedIds],
    preservedExistingIds: [...preservedExistingIds],
    expectedPostRollbackProductCount: preservedExistingIds.length
  };
}

const PRODUCT_SINGLE_REF_KEYS = new Set([
  'productId',
  'product_id',
  'featuredProductId',
  'primaryProductId'
]);

const PRODUCT_ARRAY_REF_KEYS = new Set([
  'frequentlyBoughtTogetherIds',
  'productIds',
  'featuredProductIds',
  'relatedProductIds',
  'recommendedProductIds'
]);

const PRODUCT_ITEM_COLLECTION_KEYS = new Set([
  'items',
  'cartItems',
  'lineItems',
  'orderItems'
]);

const URL_REF_KEYS = new Set(['link', 'href', 'ctaLink', 'url', 'targetUrl']);

function parseJsonStrictOrThrow(rawJson: string, contextLabel: string): unknown {
  if (typeof rawJson !== 'string' || !rawJson.trim()) {
    throw new Error(
      `Surgical rollback aborted: empty or non-string JSON in ${contextLabel}.`
    );
  }
  try {
    return JSON.parse(rawJson) as unknown;
  } catch (error) {
    throw new Error(
      `Surgical rollback aborted: malformed JSON in ${contextLabel}: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

function findInsertedProductRefsInJson(
  value: unknown,
  insertedSetLower: ReadonlySet<string>,
  currentPath = '$'
): { path: string; refId: string }[] {
  const matches: { path: string; refId: string }[] = [];

  const visit = (node: unknown, path: string, insideItemCollection: boolean): void => {
    if (node === null || node === undefined) return;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i += 1) {
        visit(node[i], `${path}[${i}]`, insideItemCollection);
      }
      return;
    }
    if (typeof node !== 'object') return;

    const record = node as Record<string, unknown>;
    if (insideItemCollection && typeof record.id === 'string') {
      const idLower = normalizeLower(record.id);
      if (insertedSetLower.has(idLower)) {
        matches.push({ path: `${path}.id`, refId: record.id });
      }
    }

    for (const [key, val] of Object.entries(record)) {
      const nextPath = `${path}.${key}`;
      if (PRODUCT_SINGLE_REF_KEYS.has(key) && typeof val === 'string') {
        if (insertedSetLower.has(normalizeLower(val))) {
          matches.push({ path: nextPath, refId: val });
        }
        continue;
      }

      if (PRODUCT_ARRAY_REF_KEYS.has(key)) {
        if (!Array.isArray(val)) {
          throw new Error(
            `Surgical rollback aborted: expected array at ${nextPath}, received ${typeof val}.`
          );
        }
        for (let i = 0; i < val.length; i += 1) {
          const entry = val[i];
          if (typeof entry === 'string' && insertedSetLower.has(normalizeLower(entry))) {
            matches.push({ path: `${nextPath}[${i}]`, refId: entry });
          } else if (entry && typeof entry === 'object') {
            visit(entry, `${nextPath}[${i}]`, true);
          }
        }
        continue;
      }

      if (PRODUCT_ITEM_COLLECTION_KEYS.has(key)) {
        if (!Array.isArray(val)) {
          throw new Error(
            `Surgical rollback aborted: expected item array at ${nextPath}, received ${typeof val}.`
          );
        }
        for (let i = 0; i < val.length; i += 1) {
          visit(val[i], `${nextPath}[${i}]`, true);
        }
        continue;
      }

      if (URL_REF_KEYS.has(key) && typeof val === 'string') {
        const productRouteMatch = /\/product\/([^/?#]+)/i.exec(val);
        if (productRouteMatch?.[1] && insertedSetLower.has(normalizeLower(productRouteMatch[1]))) {
          matches.push({ path: nextPath, refId: productRouteMatch[1] });
        }
        const queryMatch = /[?&]productId=([^&#]+)/i.exec(val);
        if (queryMatch?.[1] && insertedSetLower.has(normalizeLower(queryMatch[1]))) {
          matches.push({ path: nextPath, refId: queryMatch[1] });
        }
      }

      if (val && typeof val === 'object') {
        visit(val, nextPath, insideItemCollection && key === 'product');
      }
    }
  };

  visit(value, currentPath, false);
  return matches;
}

export async function rollbackStage3HistoricalSync(
  db: DbClient,
  insertedIds: readonly string[],
  preservedExistingIds: readonly string[]
): Promise<SurgicalRollbackResult> {
  if (insertedIds.length === 0) {
    const row = await db.get<{ count: number | string }>('SELECT COUNT(*) AS count FROM products');
    return {
      ok: true,
      deletedCount: 0,
      remainingProductCount: Number(row?.count ?? 0),
      preservedExistingIds: [...preservedExistingIds],
      checkedTables: []
    };
  }

  const preservedSet = new Set(preservedExistingIds.map((id) => normalizeLower(id)));
  const overlap = insertedIds.filter((id) => preservedSet.has(normalizeLower(id)));
  if (overlap.length > 0) {
    throw new Error(
      `Rollback safety abort: insertedIds overlaps preservedExistingIds (${overlap.join(', ')}).`
    );
  }

  const insertedSetLower = new Set(insertedIds.map((id) => normalizeLower(id)));
  const insertedIdsLower = Array.from(insertedSetLower);

  return db.transaction(async (tx) => {
    const checkedTables: string[] = [];
    const lowerPlaceholders = insertedIdsLower.map(() => '?').join(', ');

    // 1. Relational table product_id reference checks (case-insensitive)
    const refTables: { table: string; sql: string }[] = [
      {
        table: 'cart_items',
        sql: `SELECT COUNT(*) AS count FROM cart_items WHERE LOWER(product_id) IN (${lowerPlaceholders})`
      },
      {
        table: 'wishlists',
        sql: `SELECT COUNT(*) AS count FROM wishlists WHERE LOWER(product_id) IN (${lowerPlaceholders})`
      },
      {
        table: 'product_reviews',
        sql: `SELECT COUNT(*) AS count FROM product_reviews WHERE LOWER(product_id) IN (${lowerPlaceholders})`
      },
      {
        table: 'inventory_logs',
        sql: `SELECT COUNT(*) AS count FROM inventory_logs WHERE LOWER(product_id) IN (${lowerPlaceholders})`
      },
      {
        table: 'return_items',
        sql: `SELECT COUNT(*) AS count FROM return_items WHERE LOWER(product_id) IN (${lowerPlaceholders})`
      }
    ];

    for (const check of refTables) {
      checkedTables.push(check.table);
      const row = await tx.get<{ count: number | string }>(check.sql, ...insertedIdsLower);
      const count = Number(row?.count ?? 0);
      if (count > 0) {
        throw new Error(
          `Surgical rollback aborted: ${check.table} has ${count} reference(s) to inserted product IDs. Use Neon branch reset instead.`
        );
      }
    }

    // 2. Fail-closed JSON inspection on orders.data_json
    checkedTables.push('orders.data_json');
    const orderRows = await tx.all<{ id: string; data_json: string }>(
      'SELECT id, data_json FROM orders ORDER BY id ASC'
    );
    for (const order of orderRows) {
      const parsedOrder = parseJsonStrictOrThrow(order.data_json, `orders(${order.id}).data_json`);
      const refs = findInsertedProductRefsInJson(parsedOrder, insertedSetLower);
      if (refs.length > 0) {
        throw new Error(
          `Surgical rollback aborted: orders(${order.id}).data_json references inserted product "${refs[0].refId}" at ${refs[0].path}.`
        );
      }
    }

    // 3. Fail-closed JSON inspection on payment_intents.data_json
    checkedTables.push('payment_intents.data_json');
    const paymentIntentRows = await tx.all<{ razorpay_order_id: string; data_json: string }>(
      'SELECT razorpay_order_id, data_json FROM payment_intents ORDER BY razorpay_order_id ASC'
    );
    for (const intent of paymentIntentRows) {
      const parsedIntent = parseJsonStrictOrThrow(
        intent.data_json,
        `payment_intents(${intent.razorpay_order_id}).data_json`
      );
      const refs = findInsertedProductRefsInJson(parsedIntent, insertedSetLower);
      if (refs.length > 0) {
        throw new Error(
          `Surgical rollback aborted: payment_intents(${intent.razorpay_order_id}).data_json references inserted product "${refs[0].refId}" at ${refs[0].path}.`
        );
      }
    }

    // 4. Fail-closed JSON inspection on all products.data_json; non-inserted products must not
    // reference inserted IDs in frequentlyBoughtTogetherIds or any nested product reference.
    checkedTables.push('products.data_json');
    const allProductRows = await tx.all<{ id: string; data_json: string }>(
      'SELECT id, data_json FROM products ORDER BY id ASC'
    );
    for (const prod of allProductRows) {
      const parsedProd = parseJsonStrictOrThrow(prod.data_json, `products(${prod.id}).data_json`);
      if (!insertedSetLower.has(normalizeLower(prod.id))) {
        const refs = findInsertedProductRefsInJson(parsedProd, insertedSetLower);
        if (refs.length > 0) {
          throw new Error(
            `Surgical rollback aborted: product "${prod.id}" references inserted product "${refs[0].refId}" at ${refs[0].path}.`
          );
        }
      }
    }

    // 5. Fail-closed JSON inspection on home_banners, cms_settings, and cms_publication_history
    checkedTables.push('home_banners.data_json');
    const bannerRows = await tx.all<{ id: string; data_json: string }>(
      'SELECT id, data_json FROM home_banners ORDER BY id ASC'
    );
    for (const banner of bannerRows) {
      const parsedBanner = parseJsonStrictOrThrow(
        banner.data_json,
        `home_banners(${banner.id}).data_json`
      );
      const refs = findInsertedProductRefsInJson(parsedBanner, insertedSetLower);
      if (refs.length > 0) {
        throw new Error(
          `Surgical rollback aborted: home_banners(${banner.id}).data_json references inserted product "${refs[0].refId}" at ${refs[0].path}.`
        );
      }
    }

    checkedTables.push('cms_settings.content_json');
    const cmsRows = await tx.all<{ id: string; content_json: string }>(
      'SELECT id, content_json FROM cms_settings ORDER BY id ASC'
    );
    for (const cms of cmsRows) {
      const parsedCms = parseJsonStrictOrThrow(
        cms.content_json,
        `cms_settings(${cms.id}).content_json`
      );
      const refs = findInsertedProductRefsInJson(parsedCms, insertedSetLower);
      if (refs.length > 0) {
        throw new Error(
          `Surgical rollback aborted: cms_settings(${cms.id}).content_json references inserted product "${refs[0].refId}" at ${refs[0].path}.`
        );
      }
    }

    checkedTables.push('cms_publication_history.snapshot_json');
    const cmsHistoryRows = await tx.all<{ id: string; snapshot_json: string }>(
      'SELECT id, snapshot_json FROM cms_publication_history ORDER BY id ASC'
    );
    for (const hist of cmsHistoryRows) {
      const parsedHist = parseJsonStrictOrThrow(
        hist.snapshot_json,
        `cms_publication_history(${hist.id}).snapshot_json`
      );
      const refs = findInsertedProductRefsInJson(parsedHist, insertedSetLower);
      if (refs.length > 0) {
        throw new Error(
          `Surgical rollback aborted: cms_publication_history(${hist.id}).snapshot_json references inserted product "${refs[0].refId}" at ${refs[0].path}.`
        );
      }
    }

    const placeholders = insertedIds.map(() => '?').join(', ');
    const preservedPlaceholders = preservedExistingIds.map(() => '?').join(', ');
    const deleteSql =
      preservedExistingIds.length > 0
        ? `DELETE FROM products WHERE id IN (${placeholders}) AND id NOT IN (${preservedPlaceholders})`
        : `DELETE FROM products WHERE id IN (${placeholders})`;
    const deleteParams =
      preservedExistingIds.length > 0
        ? [...insertedIds, ...preservedExistingIds]
        : [...insertedIds];

    const res = await tx.run(deleteSql, ...deleteParams);
    const remainingRow = await tx.get<{ count: number | string }>(
      'SELECT COUNT(*) AS count FROM products'
    );
    const remainingCount = Number(remainingRow?.count ?? 0);
    if (remainingCount !== preservedExistingIds.length) {
      throw new Error(
        `Surgical rollback verification failed: expected ${preservedExistingIds.length} remaining products, found ${remainingCount}. Rolling back delete.`
      );
    }

    return {
      ok: true,
      deletedCount: Number(res.changes ?? 0),
      remainingProductCount: remainingCount,
      preservedExistingIds: [...preservedExistingIds],
      checkedTables
    };
  });
}

function buildPostSyncAuditReport(
  existingRows: readonly ExistingProductRowSnapshot[],
  fingerprint: DatabaseFingerprint,
  plan: AdditiveSyncPlan,
  expectedBaseline: DatabaseFingerprint
): PostSyncAuditReport {
  const anomalies: string[] = [];
  const duplicateSkus: string[] = [];
  const sqlJsonParityErrors: string[] = [];

  if (fingerprint.products !== EXPECTED_SYNC_DELTAS.finalProducts) {
    anomalies.push(
      `Expected ${EXPECTED_SYNC_DELTAS.finalProducts} products after sync, found ${fingerprint.products}.`
    );
  }
  if (fingerprint.existingHistProducts !== EXPECTED_SYNC_DELTAS.remappedInserts) {
    anomalies.push(
      `Expected ${EXPECTED_SYNC_DELTAS.remappedInserts} vyo-hist-* products after sync, found ${fingerprint.existingHistProducts}.`
    );
  }
  if (fingerprint.users !== expectedBaseline.users) {
    anomalies.push(
      `Expected ${expectedBaseline.users} users, found ${fingerprint.users}.`
    );
  }
  if (fingerprint.orders !== expectedBaseline.orders) {
    anomalies.push(
      `Expected ${expectedBaseline.orders} orders, found ${fingerprint.orders}.`
    );
  }
  if (plan.totalPlannedProductInserts !== 0) {
    anomalies.push(
      `Expected 0 remaining historical inserts, found ${plan.totalPlannedProductInserts}.`
    );
  }
  if (plan.skippedAlreadyPresent.length !== EXPECTED_SYNC_DELTAS.totalInserts) {
    anomalies.push(
      `Expected ${EXPECTED_SYNC_DELTAS.totalInserts} already-present historical products, found ${plan.skippedAlreadyPresent.length}.`
    );
  }

  const seenSkus = new Map<string, string>();
  const rowById = new Map<string, ExistingProductRowSnapshot>();
  for (const row of existingRows) {
    rowById.set(row.id, row);
    const skuLower = normalizeLower(row.sku);
    if (skuLower) {
      if (seenSkus.has(skuLower)) {
        duplicateSkus.push(`${row.sku} (${seenSkus.get(skuLower)} vs ${row.id})`);
      } else {
        seenSkus.set(skuLower, row.id);
      }
    }

    try {
      const parsed = JSON.parse(row.data_json) as Product;
      if (parsed.id !== row.id) {
        sqlJsonParityErrors.push(`${row.id}: JSON id "${parsed.id}" != SQL id "${row.id}"`);
      }
      if (row.sku && normalizeUpper(parsed.sku) !== normalizeUpper(row.sku)) {
        sqlJsonParityErrors.push(`${row.id}: JSON sku "${parsed.sku}" != SQL sku "${row.sku}"`);
      }
      const sqlActive = row.is_active === null || row.is_active === undefined ? true : Number(row.is_active) !== 0;
      if (parsed.isActive !== undefined && Boolean(parsed.isActive) !== sqlActive) {
        sqlJsonParityErrors.push(`${row.id}: JSON isActive (${parsed.isActive}) != SQL is_active (${row.is_active})`);
      }
    } catch (err) {
      sqlJsonParityErrors.push(
        `${row.id}: malformed data_json (${err instanceof Error ? err.message : String(err)})`
      );
    }
  }

  let verifiedArchivedCount = 0;
  let verifiedActiveHistoricalCount = 0;
  for (const entry of plan.skippedAlreadyPresent) {
    const matchedRow = rowById.get(entry.matchedExistingId);
    if (!matchedRow) continue;
    const isSqlActive =
      matchedRow.is_active === null || matchedRow.is_active === undefined
        ? true
        : Number(matchedRow.is_active) !== 0;
    const shouldBeArchived = APPROVED_ARCHIVED_TARGET_IDS.has(entry.matchedExistingId);
    if (shouldBeArchived) {
      if (!isSqlActive) {
        verifiedArchivedCount += 1;
      } else {
        anomalies.push(`Approved archived product "${entry.matchedExistingId}" is unexpectedly active (is_active=1).`);
      }
    } else if (isSqlActive) {
      verifiedActiveHistoricalCount += 1;
    } else {
      anomalies.push(`Non-overlapping historical product "${entry.matchedExistingId}" is unexpectedly inactive (is_active=0).`);
    }
  }

  if (duplicateSkus.length > 0) {
    anomalies.push(`Duplicate case-insensitive SKUs detected: ${duplicateSkus.join(', ')}`);
  }
  if (sqlJsonParityErrors.length > 0) {
    anomalies.push(`SQL/JSON parity errors: ${sqlJsonParityErrors.join('; ')}`);
  }

  return {
    clean: anomalies.length === 0,
    unexpectedChangesDetected: anomalies.length > 0,
    expectedProductCount: EXPECTED_SYNC_DELTAS.finalProducts,
    actualProductCount: fingerprint.products,
    expectedHistProductCount: EXPECTED_SYNC_DELTAS.remappedInserts,
    actualHistProductCount: fingerprint.existingHistProducts,
    plannedAdditionalInserts: plan.totalPlannedProductInserts,
    alreadyPresentHistoricalCount: plan.skippedAlreadyPresent.length,
    verifiedArchivedCount,
    verifiedActiveHistoricalCount,
    duplicateSkus,
    sqlJsonParityErrors,
    anomalies
  };
}

export async function runStage3HistoricalCatalogSync(
  options: Stage3SyncOptions
): Promise<Stage3SyncReport> {
  const mode: 'dry-run' | 'apply' = options.apply ? 'apply' : 'dry-run';
  const postSyncCheck = Boolean(options.postSyncCheck);

  if (postSyncCheck && options.apply) {
    throw new Error(
      '--post-sync-check is strictly read-only and cannot be combined with --apply.'
    );
  }

  const sourceProducts = options.sourceProducts ?? INITIAL_PRODUCTS;
  const sourceCategories = options.sourceCategories ?? ORDERED_CATEGORIES;
  const expectedBaseline = options.expectedBaseline ?? EXPECTED_RECOVERY_BASELINE;
  const batchTimestamp = options.batchTimestamp ?? new Date().toISOString();

  if (options.snapshot && options.db) {
    throw new Error('Specify either a database client or an offline snapshot, not both.');
  }
  if (options.snapshot && mode === 'apply') {
    throw new Error('Cannot run --apply against an offline snapshot. Offline snapshots support --dry-run only.');
  }
  if (!options.snapshot && !options.db) {
    throw new Error('No database client or offline snapshot supplied.');
  }

  let existingRows: ExistingProductRowSnapshot[];
  let existingCategoryIds: string[];
  let fingerprint: DatabaseFingerprint;
  let detectedDatabaseName: string | null = options.expectedDatabase?.trim() || null;

  if (options.snapshot) {
    existingRows = options.snapshot.products;
    existingCategoryIds =
      options.snapshot.categories ??
      Array.from(new Set(existingRows.map((row) => row.category)));
    fingerprint = {
      products: existingRows.length,
      users: options.snapshot.usersCount,
      orders: options.snapshot.ordersCount,
      existingHistProducts: existingRows.filter((r) =>
        normalizeLower(r.id).startsWith('vyo-hist-')
      ).length
    };
  } else {
    const db = options.db!;
    if (db.dialect === 'postgres' && options.expectedDatabase) {
      const dbRow = await db.get<{ db_name: string }>('SELECT current_database() AS db_name');
      detectedDatabaseName = (dbRow?.db_name || '').trim() || detectedDatabaseName;
      if (detectedDatabaseName !== options.expectedDatabase.trim()) {
        throw new Error(
          `Connected PostgreSQL database "${detectedDatabaseName}" does not match expected database "${options.expectedDatabase.trim()}".`
        );
      }
    }
    fingerprint = await readDatabaseFingerprint(db);
    existingRows = await db.all<ExistingProductRowSnapshot>(
      'SELECT id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products ORDER BY id ASC'
    );
    const catRows = await db.all<{ id: string }>('SELECT id FROM categories ORDER BY id ASC');
    existingCategoryIds = catRows.map((c) => c.id);
  }

  const allowIdempotencyPass = Boolean(options.testHooks?.allowNonBaselineIdempotencyPass);
  if (!postSyncCheck && !allowIdempotencyPass) {
    assertFingerprintMatches(fingerprint, expectedBaseline);
  }

  const plan = buildAdditiveSyncPlan(
    existingRows.map((row) => ({
      id: row.id,
      sku: row.sku,
      name: row.name
    })),
    existingCategoryIds,
    sourceProducts,
    sourceCategories
  );

  if (
    !postSyncCheck &&
    !allowIdempotencyPass &&
    expectedBaseline.products === EXPECTED_RECOVERY_BASELINE.products &&
    (plan.directInserts.length !== EXPECTED_SYNC_DELTAS.directInserts ||
      plan.collisionRemappedInserts.length !== EXPECTED_SYNC_DELTAS.remappedInserts ||
      plan.totalPlannedProductInserts !== EXPECTED_SYNC_DELTAS.totalInserts)
  ) {
    throw new Error(
      `Unexpected additive sync plan counts on 35-row baseline: direct=${plan.directInserts.length} (expected ${EXPECTED_SYNC_DELTAS.directInserts}), remapped=${plan.collisionRemappedInserts.length} (expected ${EXPECTED_SYNC_DELTAS.remappedInserts}), total=${plan.totalPlannedProductInserts} (expected ${EXPECTED_SYNC_DELTAS.totalInserts}).`
    );
  }

  const preparedRecords = prepareSyncProductRecords(plan, sourceProducts, batchTimestamp);
  verifyIdAndCaseInsensitiveSkuUniqueness(existingRows, preparedRecords);

  const referenceAudit = auditProductReferences(existingRows, plan, preparedRecords);
  const insertedIds = preparedRecords.map((r) => r.sqlRow.id);
  const preservedExistingIds = existingRows.map((r) => r.id);
  const rollbackPlan = buildRollbackPlanReport(insertedIds, preservedExistingIds);

  const postSyncAudit = postSyncCheck
    ? buildPostSyncAuditReport(existingRows, fingerprint, plan, expectedBaseline)
    : null;

  const directInsertedIds = preparedRecords
    .filter((r) => r.planItem.strategy === 'direct')
    .map((r) => r.sqlRow.id);
  const remappedInsertedIds = preparedRecords
    .filter((r) => r.planItem.strategy === 'remapped_collision')
    .map((r) => ({
      originalHistoricalId: r.planItem.originalHistoricalId,
      originalHistoricalSku: r.planItem.originalHistoricalSku,
      targetId: r.sqlRow.id,
      targetSku: r.sqlRow.sku,
      isActive: r.sqlRow.is_active === 1
    }));
  const archivedInsertedIds = preparedRecords
    .filter((r) => r.sqlRow.is_active === 0)
    .map((r) => ({
      targetId: r.sqlRow.id,
      targetSku: r.sqlRow.sku,
      overlapsExistingId:
        APPROVED_ARCHIVED_OVERLAPPING_PRODUCTS[r.sqlRow.id]?.overlapsExistingId || '',
      reason: r.archiveReason || 'Approved archived overlapping product'
    }));

  let appliedCounts: Stage3SyncReport['appliedCounts'] = null;

  if (mode === 'apply') {
    const db = options.db!;
    appliedCounts = await db.transaction(async (tx) => {
      // 1. Re-verify target database fingerprint inside the ACID transaction
      const txFingerprint = await readDatabaseFingerprint(tx);
      if (!allowIdempotencyPass) {
        assertFingerprintMatches(txFingerprint, expectedBaseline);
      }

      // 2. Snapshot pre-insert hashes of all existing rows so we prove 0 modifications
      const preExistingRows = await tx.all<ExistingProductRowSnapshot>(
        'SELECT id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products ORDER BY id ASC'
      );
      const preHashes = new Map<string, string>(
        preExistingRows.map((row) => [row.id, hashProductRow(row)])
      );

      // Re-verify preflight uniqueness against the transactional view
      verifyIdAndCaseInsensitiveSkuUniqueness(preExistingRows, preparedRecords);

      // 3. Insert any missing categories additively
      let categoriesInserted = 0;
      for (const cat of plan.categoryInserts) {
        const res = await tx.run(
          'INSERT INTO categories (id, label, description, image) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO NOTHING',
          cat.id,
          cat.label,
          cat.description,
          cat.image
        );
        categoriesInserted += Number(res.changes ?? 0);
      }

      // 4. Insert all planned historical products additively
      let productsInserted = 0;
      for (let i = 0; i < preparedRecords.length; i += 1) {
        const record = preparedRecords[i];
        if (options.testHooks?.onBeforeProductInsert) {
          await options.testHooks.onBeforeProductInsert(i, record);
        }

        const { sqlRow } = record;
        const res = await tx.run(
          `INSERT INTO products (
            id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT (id) DO NOTHING`,
          sqlRow.id,
          sqlRow.category,
          sqlRow.name,
          sqlRow.price,
          sqlRow.stock,
          sqlRow.sku,
          sqlRow.is_active,
          sqlRow.low_stock_threshold,
          sqlRow.updated_at,
          sqlRow.data_json
        );

        if (Number(res.changes ?? 0) !== 1) {
          throw new Error(
            `Additive insert conflict or failure for product "${sqlRow.id}" (changes=${res.changes}). Rolling back transaction.`
          );
        }
        productsInserted += 1;

        if (options.testHooks?.onAfterProductInsert) {
          await options.testHooks.onAfterProductInsert(i, record);
        }
      }

      // 5. Post-insert verification inside the same transaction prior to COMMIT
      const postRows = await tx.all<ExistingProductRowSnapshot>(
        'SELECT id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products ORDER BY id ASC'
      );
      const postById = new Map(postRows.map((row) => [row.id, row]));

      // Verify all original rows are byte-for-byte unchanged
      let originalRowsPreservedCount = 0;
      for (const [origId, preHash] of preHashes.entries()) {
        const postRow = postById.get(origId);
        if (!postRow) {
          throw new Error(`Preservation check failed: original product "${origId}" is missing.`);
        }
        if (hashProductRow(postRow) !== preHash) {
          throw new Error(`Preservation check failed: original product "${origId}" was modified.`);
        }
        originalRowsPreservedCount += 1;
      }

      // Verify every newly inserted row has matching SQL columns & data_json ID/SKU/active state
      for (const record of preparedRecords) {
        const persisted = postById.get(record.sqlRow.id);
        if (!persisted) {
          throw new Error(`Post-insert verification failed: "${record.sqlRow.id}" not found.`);
        }
        const parsed = JSON.parse(persisted.data_json) as Product;
        if (
          persisted.id !== record.sqlRow.id ||
          parsed.id !== record.sqlRow.id ||
          normalizeUpper(persisted.sku) !== normalizeUpper(record.sqlRow.sku) ||
          normalizeUpper(parsed.sku) !== normalizeUpper(record.sqlRow.sku) ||
          Number(persisted.is_active) !== record.sqlRow.is_active ||
          Boolean(parsed.isActive) !== (record.sqlRow.is_active === 1)
        ) {
          throw new Error(
            `Post-insert SQL/JSON parity check failed for "${record.sqlRow.id}".`
          );
        }
      }

      // Verify case-insensitive SKU uniqueness across the full table
      const allSkusLower = new Set<string>();
      for (const row of postRows) {
        const skuLower = normalizeLower(row.sku);
        if (skuLower) {
          if (allSkusLower.has(skuLower)) {
            throw new Error(`Post-insert duplicate SKU detected: "${row.sku}".`);
          }
          allSkusLower.add(skuLower);
        }
      }

      const expectedFinalCount = preExistingRows.length + productsInserted;
      if (postRows.length !== expectedFinalCount) {
        throw new Error(
          `Post-insert row count mismatch: expected ${expectedFinalCount}, found ${postRows.length}.`
        );
      }

      const finalActiveCount = postRows.filter(
        (r) => r.is_active === null || Number(r.is_active) !== 0
      ).length;
      const finalArchivedCount = postRows.filter(
        (r) => r.is_active !== null && Number(r.is_active) === 0
      ).length;

      return {
        productsInserted,
        categoriesInserted,
        finalProductCount: postRows.length,
        finalActiveCount,
        finalArchivedCount,
        originalRowsPreservedCount
      };
    });
  }

  const activeInsertCount = preparedRecords.filter((r) => r.sqlRow.is_active === 1).length;
  const archivedInsertCount = preparedRecords.filter((r) => r.sqlRow.is_active === 0).length;
  const confirmedBranch = options.confirmedBranch || TARGET_RECOVERY_BRANCH;
  const targetHost = options.expectedEndpoint ? options.expectedEndpoint.trim().toLowerCase() : null;
  const endpointHostMatched = Boolean(targetHost);
  const databaseNameMatched = Boolean(detectedDatabaseName && options.expectedDatabase && detectedDatabaseName === options.expectedDatabase.trim());

  return {
    ok: postSyncAudit ? postSyncAudit.clean : true,
    mode,
    postSyncCheck,
    targetBranch: confirmedBranch,
    targetSource: options.snapshot ? 'offline-snapshot' : 'database',
    targetHost,
    databaseName: detectedDatabaseName,
    targetVerification: {
      operatorConfirmedBranch: confirmedBranch,
      branchIdentityIndependentlyVerified: false,
      endpointHostMatched,
      databaseNameMatched,
      knownProductionHostsChecked: Boolean(options.knownProductionHostsChecked),
      limitationNote:
        'Hostname and database name matching confirm only that the URI matches the operator-supplied --expected-endpoint and --expected-db; SQL/hostname checks alone cannot independently prove Neon branch identity without a Neon control-plane API lookup.'
    },
    fingerprint,
    planSummary: {
      existingProductCount: existingRows.length,
      sourceCatalogCount: sourceProducts.length,
      directInsertCount: plan.directInserts.length,
      remappedInsertCount: plan.collisionRemappedInserts.length,
      totalPlannedInserts: plan.totalPlannedProductInserts,
      skippedAlreadyPresentCount: plan.skippedAlreadyPresent.length,
      activeInsertCount,
      archivedInsertCount,
      categoryInsertCount: plan.categoryInserts.length,
      expectedFinalProductCount: existingRows.length + plan.totalPlannedProductInserts
    },
    appliedCounts,
    postSyncAudit,
    insertedIds,
    directInsertedIds,
    remappedInsertedIds,
    archivedInsertedIds,
    preservedExistingIds,
    referenceAudit,
    rollbackPlan
  };
}

const parseFlagValue = (args: string[], prefix: string): string => {
  const match = args.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : '';
};

const collectForbiddenProductionHosts = (
  readEnv: (name: string) => string,
  cliForbiddenHosts: string
): string[] => {
  const hosts = new Set<string>();
  const addHostList = (raw: string) => {
    for (const part of raw.split(',')) {
      const cleaned = part.trim().toLowerCase();
      if (cleaned) hosts.add(cleaned);
    }
  };
  const addHostFromUrl = (rawUrl: string) => {
    if (!rawUrl) return;
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.hostname) hosts.add(parsed.hostname.trim().toLowerCase());
    } catch {
      // Ignore unparseable env URLs
    }
  };

  addHostList(cliForbiddenHosts);
  addHostList(readEnv('VYORA_FORBIDDEN_PROD_HOSTS'));
  addHostList(readEnv('VYORA_PROD_PG_HOST'));
  addHostFromUrl(readEnv('PROD_DATABASE_URL'));
  addHostFromUrl(readEnv('PRODUCTION_DATABASE_URL'));

  return Array.from(hosts);
};

async function runCli(): Promise<void> {
  const args = process.argv.slice(2);
  const hasDryRun = args.includes('--dry-run');
  const hasApply = args.includes('--apply');
  const hasPostSyncCheck = args.includes('--post-sync-check');

  if (hasDryRun && hasApply) {
    throw new Error('Cannot specify both --dry-run and --apply.');
  }
  if (hasPostSyncCheck && hasApply) {
    throw new Error('--post-sync-check is strictly read-only and cannot be combined with --apply.');
  }

  const apply = hasApply;
  const postSyncCheck = hasPostSyncCheck;
  const snapshotPath = parseFlagValue(args, '--snapshot=');
  const { projectRoot, readEnv } = loadEnvironment();

  const cliConfirmBranch = parseFlagValue(args, '--confirm-branch=');
  const cliExpectedEndpoint = parseFlagValue(args, '--expected-endpoint=');
  const cliExpectedDatabase = parseFlagValue(args, '--expected-db=');
  const cliForbiddenProdHosts = parseFlagValue(args, '--forbidden-prod-hosts=');

  if (apply) {
    if (!cliConfirmBranch) {
      throw new Error(
        `--apply requires explicit CLI flag --confirm-branch=${TARGET_RECOVERY_BRANCH} (environment variables alone are not accepted for writes).`
      );
    }
    if (!cliExpectedEndpoint) {
      throw new Error(
        '--apply requires explicit CLI flag --expected-endpoint=<exact-neon-recovery-host> (environment variables alone are not accepted for writes).'
      );
    }
    if (!cliExpectedDatabase) {
      throw new Error(
        '--apply requires explicit CLI flag --expected-db=<exact-database-name> (environment variables alone are not accepted for writes).'
      );
    }
  }

  const confirmBranch = cliConfirmBranch || readEnv('VYORA_SYNC_TARGET_BRANCH');
  const expectedEndpoint = cliExpectedEndpoint || readEnv('VYORA_EXPECTED_PG_HOST');
  const expectedDatabase = cliExpectedDatabase || readEnv('VYORA_EXPECTED_PG_DB');

  if (snapshotPath) {
    if (apply) {
      throw new Error('--apply cannot be combined with --snapshot. Remove --apply for offline dry-run.');
    }
    const resolvedSnapshot = resolve(projectRoot, snapshotPath);
    if (!existsSync(resolvedSnapshot)) {
      throw new Error(`Snapshot file does not exist: ${resolvedSnapshot}`);
    }
    const raw = JSON.parse(readFileSync(resolvedSnapshot, 'utf8')) as OfflineSnapshotInput;
    const report = await runStage3HistoricalCatalogSync({
      apply: false,
      postSyncCheck,
      snapshot: raw,
      confirmedBranch: confirmBranch || TARGET_RECOVERY_BRANCH
    });
    console.info(JSON.stringify(report, null, 2));
    if (report.postSyncAudit?.unexpectedChangesDetected) {
      process.exitCode = 1;
    }
    return;
  }

  const databaseUrl = readEnv('DATABASE_URL');
  if (!databaseUrl) {
    throw new Error(
      'DATABASE_URL is not set. For offline verification without connecting to a database, pass --snapshot=<path>.'
    );
  }

  const forbiddenProductionHosts = collectForbiddenProductionHosts(readEnv, cliForbiddenProdHosts);

  const validatedTarget = validatePostgresTargetSafety({
    databaseUrl,
    confirmBranch,
    expectedEndpoint,
    expectedDatabase,
    forbiddenProductionHosts
  });

  const rawSslMode = readEnv('DATABASE_SSL_MODE') || readEnv('PGSSLMODE');
  const db = createPostgresAdapter({
    connectionString: databaseUrl,
    sslMode: rawSslMode || undefined,
    poolMax: 2
  });

  try {
    const report = await runStage3HistoricalCatalogSync({
      apply,
      postSyncCheck,
      db,
      expectedEndpoint: validatedTarget.targetHost,
      expectedDatabase: validatedTarget.databaseName,
      confirmedBranch: validatedTarget.operatorConfirmedBranch,
      knownProductionHostsChecked: validatedTarget.productionHostCheckPerformed
    });
    report.targetHost = validatedTarget.targetHost;
    report.databaseName = validatedTarget.databaseName;
    console.info(JSON.stringify(report, null, 2));
    if (report.postSyncAudit?.unexpectedChangesDetected) {
      process.exitCode = 1;
    }
  } finally {
    await db.close();
  }
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  (import.meta.url === `file://${process.argv[1]}` ||
    process.argv[1].endsWith('sync-historical-catalog-stage3.ts'));

if (isDirectExecution) {
  runCli().catch((error) => {
    console.error(`[sync-historical-catalog-stage3] Failed: ${redactSecrets(error)}`);
    process.exit(1);
  });
}
