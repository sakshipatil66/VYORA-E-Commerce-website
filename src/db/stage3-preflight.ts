import { isDeepStrictEqual } from 'node:util';
import type { DbClient } from './types';
import { createReadOnlyDbGuard } from './read-only-guard';
import { VYORA_CORE_TABLES, verifyPostgresSchema } from './schema-postgres';
import { verifySqliteSchema } from './schema-sqlite';
import { seedDemoDatabase } from '../../scripts/seed-demo';
import { INITIAL_PRODUCTS } from '../data/products';
import { ORDERED_CATEGORIES } from '../data/categories';
import {
  EXPECTED_RECOVERY_BASELINE,
  OFFICIAL_NEON_API_BASE_URL,
  TARGET_RECOVERY_BRANCH,
  expandNeonHostVariants,
  normalizeHostname,
  readDatabaseFingerprint,
  redactSecrets,
  runStage3HistoricalCatalogSync,
  validatePostgresTargetSafety,
  verifyNeonBranchIdentityViaApi,
  type DatabaseFingerprint,
  type ExistingProductRowSnapshot,
  type NeonBranchVerificationResult,
  type OfflineSnapshotInput,
  type Stage3SyncReport
} from '../../scripts/sync-historical-catalog-stage3';

export type EnvVarStatus = 'CONFIGURED' | 'MISSING';

export const EXPECTED_RECOVERY_TARGET = {
  projectName: 'vyora-db',
  projectId: 'polished-queen-21260438',
  branchName: TARGET_RECOVERY_BRANCH,
  branchId: 'br-damp-sky-befun63v',
  databaseName: 'neondb',
  databaseRole: 'neondb_owner'
} as const;

export interface Stage3PreflightOptions {
  db: DbClient;
  readEnv: (name: string) => string;
  razorpayMode: 'test' | 'live';
  usesLegacyCmsSettingsSchema?: boolean;
  fetchFn?: typeof fetch;
}

const SENSITIVE_ENV_KEYS = [
  'DATABASE_URL',
  'PROD_DATABASE_URL',
  'PRODUCTION_DATABASE_URL',
  'NEON_API_KEY',
  'RAZORPAY_KEY_SECRET',
  'ADMIN_SETUP_TOKEN',
  'ADMIN_INITIAL_PASSWORD',
  'ADMIN_PASSWORD',
  'VYORA_PROXY_SECRET'
] as const;

const collectSensitiveValues = (readEnv: (name: string) => string): string[] => {
  const secrets = new Set<string>();
  for (const key of SENSITIVE_ENV_KEYS) {
    const val = readEnv(key);
    if (val) secrets.add(val);
  }
  const dbUrl = readEnv('DATABASE_URL');
  if (dbUrl) {
    try {
      const parsed = new URL(dbUrl);
      if (parsed.password) {
        secrets.add(parsed.password);
        try {
          secrets.add(decodeURIComponent(parsed.password));
        } catch {
          // ignore malformed URI sequence
        }
      }
      if (parsed.username && parsed.password) {
        secrets.add(`${parsed.username}:${parsed.password}`);
      }
    } catch {
      // ignore unparseable URI
    }
  }
  return Array.from(secrets)
    .filter((s) => s.length >= 4)
    .sort((a, b) => b.length - a.length);
};

export const scrubDiagnosticText = (
  input: unknown,
  readEnv: (name: string) => string
): string => {
  let text = redactSecrets(input);
  for (const secret of collectSensitiveValues(readEnv)) {
    if (text.includes(secret)) {
      text = text.split(secret).join('[redacted]');
    }
  }
  return text;
};

const deepSanitizeValue = (
  value: unknown,
  readEnv: (name: string) => string
): unknown => {
  if (typeof value === 'string') {
    return scrubDiagnosticText(value, readEnv);
  }
  if (Array.isArray(value)) {
    return value.map((item) => deepSanitizeValue(item, readEnv));
  }
  if (value && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      clean[key] = deepSanitizeValue(val, readEnv);
    }
    return clean;
  }
  return value;
};

const collectForbiddenProductionHosts = (
  readEnv: (name: string) => string
): string[] => {
  const hosts = new Set<string>();
  const addHostList = (raw: string) => {
    for (const part of raw.split(',')) {
      for (const variant of expandNeonHostVariants(part)) {
        hosts.add(variant);
      }
    }
  };
  const addHostFromUrl = (rawUrl: string) => {
    if (!rawUrl) return;
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.hostname) {
        for (const variant of expandNeonHostVariants(parsed.hostname)) {
          hosts.add(variant);
        }
      }
    } catch {
      // ignore invalid URL
    }
  };
  addHostList(readEnv('VYORA_FORBIDDEN_PROD_HOSTS'));
  addHostList(readEnv('VYORA_PROD_PG_HOST'));
  addHostFromUrl(readEnv('PROD_DATABASE_URL'));
  addHostFromUrl(readEnv('PRODUCTION_DATABASE_URL'));
  return Array.from(hosts);
};

async function runReadOnlyRelationalChecks(db: DbClient) {
  const issues: string[] = [];

  if (db.dialect === 'sqlite') {
    const fkRows = await db.all<Record<string, unknown>>('PRAGMA foreign_key_check');
    if (fkRows.length > 0) {
      issues.push(`SQLite foreign_key_check reported ${fkRows.length} violation(s).`);
    }
  }

  const orphanChecks: { label: string; sql: string }[] = [
    {
      label: 'orders.user_id -> users.id',
      sql: 'SELECT COUNT(*) AS count FROM orders o LEFT JOIN users u ON u.id = o.user_id WHERE u.id IS NULL'
    },
    {
      label: 'return_requests.order_id -> orders.id',
      sql: 'SELECT COUNT(*) AS count FROM return_requests r LEFT JOIN orders o ON o.id = r.order_id WHERE o.id IS NULL'
    },
    {
      label: 'return_items.return_id -> return_requests.id',
      sql: 'SELECT COUNT(*) AS count FROM return_items ri LEFT JOIN return_requests r ON r.id = ri.return_id WHERE r.id IS NULL'
    },
    {
      label: 'refund_records.order_id -> orders.id',
      sql: 'SELECT COUNT(*) AS count FROM refund_records rr LEFT JOIN orders o ON o.id = rr.order_id WHERE o.id IS NULL'
    },
    {
      label: 'shipment_history.order_id -> orders.id',
      sql: 'SELECT COUNT(*) AS count FROM shipment_history sh LEFT JOIN orders o ON o.id = sh.order_id WHERE o.id IS NULL'
    },
    {
      label: 'cart_items.product_id -> products.id',
      sql: 'SELECT COUNT(*) AS count FROM cart_items ci LEFT JOIN products p ON p.id = ci.product_id WHERE p.id IS NULL'
    },
    {
      label: 'wishlists.product_id -> products.id',
      sql: 'SELECT COUNT(*) AS count FROM wishlists w LEFT JOIN products p ON p.id = w.product_id WHERE p.id IS NULL'
    }
  ];

  const orphanCounts: Record<string, number> = {};
  for (const check of orphanChecks) {
    const row = await db.get<{ count: number | string }>(check.sql);
    const count = Number(row?.count ?? 0);
    orphanCounts[check.label] = count;
    if (count > 0) {
      issues.push(`Orphan rows detected in ${check.label}: ${count}`);
    }
  }

  const dupEmailRow = await db.get<{ count: number | string }>(
    `SELECT COUNT(*) AS count FROM (
       SELECT LOWER(email) FROM users GROUP BY LOWER(email) HAVING COUNT(*) > 1
     ) dup_emails`
  );
  const dupPhoneRow = await db.get<{ count: number | string }>(
    `SELECT COUNT(*) AS count FROM (
       SELECT phone FROM users WHERE COALESCE(phone, '') <> '' GROUP BY phone HAVING COUNT(*) > 1
     ) dup_phones`
  );
  const dupSkuRow = await db.get<{ count: number | string }>(
    `SELECT COUNT(*) AS count FROM (
       SELECT LOWER(sku) FROM products WHERE COALESCE(sku, '') <> '' GROUP BY LOWER(sku) HAVING COUNT(*) > 1
     ) dup_skus`
  );

  const duplicateCounts = {
    userEmailsCaseInsensitive: Number(dupEmailRow?.count ?? 0),
    userPhonesNonEmpty: Number(dupPhoneRow?.count ?? 0),
    productSkusCaseInsensitive: Number(dupSkuRow?.count ?? 0)
  };
  if (duplicateCounts.userEmailsCaseInsensitive > 0) {
    issues.push(`Duplicate user emails detected: ${duplicateCounts.userEmailsCaseInsensitive}`);
  }
  if (duplicateCounts.userPhonesNonEmpty > 0) {
    issues.push(`Duplicate user phones detected: ${duplicateCounts.userPhonesNonEmpty}`);
  }
  if (duplicateCounts.productSkusCaseInsensitive > 0) {
    issues.push(`Duplicate product SKUs detected: ${duplicateCounts.productSkusCaseInsensitive}`);
  }

  return {
    valid: issues.length === 0,
    orphanCounts,
    duplicateCounts,
    issues
  };
}

async function readSafeTableCounts(db: DbClient): Promise<Record<string, number>> {
  const safeCount = async (sql: string): Promise<number> => {
    try {
      const row = await db.get<{ count: number | string }>(sql);
      return Number(row?.count ?? 0);
    } catch {
      return 0;
    }
  };

  const [
    categories,
    products,
    productsActive,
    productsArchived,
    customers,
    adminsAndStaff,
    orders,
    returnRequests,
    refundRecords,
    inventoryLogs,
    coupons,
    couponUsages,
    reviews,
    inquiries,
    notifications,
    auditLogs,
    banners,
    cmsSettings,
    mediaAssets,
    newsletterSubscribers,
    shipmentHistory,
    paymentIntents
  ] = await Promise.all([
    safeCount('SELECT COUNT(*) AS count FROM categories'),
    safeCount('SELECT COUNT(*) AS count FROM products'),
    safeCount('SELECT COUNT(*) AS count FROM products WHERE COALESCE(is_active, 1) <> 0'),
    safeCount('SELECT COUNT(*) AS count FROM products WHERE COALESCE(is_active, 1) = 0'),
    safeCount("SELECT COUNT(*) AS count FROM users WHERE role = 'customer'"),
    safeCount(
      "SELECT COUNT(*) AS count FROM users WHERE lower(trim(role)) IN ('admin', 'super_admin', 'super-admin', 'superadmin', 'staff')"
    ),
    safeCount('SELECT COUNT(*) AS count FROM orders'),
    safeCount('SELECT COUNT(*) AS count FROM return_requests'),
    safeCount('SELECT COUNT(*) AS count FROM refund_records'),
    safeCount('SELECT COUNT(*) AS count FROM inventory_logs'),
    safeCount('SELECT COUNT(*) AS count FROM coupons'),
    safeCount('SELECT COUNT(*) AS count FROM coupon_usages'),
    safeCount('SELECT COUNT(*) AS count FROM product_reviews'),
    safeCount('SELECT COUNT(*) AS count FROM contact_inquiries'),
    safeCount('SELECT COUNT(*) AS count FROM admin_notifications'),
    safeCount('SELECT COUNT(*) AS count FROM audit_logs'),
    safeCount('SELECT COUNT(*) AS count FROM home_banners'),
    safeCount('SELECT COUNT(*) AS count FROM cms_settings'),
    safeCount('SELECT COUNT(*) AS count FROM media_assets'),
    safeCount('SELECT COUNT(*) AS count FROM newsletter_subscribers'),
    safeCount('SELECT COUNT(*) AS count FROM shipment_history'),
    safeCount('SELECT COUNT(*) AS count FROM payment_intents')
  ]);

  return {
    categories,
    products,
    productsActive,
    productsArchived,
    customers,
    adminsAndStaff,
    orders,
    returnRequests,
    refundRecords,
    inventoryLogs,
    coupons,
    couponUsages,
    reviews,
    inquiries,
    notifications,
    auditLogs,
    banners,
    cmsSettings,
    mediaAssets,
    newsletterSubscribers,
    shipmentHistory,
    paymentIntents
  };
}

interface NeonBranchDetailsSummary {
  projectName: string | null;
  projectNameMatched: boolean | null;
  branchState: string | null;
  branchProtected: boolean | null;
  branchCreatedAt: string | null;
  branchExpiresAt: string | null;
  branchExpirationStatus: 'never_expires' | 'active_until_expiry' | 'expired' | 'unknown';
  parentBranchId: string | null;
  endpointState: string | null;
  endpointDisabled: boolean | null;
  databaseVerifiedOnBranch: boolean | null;
  databaseOwnerOnBranch: string | null;
  databaseRoleMatchedOnBranch: boolean | null;
  restorable: boolean | null;
}

async function fetchReadOnlyNeonBranchDetails(input: {
  projectId: string;
  branchId: string;
  endpointId: string;
  expectedDatabase: string;
  apiKey: string;
  fetchFn: typeof fetch;
}): Promise<NeonBranchDetailsSummary> {
  const getJson = async <T>(path: string): Promise<T | null> => {
    const res = await input.fetchFn(
      `${OFFICIAL_NEON_API_BASE_URL}/projects/${encodeURIComponent(input.projectId)}${path}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${input.apiKey}`,
          Accept: 'application/json'
        },
        signal: AbortSignal.timeout(15_000)
      }
    );
    if (!res.ok) return null;
    return (await res.json()) as T;
  };

  const [projectResp, branchResp, endpointResp, dbsResp] = await Promise.all([
    getJson<{
      project?: {
        id: string;
        name?: string;
      };
    }>(''),
    getJson<{
      branch?: {
        id: string;
        name: string;
        current_state?: string;
        protected?: boolean;
        primary?: boolean;
        default?: boolean;
        parent_id?: string;
        created_at?: string;
        expires_at?: string | null;
      };
    }>(`/branches/${encodeURIComponent(input.branchId)}`),
    getJson<{
      endpoints?: Array<{
        id: string;
        branch_id: string;
        current_state?: string;
        disabled?: boolean;
      }>;
    }>('/endpoints'),
    getJson<{ databases?: Array<{ name: string; owner_name?: string }> }>(
      `/branches/${encodeURIComponent(input.branchId)}/databases`
    )
  ]);

  const projectName = projectResp?.project?.name ?? null;
  const branch = branchResp?.branch;
  const endpoint = endpointResp?.endpoints?.find(
    (ep) => ep.id === input.endpointId && ep.branch_id === input.branchId
  );
  const databases = Array.isArray(dbsResp?.databases) ? dbsResp.databases : null;
  const matchedDb = databases?.find((dbItem) => dbItem.name === input.expectedDatabase) ?? null;
  const branchState = branch?.current_state ?? null;
  const endpointDisabled = endpoint?.disabled ?? null;
  const branchExpiresAt = branch?.expires_at ?? null;
  let branchExpirationStatus: NeonBranchDetailsSummary['branchExpirationStatus'] = 'unknown';
  if (branch) {
    if (!branchExpiresAt) {
      branchExpirationStatus = 'never_expires';
    } else {
      const expiresMs = Date.parse(branchExpiresAt);
      if (Number.isFinite(expiresMs)) {
        branchExpirationStatus = expiresMs > Date.now() ? 'active_until_expiry' : 'expired';
      }
    }
  }

  return {
    projectName,
    projectNameMatched:
      projectName != null ? projectName === EXPECTED_RECOVERY_TARGET.projectName : null,
    branchState,
    branchProtected: typeof branch?.protected === 'boolean' ? branch.protected : null,
    branchCreatedAt: branch?.created_at ?? null,
    branchExpiresAt,
    branchExpirationStatus,
    parentBranchId: branch?.parent_id ?? null,
    endpointState: endpoint?.current_state ?? null,
    endpointDisabled,
    databaseVerifiedOnBranch: databases ? Boolean(matchedDb) : null,
    databaseOwnerOnBranch: matchedDb?.owner_name ?? null,
    databaseRoleMatchedOnBranch:
      matchedDb?.owner_name != null
        ? matchedDb.owner_name === EXPECTED_RECOVERY_TARGET.databaseRole
        : null,
    restorable:
      branch != null
        ? branch.primary !== true &&
          branch.default !== true &&
          branchState !== 'deleting' &&
          branchState !== 'deleted' &&
          branchExpirationStatus !== 'expired' &&
          endpointDisabled !== true
        : null
  };
}

function inspectHistoricalCatalogEligibility() {
  const categorySet = new Set(ORDERED_CATEGORIES.map((c) => c.id));
  const invalidRecords: { id: string; sku: string; reasons: string[] }[] = [];
  let missingImageCount = 0;
  let missingCategoryCount = 0;
  let nonPositivePriceOrNegativeStockCount = 0;
  let derivedSkuCount = 0;

  for (const product of INITIAL_PRODUCTS) {
    const reasons: string[] = [];
    if (!product.id?.trim()) reasons.push('missing_id');
    if (!product.name?.trim()) reasons.push('missing_name');
    if (!product.sku?.trim()) derivedSkuCount += 1;
    if (!categorySet.has(product.category)) {
      missingCategoryCount += 1;
      reasons.push(`unknown_category:${product.category}`);
    }
    if (!product.primaryImage || !Array.isArray(product.images) || product.images.length === 0) {
      missingImageCount += 1;
      reasons.push('missing_images');
    }
    if (!(Number(product.discountPrice) > 0) || Number(product.stockQuantity) < 0) {
      nonPositivePriceOrNegativeStockCount += 1;
      reasons.push('invalid_price_or_stock');
    }
    if (reasons.length > 0) {
      invalidRecords.push({ id: product.id, sku: product.sku ?? '', reasons });
    }
  }

  return {
    totalCatalogRecords: INITIAL_PRODUCTS.length,
    invalidCount: invalidRecords.length,
    derivedSkuCount,
    missingImageCount,
    missingCategoryCount,
    nonPositivePriceOrNegativeStockCount,
    invalidRecords
  };
}

export async function runStage3PreflightDiagnostics(
  options: Stage3PreflightOptions
) {
  const { readEnv, razorpayMode } = options;
  const fetchFn = options.fetchFn ?? fetch;
  const { db: readOnlyDb, getStats } = createReadOnlyDbGuard(options.db);

  const envStatus: Record<
    | 'DATABASE_URL'
    | 'NEON_PROJECT_ID'
    | 'NEON_API_KEY'
    | 'VYORA_EXPECTED_PG_HOST'
    | 'VYORA_EXPECTED_PG_DB'
    | 'VYORA_FORBIDDEN_PROD_HOSTS',
    EnvVarStatus
  > = {
    DATABASE_URL: readEnv('DATABASE_URL') ? 'CONFIGURED' : 'MISSING',
    NEON_PROJECT_ID: readEnv('NEON_PROJECT_ID') ? 'CONFIGURED' : 'MISSING',
    NEON_API_KEY: readEnv('NEON_API_KEY') ? 'CONFIGURED' : 'MISSING',
    VYORA_EXPECTED_PG_HOST: readEnv('VYORA_EXPECTED_PG_HOST') ? 'CONFIGURED' : 'MISSING',
    VYORA_EXPECTED_PG_DB: readEnv('VYORA_EXPECTED_PG_DB') ? 'CONFIGURED' : 'MISSING',
    VYORA_FORBIDDEN_PROD_HOSTS: readEnv('VYORA_FORBIDDEN_PROD_HOSTS') ? 'CONFIGURED' : 'MISSING'
  };

  const databaseUrl = readEnv('DATABASE_URL');
  const neonProjectId = readEnv('NEON_PROJECT_ID');
  const neonApiKey = readEnv('NEON_API_KEY');
  const expectedPgHost = readEnv('VYORA_EXPECTED_PG_HOST');
  const expectedPgDb = readEnv('VYORA_EXPECTED_PG_DB');

  let parsedHost: string | null = null;
  let parsedDatabaseName: string | null = null;
  if (databaseUrl) {
    try {
      const parsed = new URL(databaseUrl);
      parsedHost = normalizeHostname(parsed.hostname) || null;
      parsedDatabaseName = parsed.pathname.replace(/^\/+/, '').trim() || null;
    } catch {
      parsedHost = null;
      parsedDatabaseName = null;
    }
  }

  const health = await readOnlyDb.healthCheck();
  const schemaResult =
    readOnlyDb.dialect === 'postgres'
      ? await verifyPostgresSchema(readOnlyDb)
      : await verifySqliteSchema(readOnlyDb);

  const relationalIntegrity = schemaResult.valid
    ? await runReadOnlyRelationalChecks(readOnlyDb)
    : {
        valid: false,
        orphanCounts: {},
        duplicateCounts: {},
        issues: ['Skipped FK checks because schema is incomplete.']
      };

  const tableRowCounts = schemaResult.valid
    ? await readSafeTableCounts(readOnlyDb)
    : null;

  let currentDatabaseName: string | null = parsedDatabaseName;
  let currentDatabaseRole: string | null = null;
  if (readOnlyDb.dialect === 'postgres') {
    const dbRow = await readOnlyDb.get<{ db_name: string; db_role?: string }>(
      'SELECT current_database() AS db_name, current_user AS db_role'
    );
    currentDatabaseName = (dbRow?.db_name || '').trim() || currentDatabaseName;
    currentDatabaseRole = (dbRow?.db_role || '').trim() || null;
  }

  // Target & Neon control-plane verification (strictly read-only GETs)
  let branchIdentityVerification: NeonBranchVerificationResult | null = null;
  let neonDetails: NeonBranchDetailsSummary | null = null;
  let targetVerificationError: string | null = null;
  let productionHostCheckPerformed = false;

  if (readOnlyDb.dialect === 'postgres') {
    try {
      const forbiddenProductionHosts = collectForbiddenProductionHosts(readEnv);
      const validatedTarget = validatePostgresTargetSafety({
        databaseUrl,
        confirmBranch: TARGET_RECOVERY_BRANCH,
        expectedEndpoint: expectedPgHost,
        expectedDatabase: expectedPgDb,
        forbiddenProductionHosts
      });
      productionHostCheckPerformed = validatedTarget.productionHostCheckPerformed;

      const forbiddenApiBaseOverride = readEnv('NEON_API_BASE_URL');
      if (forbiddenApiBaseOverride && forbiddenApiBaseOverride !== OFFICIAL_NEON_API_BASE_URL) {
        throw new Error(
          `Refusing NEON_API_BASE_URL override: real runs must use "${OFFICIAL_NEON_API_BASE_URL}".`
        );
      }

      branchIdentityVerification = await verifyNeonBranchIdentityViaApi({
        projectId: neonProjectId,
        apiKey: neonApiKey,
        expectedBranch: TARGET_RECOVERY_BRANCH,
        targetHost: validatedTarget.targetHost,
        apiBaseUrl: OFFICIAL_NEON_API_BASE_URL,
        fetchFn
      });
      productionHostCheckPerformed =
        productionHostCheckPerformed ||
        branchIdentityVerification.blockedProductionBranchHosts.length > 0;

      neonDetails = await fetchReadOnlyNeonBranchDetails({
        projectId: neonProjectId,
        branchId: branchIdentityVerification.branchId,
        endpointId: branchIdentityVerification.endpointId,
        expectedDatabase: expectedPgDb,
        apiKey: neonApiKey,
        fetchFn
      });
    } catch (error) {
      targetVerificationError = scrubDiagnosticText(error, readEnv);
    }
  } else {
    targetVerificationError =
      'Running against isolated SQLite test database; remote Neon control-plane verification applies only to PostgreSQL.';
  }

  const actualFingerprint: DatabaseFingerprint = await readDatabaseFingerprint(readOnlyDb);
  const baselineMatchesExpected =
    actualFingerprint.products === EXPECTED_RECOVERY_BASELINE.products &&
    actualFingerprint.users === EXPECTED_RECOVERY_BASELINE.users &&
    actualFingerprint.orders === EXPECTED_RECOVERY_BASELINE.orders &&
    actualFingerprint.existingHistProducts === EXPECTED_RECOVERY_BASELINE.existingHistProducts;

  // Stage 3 dry-run (apply = false strictly enforced; uses readOnlyDb or read-only snapshot)
  let stage3Report: Stage3SyncReport;
  const canPassLivePostgresDb =
    readOnlyDb.dialect !== 'postgres' ||
    Boolean(branchIdentityVerification?.branchIdentityIndependentlyVerified);

  if (canPassLivePostgresDb) {
    stage3Report = await runStage3HistoricalCatalogSync({
      apply: false,
      postSyncCheck: false,
      db: readOnlyDb,
      expectedBaseline: actualFingerprint,
      expectedEndpoint: branchIdentityVerification?.matchedEndpointHost ?? parsedHost ?? undefined,
      expectedDatabase: currentDatabaseName ?? expectedPgDb ?? undefined,
      confirmedBranch: TARGET_RECOVERY_BRANCH,
      knownProductionHostsChecked: productionHostCheckPerformed,
      branchIdentityVerification
    });
  } else {
    const productRows = await readOnlyDb.all<ExistingProductRowSnapshot>(
      'SELECT id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products ORDER BY id ASC'
    );
    const catRows = await readOnlyDb.all<{ id: string }>(
      'SELECT id FROM categories ORDER BY id ASC'
    );
    const snapshot: OfflineSnapshotInput = {
      products: productRows,
      categories: catRows.map((c) => c.id),
      usersCount: actualFingerprint.users,
      ordersCount: actualFingerprint.orders
    };
    stage3Report = await runStage3HistoricalCatalogSync({
      apply: false,
      postSyncCheck: false,
      snapshot,
      expectedBaseline: actualFingerprint,
      confirmedBranch: TARGET_RECOVERY_BRANCH
    });
  }

  const catalogEligibility = inspectHistoricalCatalogEligibility();

  // Seeder dry-run executed TWICE through readOnlyDb (dryRun = true, mergeMissing = true, withStaffRequested = false)
  const targetDescription =
    readOnlyDb.dialect === 'postgres'
      ? 'postgresql (DATABASE_URL - read-only guard)'
      : 'sqlite (isolated - read-only guard)';

  const seedRun1 = await seedDemoDatabase({
    db: readOnlyDb,
    dialect: readOnlyDb.dialect,
    targetDescription,
    readEnv,
    singleAdminMode: true,
    withStaffRequested: false,
    forceMerge: false,
    mergeMissing: true,
    dryRun: true,
    usesLegacyCms: options.usesLegacyCmsSettingsSchema
  });

  const seedRun2 = await seedDemoDatabase({
    db: readOnlyDb,
    dialect: readOnlyDb.dialect,
    targetDescription,
    readEnv,
    singleAdminMode: true,
    withStaffRequested: false,
    forceMerge: false,
    mergeMissing: true,
    dryRun: true,
    usesLegacyCms: options.usesLegacyCmsSettingsSchema
  });

  const isSeedDryRunManifest = (
    res: Awaited<ReturnType<typeof seedDemoDatabase>>
  ): res is Extract<Awaited<ReturnType<typeof seedDemoDatabase>>, { plannedInsertsByTable: unknown }> =>
    'plannedInsertsByTable' in res;

  const seederIdempotent =
    isSeedDryRunManifest(seedRun1) &&
    isSeedDryRunManifest(seedRun2) &&
    isDeepStrictEqual(seedRun1.plannedInsertsByTable, seedRun2.plannedInsertsByTable) &&
    isDeepStrictEqual(seedRun1.existingBaseline, seedRun2.existingBaseline) &&
    isDeepStrictEqual(seedRun1.preservedRecords, seedRun2.preservedRecords);

  const guardStats = getStats();
  const actualProjectId = branchIdentityVerification?.projectId ?? (neonProjectId || null);
  const actualBranchId = branchIdentityVerification?.branchId ?? null;
  const actualBranchName = branchIdentityVerification?.branchName ?? null;
  const effectiveDbRole = currentDatabaseRole ?? neonDetails?.databaseOwnerOnBranch ?? null;

  const rawReport = {
    ok:
      health.status === 'connected' &&
      schemaResult.valid &&
      relationalIntegrity.valid &&
      stage3Report.ok &&
      catalogEligibility.invalidCount === 0 &&
      Boolean(seedRun1.ok && seedRun2.ok) &&
      seederIdempotent &&
      guardStats.blockedWriteAttempts === 0,
    checkedAt: new Date().toISOString(),
    readOnly: true,
    writesExecuted: 0,
    razorpayMode,
    envStatus,
    targetVerification: {
      verified: Boolean(
        readOnlyDb.dialect === 'postgres' &&
          branchIdentityVerification?.branchIdentityIndependentlyVerified &&
          !targetVerificationError
      ),
      dialect: readOnlyDb.dialect,
      expectedTarget: EXPECTED_RECOVERY_TARGET,
      projectIdMatched: actualProjectId === EXPECTED_RECOVERY_TARGET.projectId,
      projectNameMatched: neonDetails?.projectNameMatched ?? null,
      branchIdMatched: actualBranchId === EXPECTED_RECOVERY_TARGET.branchId,
      branchNameMatched: actualBranchName === EXPECTED_RECOVERY_TARGET.branchName,
      expectedBranchName: TARGET_RECOVERY_BRANCH,
      neonProjectId: actualProjectId,
      recoveryBranchId: actualBranchId,
      recoveryBranchName: actualBranchName,
      endpointId: branchIdentityVerification?.endpointId ?? null,
      endpointHost:
        branchIdentityVerification?.matchedEndpointHost ?? parsedHost ?? (expectedPgHost || null),
      expectedEndpointHost: expectedPgHost || null,
      endpointHostMatched: Boolean(
        branchIdentityVerification?.matchedEndpointHost &&
          parsedHost &&
          expandNeonHostVariants(branchIdentityVerification.matchedEndpointHost).includes(
            parsedHost
          )
      ),
      databaseName: currentDatabaseName,
      expectedDatabaseName: expectedPgDb || null,
      databaseNameMatched: Boolean(
        currentDatabaseName &&
          expectedPgDb &&
          currentDatabaseName === expectedPgDb &&
          currentDatabaseName === EXPECTED_RECOVERY_TARGET.databaseName
      ),
      databaseRole: effectiveDbRole,
      databaseRoleMatched:
        effectiveDbRole != null ? effectiveDbRole === EXPECTED_RECOVERY_TARGET.databaseRole : null,
      productionHostCheckPerformed,
      blockedProductionBranchHostCount:
        branchIdentityVerification?.blockedProductionBranchHosts.length ?? 0,
      neonDetails,
      error: targetVerificationError
    },
    databaseHealth: {
      status: health.status,
      dialect: readOnlyDb.dialect,
      tableCount: health.tableCount ?? null,
      expectedCoreTables: VYORA_CORE_TABLES.length,
      schemaValid: schemaResult.valid,
      missingTables: schemaResult.missingTables,
      missingIndexes: 'missingIndexes' in schemaResult ? schemaResult.missingIndexes : [],
      relationalIntegrity,
      tableRowCounts
    },
    baseline: {
      actual: actualFingerprint,
      expectedRecoveryBaseline: EXPECTED_RECOVERY_BASELINE,
      matchesExpectedRecoveryBaseline: baselineMatchesExpected
    },
    stage3CatalogDryRun: {
      ok: stage3Report.ok,
      mode: stage3Report.mode,
      targetSource: stage3Report.targetSource,
      planSummary: stage3Report.planSummary,
      appliedCounts: stage3Report.appliedCounts,
      catalogEligibility,
      remappedCollisionCount: stage3Report.remappedInsertedIds.length,
      archivedOverlaps: stage3Report.archivedInsertedIds,
      referenceAuditSummary: {
        totalReferencesChecked: stage3Report.referenceAudit.totalReferencesChecked,
        resolvesToDifferentProductCount:
          stage3Report.referenceAudit.resolvesToDifferentProductCount,
        danglingMissingTargetCount:
          stage3Report.referenceAudit.danglingMissingTargetCount,
        rewrittenCount: stage3Report.referenceAudit.rewrittenCount
      },
      preservedExistingProductCount: stage3Report.preservedExistingIds.length,
      plannedInsertCount: stage3Report.insertedIds.length,
      expectedPostRollbackProductCount:
        stage3Report.rollbackPlan.expectedPostRollbackProductCount
    },
    seederDryRun: {
      mode: 'merge_missing',
      withStaffRequested: false,
      idempotent: seederIdempotent,
      run1: seedRun1,
      run2: seedRun2
    },
    writeGuard: guardStats
  };

  return deepSanitizeValue(rawReport, readEnv) as typeof rawReport;
}
