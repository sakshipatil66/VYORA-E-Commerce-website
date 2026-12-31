import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import { randomBytes, randomInt, scrypt as scryptCallback, timingSafeEqual, createHash, createHmac, randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import tls from 'node:tls';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { connect as netConnect, isIP, Socket } from 'node:net';
import { fileURLToPath } from 'node:url';
import { AsyncResource } from 'node:async_hooks';
import type { DbClient, DbExecutor } from './src/db/types';
import { createPostgresAdapter } from './src/db/postgres-adapter';
import { createSqliteAdapter } from './src/db/sqlite-adapter';
import {
  ensurePostgresSchema,
  verifyPostgresMigrationsAndSchema
} from './src/db/schema-postgres';
import { ensureSqliteSchema } from './src/db/schema-sqlite';
import { seedCatalogDefaults } from './src/db/seed-catalog';
import { seedDemoDatabase } from './scripts/seed-demo';
import { runStage3PreflightDiagnostics, scrubDiagnosticText } from './src/db/stage3-preflight';
import {
  isBrevoConfigValid,
  isResendConfigValid,
  isResendTestingSender,
  resolveActiveEmailProvider,
  scrubBrevoSecret,
  scrubResendSecret,
  sendViaBrevoApi,
  sendViaResendApi,
  verifyBrevoApiKey,
  verifyResendApiKey,
  type ActiveEmailProvider
} from './src/lib/email-provider';
import {
  WHATSAPP_TEMPLATE_CONTRACTS,
  WHATSAPP_TEMPLATE_ENV_MAP,
  buildPhoneLookupCandidates,
  buildWhatsAppTemplateParameters,
  extractInboundWhatsAppOptOuts,
  isValidWhatsAppApiVersion,
  isValidWhatsAppPhoneNumberId,
  normalizeDefaultCountryCode,
  normalizeWhatsAppRecipientPhone,
  verifyWebhookSignature,
  verifyWebhookVerifyToken,
  type WhatsAppTemplateContext,
  type WhatsAppTemplateEvent
} from './src/lib/whatsapp-cloud';
import {
  isDemoCouponUsageRecord,
  isDemoInsightSnapshotRecord,
  isDemoOrderMetadata,
  isDemoOrderRecord,
  isDemoPaymentReference,
  isDemoRefundRecord,
  isDemoUserRecord,
  roundCurrency
} from './src/lib/financial-classification';
import {
  enrichOrderItemImages,
  enrichProductImages,
  resolveCanonicalCategoryLabel,
  resolveCategoryBannerFallback,
  resolveOrderItemImage
} from './src/lib/product-hydration';
import { INITIAL_PRODUCTS } from './src/data/products';
import { findLocationByCityOrState } from './src/data/locations';
import {
  Address,
  AdminAnalyticsData,
  AdminCouponSummary,
  AdminCustomer,
  AdminCustomerDetail,
  AnalyticsGranularity,
  AnalyticsRange,
  CartItem,
  Coupon,
  CouponUsageRecord,
  InventoryAdjustmentReason,
  InventoryLog,
  Order,
  OrderShipmentInfo,
  OrderStatus,
  Product,
  RefundMethod,
  RefundRecord,
  RefundStatus,
  RefundableOrderSummary,
  ReturnItem,
  ReturnItemInspectionStatus,
  ReturnReason,
  ReturnRequest,
  ReturnStatus,
  ReturnStatusEvent,
  RollbackRefundRecord,
  ShipmentHistoryEvent,
  ShipmentStatus,
  UnmatchedGatewayRefundRecord,
  CmsPermission,
  StaffRole,
  User
} from './src/types';

const scrypt = promisify(scryptCallback);
const app = express();
const serverDirectory = dirname(fileURLToPath(import.meta.url));
const envPath = join(serverDirectory, '.env');
const envFilePresent = existsSync(envPath);
const envResult = envFilePresent ? dotenv.config({ path: envPath }) : null;
if (envResult?.error && (envResult.error as NodeJS.ErrnoException).code !== 'ENOENT') {
  throw envResult.error;
}
const envFileValues = envResult?.parsed || {};
const environmentValue = (name: string) =>
  Object.prototype.hasOwnProperty.call(process.env, name)
    ? (process.env[name] ?? '').trim()
    : (envFileValues[name] ?? '').trim();
type RazorpayMode = 'test' | 'live';
const isProductionEnv = process.env.NODE_ENV === 'production';
const rawRazorpayMode = environmentValue('RAZORPAY_MODE').toLowerCase();
if (rawRazorpayMode && rawRazorpayMode !== 'test' && rawRazorpayMode !== 'live') {
  throw new Error('RAZORPAY_MODE must be either "test" or "live" (default: "test").');
}
const razorpayMode: RazorpayMode = rawRazorpayMode === 'live' ? 'live' : 'test';
const configuredKeyId = environmentValue('RAZORPAY_KEY_ID');
const configuredKeySecret = environmentValue('RAZORPAY_KEY_SECRET');
const razorpayCredentialDiagnostics = {
  mode: razorpayMode,
  envFileLoaded: Boolean(envFilePresent && !envResult?.error),
  keyIdPresent: Boolean(configuredKeyId),
  keySecretPresent: Boolean(configuredKeySecret),
  keyIdSource: process.env.RAZORPAY_KEY_ID?.trim()
    ? 'process'
    : envFileValues.RAZORPAY_KEY_ID?.trim() ? 'project .env' : 'missing',
  keySecretSource: process.env.RAZORPAY_KEY_SECRET?.trim()
    ? 'process'
    : envFileValues.RAZORPAY_KEY_SECRET?.trim() ? 'project .env' : 'missing'
};
console.info('[startup] API environment diagnostics', {
  serverDirectory,
  workingDirectory: process.cwd(),
  envPath,
  envFilePresent,
  envFileLoaded: razorpayCredentialDiagnostics.envFileLoaded,
  razorpayMode,
  keyIdInEnvFile: Boolean(envFileValues.RAZORPAY_KEY_ID?.trim()),
  keySecretInEnvFile: Boolean(envFileValues.RAZORPAY_KEY_SECRET?.trim()),
  keyIdPresent: razorpayCredentialDiagnostics.keyIdPresent,
  keySecretPresent: razorpayCredentialDiagnostics.keySecretPresent,
  keyIdOverriddenByProcess: Boolean(
    envFileValues.RAZORPAY_KEY_ID?.trim() &&
    process.env.RAZORPAY_KEY_ID?.trim() &&
    envFileValues.RAZORPAY_KEY_ID.trim() !== process.env.RAZORPAY_KEY_ID.trim()
  ),
  keySecretOverriddenByProcess: Boolean(
    envFileValues.RAZORPAY_KEY_SECRET?.trim() &&
    process.env.RAZORPAY_KEY_SECRET?.trim() &&
    envFileValues.RAZORPAY_KEY_SECRET.trim() !== process.env.RAZORPAY_KEY_SECRET.trim()
  )
});
const cliPortArg = (() => {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg.startsWith('--port=')) return Number(arg.slice(7));
    if (arg === '--port' && args[i + 1]) return Number(args[i + 1]);
  }
  return 0;
})();
const port = (Number.isFinite(cliPortArg) && cliPortArg > 0 ? cliPortArg : Number(process.env.PORT || process.env.API_PORT)) || 3000;
app.set('trust proxy', 1);
const configuredProxySecret = environmentValue('VYORA_PROXY_SECRET');
const configuredAppOrigin = (() => {
  const rawAppUrl = environmentValue('APP_URL');
  if (!rawAppUrl) return '';
  try {
    const parsed = new URL(rawAppUrl);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.origin.toLowerCase() : '';
  } catch {
    return '';
  }
})();
const configuredAppHost = (() => {
  if (!configuredAppOrigin) return '';
  try {
    return new URL(configuredAppOrigin).host.toLowerCase();
  } catch {
    return '';
  }
})();
const rawAllowedOrigins = environmentValue('ALLOWED_ORIGINS');
const allowedOrigins = new Set<string>();
const allowedOriginHosts = new Set<string>();
if (rawAllowedOrigins) {
  for (const entry of rawAllowedOrigins.split(',').map((item) => item.trim()).filter(Boolean)) {
    if (entry === '*') {
      throw new Error('ALLOWED_ORIGINS cannot contain wildcard "*". Specify explicit http(s) origins.');
    }
    let parsedOrigin: URL;
    try {
      parsedOrigin = new URL(entry);
    } catch {
      throw new Error(`ALLOWED_ORIGINS contains an invalid origin: ${entry}`);
    }
    if (!['http:', 'https:'].includes(parsedOrigin.protocol) || parsedOrigin.pathname !== '/' || parsedOrigin.search || parsedOrigin.hash) {
      throw new Error(`ALLOWED_ORIGINS entries must be bare http(s) origins without paths or queries: ${entry}`);
    }
    allowedOrigins.add(parsedOrigin.origin.toLowerCase());
    allowedOriginHosts.add(parsedOrigin.host.toLowerCase());
  }
}
const rawExtraFrameAncestors = environmentValue('FRAME_ANCESTORS');
const frameAncestorOrigins = new Set<string>(["'self'"]);
for (const origin of allowedOrigins) {
  frameAncestorOrigins.add(origin);
}
if (configuredAppOrigin) {
  frameAncestorOrigins.add(configuredAppOrigin);
}
if (rawExtraFrameAncestors) {
  for (const entry of rawExtraFrameAncestors.split(/[\s,]+/).map((item) => item.trim()).filter(Boolean)) {
    if (entry === '*') {
      throw new Error('FRAME_ANCESTORS cannot contain wildcard "*".');
    }
    frameAncestorOrigins.add(entry);
  }
}
if (!isProductionEnv || environmentValue('VYORA_TEST_MODE') === '1') {
  frameAncestorOrigins.add('http://localhost:*');
  frameAncestorOrigins.add('http://127.0.0.1:*');
  frameAncestorOrigins.add('https://localhost:*');
}
if (
  !isProductionEnv ||
  environmentValue('VYORA_TEST_MODE') === '1' ||
  environmentValue('VYORA_DEMO_MODE') === '1' ||
  Boolean(configuredAppOrigin) ||
  Boolean(process.env.K_SERVICE)
) {
  frameAncestorOrigins.add('https://aistudio.google.com');
  frameAncestorOrigins.add('https://*.aistudio.google.com');
  frameAncestorOrigins.add('https://*.usercontent.goog');
}
const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  `frame-ancestors ${Array.from(frameAncestorOrigins).join(' ')}`,
  "img-src 'self' data: blob: https: http:",
  "font-src 'self' data: https://fonts.gstatic.com https://fonts.googleapis.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  `script-src 'self' 'unsafe-inline'${!isProductionEnv ? " 'unsafe-eval'" : ''} https://checkout.razorpay.com`,
  `connect-src 'self' blob: https://*.razorpay.com https://api.razorpay.com https:${!isProductionEnv ? ' http: ws: wss:' : ''}`,
  "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com"
].join('; ');
const sessionLifetimeMs = 30 * 24 * 60 * 60 * 1000;
const sessionCookie = 'vyora_session';
const testDatabaseMode = environmentValue('VYORA_TEST_MODE') === '1';
const demoModeEnabled = environmentValue('VYORA_DEMO_MODE') === '1';
const testRazorpayMockUrl = environmentValue('VYORA_TEST_RAZORPAY_MOCK_URL');
const requestedDatabaseUrl = environmentValue('DATABASE_URL');
const requestedSslMode = environmentValue('DATABASE_SSL_MODE') || environmentValue('PGSSLMODE');
const usePostgres = Boolean(requestedDatabaseUrl);
const rawPoolMax = Number(environmentValue('DATABASE_POOL_MAX'));
const requestedDatabasePath = environmentValue('DATABASE_PATH');
const databasePath = requestedDatabasePath ? resolve(requestedDatabasePath) : join(serverDirectory, 'data', 'vyora.sqlite');
const resolvedDatabasePath = resolve(databasePath);
const productionDatabasePath = resolve(serverDirectory, 'data', 'vyora.sqlite');
const isolatedTestDatabaseDirectory = resolve(serverDirectory, 'data', 'isolated-test');
const isolatedTestPath = relative(isolatedTestDatabaseDirectory, resolvedDatabasePath);
const databasePathIsInsideTestDirectory = isolatedTestPath === '' ||
  (!isolatedTestPath.startsWith(`..${sep}`) && isolatedTestPath !== '..' && !isAbsolute(isolatedTestPath));
if (process.env.NODE_ENV === 'test' && !testDatabaseMode) {
  throw new Error('Refusing to start tests without VYORA_TEST_MODE=1 and an isolated DATABASE_PATH.');
}
if (testDatabaseMode && usePostgres) {
  throw new Error('VYORA_TEST_MODE=1 requires an isolated SQLite DATABASE_PATH and cannot be used with DATABASE_URL.');
}
if (!usePostgres && testDatabaseMode && (
  process.env.NODE_ENV === 'production' ||
  !requestedDatabasePath ||
  resolvedDatabasePath === productionDatabasePath ||
  !databasePathIsInsideTestDirectory ||
  !resolvedDatabasePath.endsWith('.sqlite')
)) {
  throw new Error(`VYORA_TEST_MODE requires DATABASE_PATH to be a .sqlite file inside ${isolatedTestDatabaseDirectory}.`);
}
if (!usePostgres && testDatabaseMode) {
  mkdirSync(isolatedTestDatabaseDirectory, { recursive: true });
  const actualTestDirectory = realpathSync(isolatedTestDatabaseDirectory);
  const expectedTestDirectory = resolve(serverDirectory, 'data', 'isolated-test');
  if (actualTestDirectory.toLowerCase() !== expectedTestDirectory.toLowerCase()) throw new Error('VYORA_TEST_MODE refuses an isolated-test directory that resolves outside the project QA data folder.');
  mkdirSync(dirname(resolvedDatabasePath), { recursive: true });
  const actualDatabaseDirectory = realpathSync(dirname(resolvedDatabasePath));
  const actualDirectoryRelative = relative(actualTestDirectory, actualDatabaseDirectory);
  if (actualDirectoryRelative === '..' || actualDirectoryRelative.startsWith(`..${sep}`) || isAbsolute(actualDirectoryRelative)) throw new Error('VYORA_TEST_MODE refuses a database directory that resolves outside data/isolated-test.');
  if (existsSync(resolvedDatabasePath)) {
    const actualDatabasePath = realpathSync(resolvedDatabasePath);
    const actualRelative = relative(actualTestDirectory, actualDatabasePath);
    if (actualRelative === '..' || actualRelative.startsWith(`..${sep}`) || isAbsolute(actualRelative)) {
      throw new Error('VYORA_TEST_MODE refuses a QA database path that resolves outside data/isolated-test.');
    }
  }
}
if (testRazorpayMockUrl) {
  let mockUrl: URL;
  try { mockUrl = new URL(testRazorpayMockUrl); } catch { throw new Error('VYORA_TEST_RAZORPAY_MOCK_URL must be a loopback HTTP URL.'); }
  if (!testDatabaseMode || mockUrl.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(mockUrl.hostname)) {
    throw new Error('VYORA_TEST_RAZORPAY_MOCK_URL is allowed only in isolated test mode and must target loopback HTTP.');
  }
}
if (testDatabaseMode && razorpayMode === 'live') {
  throw new Error('RAZORPAY_MODE=live cannot be used when VYORA_TEST_MODE=1 is enabled.');
}
if (demoModeEnabled && razorpayMode === 'live') {
  throw new Error('VYORA_DEMO_MODE=1 cannot be enabled when RAZORPAY_MODE=live. Simulated demo mode must never run alongside live payments.');
}
if (!usePostgres) {
  if (process.env.NODE_ENV === 'production' && databasePathIsInsideTestDirectory) {
    throw new Error('Production mode cannot open an isolated test database.');
  }
  if (process.env.NODE_ENV === 'production' && !requestedDatabasePath) {
    console.warn(
      '[startup] Neither DATABASE_URL nor DATABASE_PATH is set in production; using local SQLite at data/vyora.sqlite.'
    );
  }
  const ephemeralVyoraTmpDir = `${resolve('/tmp', 'vyora')}${sep}`;
  if (
    process.env.NODE_ENV === 'production' &&
    (resolvedDatabasePath === resolve('/tmp', 'vyora', 'vyora.sqlite') ||
      resolvedDatabasePath.startsWith(ephemeralVyoraTmpDir))
  ) {
    throw new Error(
      'Refusing to start in production with ephemeral /tmp/vyora SQLite storage. Configure DATABASE_URL for persistent PostgreSQL or a mounted persistent disk.'
    );
  }
  if (existsSync(resolvedDatabasePath) && statSync(resolvedDatabasePath).isDirectory()) {
    throw new Error('DATABASE_PATH must point to a SQLite database file, not a directory.');
  }
  mkdirSync(dirname(databasePath), { recursive: true });
}

const database: DbClient = usePostgres
  ? createPostgresAdapter({
      connectionString: requestedDatabaseUrl,
      sslMode: requestedSslMode || undefined,
      poolMax: Number.isInteger(rawPoolMax) && rawPoolMax >= 1 ? rawPoolMax : undefined
    })
  : createSqliteAdapter({ databasePath });

const isPostgres = database.dialect === 'postgres';
const eqNoCase = (column: string): string =>
  isPostgres ? `LOWER(${column}) = LOWER(?)` : `${column} = ? COLLATE NOCASE`;
const orderNoCase = (column: string): string =>
  isPostgres ? `LOWER(${column})` : `${column} COLLATE NOCASE`;
const rowidCol = (alias?: string): string => {
  const col = isPostgres ? 'seq' : 'rowid';
  return alias ? `${alias}.${col}` : col;
};
const likeOp = (): string => (isPostgres ? 'ILIKE' : 'LIKE');
const utcNowSqlExpr = (): string =>
  isPostgres
    ? "to_char(timezone('UTC', CURRENT_TIMESTAMP), 'YYYY-MM-DD HH24:MI:SS')"
    : 'CURRENT_TIMESTAMP';
const thirtyDaysAgoExpr = (): string =>
  isPostgres
    ? "to_char(timezone('UTC', CURRENT_TIMESTAMP - INTERVAL '30 days'), 'YYYY-MM-DD HH24:MI:SS')"
    : "datetime('now','-30 days')";
const isUniqueViolationError = (error: unknown): boolean => {
  const err = error as { code?: string; message?: string };
  const code = typeof err?.code === 'string' ? err.code : '';
  const msg = typeof err?.message === 'string' ? err.message : '';
  return (
    code === '23505' ||
    code === 'SQLITE_CONSTRAINT_UNIQUE' ||
    code === 'SQLITE_CONSTRAINT_PRIMARYKEY' ||
    msg.includes('UNIQUE') ||
    msg.includes('PRIMARY KEY') ||
    msg.toLowerCase().includes('duplicate key value')
  );
};

let usesLegacyCmsSettingsSchema = false;
const configuredAdminEmail = environmentValue('ADMIN_EMAIL').toLowerCase();
const configuredAdminSetupToken = environmentValue('ADMIN_SETUP_TOKEN');

const initializeDatabase = async (): Promise<void> => {
  if (isPostgres && isProductionEnv) {
    await verifyPostgresMigrationsAndSchema(database, { throwOnFailure: true });
    usesLegacyCmsSettingsSchema = false;
    console.info(
      '[startup] Production PostgreSQL connectivity, schema, and migration checksums verified (read-only).'
    );
    return;
  }

  if (isPostgres) {
    await ensurePostgresSchema(database);
    usesLegacyCmsSettingsSchema = false;
  } else {
    const sqliteResult = await ensureSqliteSchema(database);
    usesLegacyCmsSettingsSchema = sqliteResult.usesLegacyCmsSettingsSchema;
  }

  await seedCatalogDefaults(database);

  if (configuredAdminEmail && testDatabaseMode) {
    await database.run(`UPDATE users SET role = 'admin' WHERE ${eqNoCase('email')}`, configuredAdminEmail);
  } else if (configuredAdminEmail) {
    console.info('[startup] ADMIN_EMAIL is configured; automatic admin promotion for unverified accounts is disabled outside test mode. Use make-admin.mjs or first-run Super Admin setup to initialize a verified account.');
  }
  await database.run("UPDATE users SET staff_role='super_admin' WHERE lower(trim(role)) IN ('admin', 'super_admin', 'super-admin', 'superadmin') AND (staff_role IS NULL OR trim(staff_role) = '')");
};


app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', contentSecurityPolicy);
  if (frameAncestorOrigins.size === 1) {
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  }
  if (req.secure) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

const hasVerifiedProxy = (req: Request): boolean => {
  if (!configuredProxySecret) return false;
  const provided = req.get('x-vyora-proxy-secret') || '';
  if (!provided) return false;
  const expectedBuf = Buffer.from(configuredProxySecret, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  return expectedBuf.length === providedBuf.length && timingSafeEqual(providedBuf, expectedBuf);
};

const resolveClientIp = (req: Request): string => {
  if (hasVerifiedProxy(req)) {
    const trustedNfIp = (req.get('x-nf-client-connection-ip') || '').trim();
    if (trustedNfIp && isIP(trustedNfIp) !== 0) return trustedNfIp;
  }
  return req.ip || 'unknown';
};

const credentialAuthCsrfExemptPaths = new Set([
  '/auth/login',
  '/auth/admin/login',
  '/auth/signup',
  '/auth/admin-setup',
  '/auth/forgot-password',
  '/auth/reset-password'
]);

app.use('/api', (req, res, next) => {
  const isWebhookRoute = req.path === '/webhooks/razorpay' || req.path === '/webhooks/whatsapp';
  if (isWebhookRoute) return next();

  const isHealthRoute = req.method === 'GET' && req.path === '/health';
  const proxyVerified = hasVerifiedProxy(req);
  if (configuredProxySecret && !isHealthRoute && !proxyVerified) {
    console.warn('[security] Rejected API request: missing or mismatched VYORA_PROXY_SECRET header', {
      method: req.method,
      path: req.path,
      headerPresent: Boolean(req.get('x-vyora-proxy-secret'))
    });
    return res.status(403).json({ error: 'Proxy authentication is required.' });
  }

  const originHeader = req.get('origin');
  const refererHeader = req.get('referer');

  if (allowedOrigins.size > 0) {
    if (originHeader) {
      let originAllowed = false;
      try {
        originAllowed = allowedOrigins.has(new URL(originHeader).origin.toLowerCase());
      } catch {
        originAllowed = false;
      }
      if (!originAllowed) {
        console.warn('[security] Rejected API request: origin not in ALLOWED_ORIGINS', {
          method: req.method,
          path: req.path,
          origin: originHeader
        });
        return res.status(403).json({ error: 'Origin is not allowed.' });
      }
    } else if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && refererHeader) {
      let refererAllowed = false;
      try {
        refererAllowed = allowedOrigins.has(new URL(refererHeader).origin.toLowerCase());
      } catch {
        refererAllowed = false;
      }
      if (!refererAllowed) {
        console.warn('[security] Rejected API request: referer origin not in ALLOWED_ORIGINS', {
          method: req.method,
          path: req.path
        });
        return res.status(403).json({ error: 'Origin is not allowed.' });
      }
    }
  }

  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  const normalizedApiPath = req.path.length > 1 ? req.path.replace(/\/+$/, '') : req.path;
  if (req.method === 'POST' && credentialAuthCsrfExemptPaths.has(normalizedApiPath)) {
    return next();
  }

  const authHeader = req.get('authorization') || '';
  if (/^Bearer\s+/i.test(authHeader)) return next();
  const rawCookie = req.headers.cookie || '';
  const hasSessionCookie = rawCookie
    .split(';')
    .some((part) => part.trim().startsWith(`${sessionCookie}=`));
  if (!hasSessionCookie) return next();

  const trustedProxyHost = proxyVerified ? req.get('x-vyora-forwarded-host') : undefined;
  const trustedForwardedHost = proxyVerified
    ? (trustedProxyHost || req.get('x-forwarded-host'))
    : !configuredProxySecret && allowedOriginHosts.size === 0
      ? req.get('x-forwarded-host')
      : undefined;
  const expectedHosts = new Set(
    [trustedForwardedHost, req.get('host'), configuredAppHost, ...allowedOriginHosts]
      .flatMap((value) => (value ? value.split(',').map((host) => host.trim().toLowerCase()) : []))
      .filter(Boolean)
  );
  if (originHeader) {
    try {
      const originUrl = new URL(originHeader);
      const originHost = originUrl.host.toLowerCase();
      if (
        expectedHosts.has(originHost) &&
        (allowedOrigins.size === 0 || allowedOrigins.has(originUrl.origin.toLowerCase()))
      ) {
        return next();
      }
    } catch { /* rejected below */ }
    return res.status(403).json({ error: 'Cross-site request blocked.' });
  }
  if (refererHeader) {
    try {
      const refererUrl = new URL(refererHeader);
      const refererHost = refererUrl.host.toLowerCase();
      if (
        expectedHosts.has(refererHost) &&
        (allowedOrigins.size === 0 || allowedOrigins.has(refererUrl.origin.toLowerCase()))
      ) {
        return next();
      }
    } catch { /* rejected below */ }
    return res.status(403).json({ error: 'Cross-site request blocked.' });
  }
  if (allowedOrigins.size === 0 && req.get('x-requested-with')) return next();
  return res.status(403).json({ error: 'Cross-site request blocked.' });
});

app.use(express.json({ limit: '1mb', verify: (req, _res, buffer) => {
  (req as Request & { rawBody?: Buffer }).rawBody = Buffer.from(buffer);
} }));

const asyncRoute = (handler: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    handler(req, res).catch(next);
  };

// Razorpay retries webhooks. Verify the exact raw bytes and apply refund events idempotently.
app.post('/api/webhooks/razorpay', asyncRoute(async (req, res) => {
  const secret = environmentValue('RAZORPAY_WEBHOOK_SECRET');
  if (!secret || (testDatabaseMode && !testRazorpayMockUrl)) {
    return res.status(503).json({ error: 'Razorpay webhooks are unavailable.' });
  }
  const signature = req.header('x-razorpay-signature') || '';
  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
  if (!rawBody || !signature) return res.status(400).json({ error: 'Missing webhook signature.' });
  if (!/^[a-f0-9]{64}$/i.test(signature)) {
    return res.status(401).json({ error: 'Invalid webhook signature.' });
  }
  const expected = createHmac('sha256', secret).update(rawBody).digest();
  const received = Buffer.from(signature, 'hex');
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return res.status(401).json({ error: 'Invalid webhook signature.' });
  }
  const event = String(req.body?.event || '');
  if (!['refund.created', 'refund.processed', 'refund.failed'].includes(event)) {
    return res.status(200).json({ received: true, ignored: true });
  }
  const entity = req.body?.payload?.refund?.entity;
  const gatewayId = typeof entity?.id === 'string' ? entity.id : '';
  if (!gatewayId) return res.status(400).json({ error: 'Refund event has no refund ID.' });
  const entityStatus = typeof entity?.status === 'string' ? entity.status.toLowerCase() : '';
  const paymentId = typeof entity?.payment_id === 'string' ? entity.payment_id : '';
  const internalRefundId = typeof entity?.notes?.vyoraRefundId === 'string' ? entity.notes.vyoraRefundId : '';
  const notesOrderId = typeof entity?.notes?.orderId === 'string' ? entity.notes.orderId : '';
  const razorpayOrderIdNote = typeof entity?.notes?.razorpayOrderId === 'string' ? entity.notes.razorpayOrderId : '';
  const refund = await database.get<RefundRecordDbRow>(
    `
      SELECT * FROM refund_records
      WHERE gateway_refund_id = ? OR (? <> '' AND id = ?)
      ORDER BY CASE WHEN gateway_refund_id = ? THEN 0 ELSE 1 END
      LIMIT 1
    `,
    gatewayId,
    internalRefundId,
    internalRefundId,
    gatewayId
  );
  const nextStatus: RefundStatus = event === 'refund.processed' || entityStatus === 'processed'
    ? 'successful'
    : event === 'refund.failed' || entityStatus === 'failed'
      ? 'failed'
      : 'processing';
  const gatewayStatusLabel = entityStatus || (event === 'refund.processed' ? 'processed' : event === 'refund.failed' ? 'failed' : 'created');
  const now = new Date().toISOString();

  if (refund) {
    await database.transaction(async () => {
      await applyGatewayRefundStatus(refund.id, nextStatus, gatewayStatusLabel, gatewayId, 'Razorpay webhook', now);
    });
    return res.status(200).json({ received: true });
  }

  // Also reconcile rollback refunds if this gateway refund matches an automated rollback
  const rollbackRow = await database.get<{ id: string; razorpay_order_id: string; status: string }>(
    `SELECT id, razorpay_order_id, status FROM payment_rollback_refunds
     WHERE gateway_refund_id = ? OR (? <> '' AND razorpay_order_id = ?) OR (? <> '' AND payment_id = ?)
     LIMIT 1`,
    gatewayId,
    razorpayOrderIdNote,
    razorpayOrderIdNote,
    paymentId,
    paymentId
  );
  if (rollbackRow) {
    const rollbackNext = nextStatus === 'successful' ? 'refunded' : nextStatus === 'failed' ? 'failed' : rollbackRow.status;
    await database.run(
      `UPDATE payment_rollback_refunds
       SET status = CASE WHEN status = 'refunded' THEN 'refunded' ELSE ? END,
           gateway_refund_id = COALESCE(NULLIF(?, ''), gateway_refund_id),
           updated_at = ?
       WHERE id = ?`,
      rollbackNext,
      gatewayId,
      now,
      rollbackRow.id
    );
    if (rollbackNext === 'refunded' || rollbackNext === 'failed') {
      await database.run(
        `UPDATE payment_intents
         SET status = CASE WHEN status = 'refunded' THEN 'refunded' ELSE ? END, updated_at = ?
         WHERE razorpay_order_id = ?`,
        rollbackNext === 'refunded' ? 'refunded' : 'refund_failed',
        now,
        rollbackRow.razorpay_order_id
      );
    }
    return res.status(200).json({ received: true, rollbackReconciled: true });
  }

  // Persist unmatched external refund for admin reconciliation
  const amountRupees = Math.round(Number(entity?.amount || 0)) / 100;
  const orderByPayment = paymentId
    ? await database.get<{ id: string }>("SELECT id FROM orders WHERE data_json LIKE ?", `%${paymentId}%`)
    : undefined;
  const cleanNotes: Record<string, string> = {};
  if (entity?.notes && typeof entity.notes === 'object') {
    for (const [k, v] of Object.entries(entity.notes as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) cleanNotes[k] = v.trim().slice(0, 200);
    }
  }
  await upsertUnmatchedGatewayRefund({
    id: gatewayId,
    paymentId,
    orderId: notesOrderId || orderByPayment?.id || undefined,
    amount: amountRupees,
    currency: typeof entity?.currency === 'string' ? entity.currency : 'INR',
    gatewayStatus: gatewayStatusLabel,
    event,
    notes: Object.keys(cleanNotes).length ? cleanNotes : undefined,
    createdAt: now,
    updatedAt: now
  });
  await database.run(
    `INSERT INTO admin_notifications (id, event_key, type, severity, title, message, target_tab, entity_id, created_at)
     VALUES (?, ?, 'refund_status', 'warning', 'Unmatched Razorpay refund received', ?, 'refunds', ?, ?)
     ON CONFLICT (event_key) DO NOTHING`,
    randomUUID(),
    `unmatched-gateway-refund:${gatewayId}`,
    `Gateway refund ${gatewayId} (${paymentId || 'unknown payment'}, ₹${amountRupees.toLocaleString('en-IN')}) could not be matched automatically and awaits admin reconciliation.`,
    gatewayId,
    now
  );
  return res.status(200).json({ received: true, unmatched: true });
}));

type AuthenticatedRequest = Request & { user?: User };
type ApiError = Error & {
  status?: number;
  expose?: boolean;
  upstreamStatus?: number;
  isDeterministic?: boolean;
  isUncertainOutcome?: boolean;
};

const fail = (status: number, message: string, expose = false): never => {
  const error = new Error(message) as ApiError;
  error.status = status;
  error.expose = expose;
  throw error;
};

const failWithGateway = (
  status: number,
  message: string,
  meta: { upstreamStatus?: number; isDeterministic: boolean; isUncertainOutcome: boolean }
): never => {
  const error = new Error(message) as ApiError;
  error.status = status;
  error.expose = true;
  error.upstreamStatus = meta.upstreamStatus;
  error.isDeterministic = meta.isDeterministic;
  error.isUncertainOutcome = meta.isUncertainOutcome;
  throw error;
};

type SimulatedGatewayRefundState = {
  id: string;
  payment_id: string;
  amount: number;
  status: 'pending' | 'processed' | 'failed';
  notes: Record<string, unknown>;
  simulated: true;
};
const simulatedGatewayRefundStates = new Map<string, SimulatedGatewayRefundState>();

const upsertUnmatchedGatewayRefund = async (record: UnmatchedGatewayRefundRecord): Promise<void> => {
  const existingRow = await readCmsSettings('unmatched_gateway_refunds');
  let list: UnmatchedGatewayRefundRecord[] = [];
  if (existingRow?.content_json) {
    try {
      const parsed = JSON.parse(existingRow.content_json) as unknown;
      if (Array.isArray(parsed)) list = parsed as UnmatchedGatewayRefundRecord[];
    } catch { list = []; }
  }
  const idx = list.findIndex((item) => item.id === record.id);
  if (idx >= 0) {
    const prev = list[idx];
    list[idx] = {
      ...prev,
      ...record,
      reconciledRefundId: prev.reconciledRefundId || record.reconciledRefundId,
      reconciledAt: prev.reconciledAt || record.reconciledAt,
      reconciledBy: prev.reconciledBy || record.reconciledBy,
      createdAt: prev.createdAt || record.createdAt
    };
  } else {
    list.unshift(record);
  }
  await writeCmsSettings('unmatched_gateway_refunds', JSON.stringify(list.slice(0, 100)));
};

const readUnmatchedGatewayRefunds = async (): Promise<UnmatchedGatewayRefundRecord[]> => {
  const row = await readCmsSettings('unmatched_gateway_refunds');
  if (!row?.content_json) return [];
  try {
    const parsed = JSON.parse(row.content_json) as unknown;
    return Array.isArray(parsed) ? (parsed as UnmatchedGatewayRefundRecord[]) : [];
  } catch {
    return [];
  }
};

const internalSimulatedRazorpaySecret = randomBytes(32).toString('hex');

const getRazorpayCredentials = (): {
  credentials: { keyId: string; keySecret: string; simulated?: boolean } | null;
  error: string | null;
} => {
  if (testDatabaseMode) {
    if (razorpayMode === 'live') {
      return { credentials: null, error: 'Razorpay Live Mode is disabled in the isolated VYORA test environment.' };
    }
    if (testRazorpayMockUrl) {
      return { credentials: { keyId: 'rzp_test_local_mock', keySecret: 'qa-only-secret', simulated: false }, error: null };
    }
    return {
      credentials: {
        keyId: 'rzp_test_vyora_simulated',
        keySecret: internalSimulatedRazorpaySecret,
        simulated: true
      },
      error: null
    };
  }
  const keyId = configuredKeyId;
  const keySecret = configuredKeySecret;
  if (isProductionEnv && !keyId && !keySecret) {
    if (razorpayMode === 'live') {
      return {
        credentials: null,
        error: 'Live Razorpay credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured on the server.'
      };
    }
    if (demoModeEnabled) {
      return {
        credentials: {
          keyId: 'rzp_test_vyora_simulated',
          keySecret: internalSimulatedRazorpaySecret,
          simulated: true
        },
        error: null
      };
    }
    return {
      credentials: null,
      error: rawRazorpayMode === 'test'
        ? 'Razorpay Test Mode credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured on the server.'
        : 'Online payments are unavailable in production because RAZORPAY_MODE is not set to "live" or configured with Razorpay Test Mode credentials.'
    };
  }
  if (!keyId && !keySecret) {
    if (razorpayMode !== 'live') {
      return {
        credentials: {
          keyId: 'rzp_test_vyora_simulated',
          keySecret: internalSimulatedRazorpaySecret,
          simulated: true
        },
        error: null
      };
    }
    return {
      credentials: null,
      error: 'Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET for Razorpay Live Mode.'
    };
  }
  if (!keyId) {
    return { credentials: null, error: 'RAZORPAY_KEY_ID is missing from the server environment.' };
  }
  if (!keySecret) {
    return { credentials: null, error: 'RAZORPAY_KEY_SECRET is missing from the server environment.' };
  }
  if (razorpayMode === 'live') {
    if (!/^rzp_live_[A-Za-z0-9]+$/.test(keyId)) {
      return {
        credentials: null,
        error: 'RAZORPAY_MODE is set to "live", so RAZORPAY_KEY_ID must be a valid Razorpay Live Mode key beginning with rzp_live_.'
      };
    }
    return { credentials: { keyId, keySecret, simulated: false }, error: null };
  }
  if (!/^rzp_test_[A-Za-z0-9]+$/.test(keyId)) {
    return {
      credentials: null,
      error: 'RAZORPAY_KEY_ID must be a valid Razorpay Test Mode key beginning with rzp_test_. Live Mode is disabled by default.'
    };
  }
  return { credentials: { keyId, keySecret, simulated: false }, error: null };
};

const handleSimulatedRazorpayRequest = async (
  path: string,
  method: 'GET' | 'POST',
  body?: unknown
): Promise<Record<string, unknown>> => {
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  if (method === 'POST' && path === '/orders') {
    const orderId = `order_sim_${randomUUID().replaceAll('-', '').slice(0, 14).toUpperCase()}`;
    return {
      id: orderId,
      entity: 'order',
      amount: Number(payload.amount || 0),
      currency: String(payload.currency || 'INR'),
      receipt: String(payload.receipt || ''),
      status: 'created',
      simulated: true
    };
  }

  const paymentCaptureMatch = path.match(/^\/payments\/([^/]+)\/capture$/);
  if (method === 'POST' && paymentCaptureMatch) {
    const paymentId = decodeURIComponent(paymentCaptureMatch[1]);
    const intent = await database.get<{ razorpay_order_id: string; amount_paise: number; payment_method: string }>(
      'SELECT razorpay_order_id, amount_paise, payment_method FROM payment_intents WHERE payment_id = ?',
      paymentId
    );
    return {
      id: paymentId,
      entity: 'payment',
      order_id: intent?.razorpay_order_id || '',
      amount: Number(payload.amount || intent?.amount_paise || 0),
      currency: 'INR',
      status: 'captured',
      method: (intent?.payment_method || 'upi').toLowerCase(),
      simulated: true
    };
  }

  const paymentRefundMatch = path.match(/^\/payments\/([^/]+)\/refund$/);
  if (method === 'POST' && paymentRefundMatch) {
    const paymentId = decodeURIComponent(paymentRefundMatch[1]);
    const notesObj = (payload.notes && typeof payload.notes === 'object' ? payload.notes : {}) as Record<string, unknown>;
    const reasonText = String(notesObj.reason || '').toLowerCase();
    if (reasonText.includes('simulate_400') || reasonText.includes('simulate_reject')) {
      return failWithGateway(400, 'Razorpay API error (HTTP 400): Simulated gateway validation rejection.', {
        upstreamStatus: 400,
        isDeterministic: true,
        isUncertainOutcome: false
      });
    }
    const gwRefundId = `rfnd_sim_${randomUUID().replaceAll('-', '').slice(0, 14).toUpperCase()}`;
    const simStatus: 'pending' | 'processed' | 'failed' = reasonText.includes('simulate_fail')
      ? 'failed'
      : reasonText.includes('simulate_pending')
        ? 'pending'
        : 'processed';
    const record: SimulatedGatewayRefundState = {
      id: gwRefundId,
      payment_id: paymentId,
      amount: Number(payload.amount || 0),
      status: simStatus,
      notes: notesObj,
      simulated: true
    };
    simulatedGatewayRefundStates.set(gwRefundId, record);
    return {
      ...record,
      entity: 'refund',
      currency: 'INR'
    };
  }

  const paymentRefundsListMatch = path.match(/^\/payments\/([^/]+)\/refunds$/);
  if (method === 'GET' && paymentRefundsListMatch) {
    const paymentId = decodeURIComponent(paymentRefundsListMatch[1]);
    const rows = await database.all<{
      id: string; order_id: string; return_id: string | null; amount: number;
      gateway_refund_id: string; gateway_status: string; status: string;
    }>(
      "SELECT id, order_id, return_id, amount, gateway_refund_id, gateway_status, status FROM refund_records WHERE payment_id = ? AND gateway_refund_id <> ''",
      paymentId
    );
    const itemsMap = new Map<string, SimulatedGatewayRefundState>();
    for (const row of rows) {
      const tracked = simulatedGatewayRefundStates.get(row.gateway_refund_id);
      if (tracked) {
        itemsMap.set(tracked.id, tracked);
      } else {
        const derivedStatus: 'pending' | 'processed' | 'failed' = row.status === 'failed'
          ? 'failed'
          : row.status === 'successful'
            ? 'processed'
            : row.gateway_status === 'pending'
              ? 'pending'
              : 'processed';
        itemsMap.set(row.gateway_refund_id, {
          id: row.gateway_refund_id,
          payment_id: paymentId,
          amount: Math.round(Number(row.amount || 0) * 100),
          status: derivedStatus,
          notes: {
            vyoraRefundId: row.id,
            orderId: row.order_id,
            ...(row.return_id ? { returnId: row.return_id } : {})
          },
          simulated: true
        });
      }
    }
    for (const tracked of simulatedGatewayRefundStates.values()) {
      if (tracked.payment_id === paymentId && !itemsMap.has(tracked.id)) {
        itemsMap.set(tracked.id, tracked);
      }
    }
    return {
      entity: 'collection',
      items: Array.from(itemsMap.values())
    };
  }

  const paymentFetchMatch = path.match(/^\/payments\/([^/]+)$/);
  if (method === 'GET' && paymentFetchMatch) {
    const paymentId = decodeURIComponent(paymentFetchMatch[1]);
    const intent = await database.get<{ razorpay_order_id: string; amount_paise: number; status: string; payment_method: string }>(
      'SELECT razorpay_order_id, amount_paise, status, payment_method FROM payment_intents WHERE payment_id = ?',
      paymentId
    );
    return {
      id: paymentId,
      entity: 'payment',
      order_id: intent?.razorpay_order_id || '',
      amount: intent ? Number(intent.amount_paise) : 0,
      currency: 'INR',
      status: intent?.status === 'failed'
        ? 'failed'
        : intent?.status === 'pending_confirmation'
          ? 'created'
          : 'captured',
      method: (intent?.payment_method || 'upi').toLowerCase(),
      simulated: true
    };
  }

  const refundFetchMatch = path.match(/^\/refunds\/([^/]+)$/);
  if (method === 'GET' && refundFetchMatch) {
    const refundId = decodeURIComponent(refundFetchMatch[1]);
    const tracked = simulatedGatewayRefundStates.get(refundId);
    if (tracked) {
      return {
        id: tracked.id,
        entity: 'refund',
        payment_id: tracked.payment_id,
        amount: tracked.amount,
        status: tracked.status,
        notes: tracked.notes,
        simulated: true
      };
    }
    const dbRow = await database.get<{ id: string; payment_id: string; amount: number; status: string; gateway_status: string }>(
      'SELECT id, payment_id, amount, status, gateway_status FROM refund_records WHERE gateway_refund_id = ?',
      refundId
    );
    if (dbRow) {
      const derivedStatus = dbRow.status === 'failed'
        ? 'failed'
        : dbRow.status === 'successful'
          ? 'processed'
          : dbRow.gateway_status === 'pending'
            ? 'pending'
            : 'processed';
      return {
        id: refundId,
        entity: 'refund',
        payment_id: dbRow.payment_id,
        amount: Math.round(Number(dbRow.amount || 0) * 100),
        status: derivedStatus,
        simulated: true
      };
    }
    return {
      id: refundId,
      entity: 'refund',
      status: 'pending',
      simulated: true
    };
  }

  return fail(404, `Unsupported simulated Razorpay endpoint: ${method} ${path}`);
};

const razorpayRequest = async (
  path: string,
  method: 'GET' | 'POST',
  body?: unknown,
  extraHeaders: Record<string, string> = {}
) => {
  const { credentials, error } = getRazorpayCredentials();
  if (!credentials) {
    return failWithGateway(503, error || 'Razorpay Test Mode credentials are not configured.', {
      isDeterministic: true,
      isUncertainOutcome: false
    });
  }
  if (credentials.simulated) {
    return await handleSimulatedRazorpayRequest(path, method, body);
  }

  const redactCredentials = (value: string) => value
    .replaceAll(credentials.keyId, '[redacted]')
    .replaceAll(credentials.keySecret, '[redacted]');
  let response: Awaited<ReturnType<typeof fetch>>;
  try {
    response = await fetch(`${testDatabaseMode && testRazorpayMockUrl ? testRazorpayMockUrl : 'https://api.razorpay.com/v1'}${path}`, {
      method,
      headers: {
        Authorization: `Basic ${Buffer.from(`${credentials.keyId}:${credentials.keySecret}`).toString('base64')}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...extraHeaders
      },
      signal: AbortSignal.timeout(12_000),
      ...(body ? { body: JSON.stringify(body) } : {})
    });
  } catch (requestError) {
    const causeCodes: string[] = [];
    const pendingErrors: unknown[] = [requestError];
    for (let depth = 0; pendingErrors.length > 0 && depth < 8; depth += 1) {
      const current = pendingErrors.shift();
      if (!current || typeof current !== 'object') continue;
      const errorLike = current as { code?: unknown; cause?: unknown; errors?: unknown };
      if (typeof errorLike.code === 'string') causeCodes.push(errorLike.code);
      if (errorLike.cause) pendingErrors.push(errorLike.cause);
      if (Array.isArray(errorLike.errors)) pendingErrors.push(...errorLike.errors);
    }
    const causeCode = causeCodes.find((code) => code.startsWith('ERR_TLS') || code.startsWith('CERT_'))
      || causeCodes.find((code) => ['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT'].includes(code))
      || causeCodes[0];
    const timedOut = requestError instanceof Error && requestError.name === 'TimeoutError'
      || causeCode === 'ETIMEDOUT'
      || causeCode === 'UND_ERR_CONNECT_TIMEOUT';
    const isDnsFailure = causeCode === 'ENOTFOUND' || causeCode === 'EAI_AGAIN';
    const isTlsFailure = Boolean(causeCode?.startsWith('ERR_TLS') || causeCode?.startsWith('CERT_'));
    const safeDetail = timedOut
      ? 'request timed out after 12000 ms'
      : isDnsFailure
        ? `DNS resolution failed${causeCode ? ` (${causeCode})` : ''}`
        : isTlsFailure
          ? `TLS connection failed${causeCode ? ` (${causeCode})` : ''}`
          : causeCode
            ? `network connection failed (${causeCode})`
            : 'network request failed; check outbound connectivity, firewall, and proxy settings';
    console.error('[razorpay] API request could not be completed', {
      method,
      path,
      keyIdPresent: true,
      keySecretPresent: true,
      timedOut,
      networkErrorName: requestError instanceof Error ? requestError.name : 'UnknownError',
      networkErrorCode: causeCode || 'unavailable'
    });
    return failWithGateway(502, `Could not connect to Razorpay: ${safeDetail}`, {
      isDeterministic: false,
      isUncertainOutcome: true
    });
  }

  let payload: Record<string, unknown> = {};
  try {
    payload = await response.json() as Record<string, unknown>;
  } catch {
    if (!response.ok) {
      console.error('[razorpay] API returned a non-JSON error response', {
        status: response.status,
        method,
        path,
        keyIdPresent: true,
        keySecretPresent: true
      });
      const uncertain = response.status === 408 || response.status === 429 || response.status >= 500;
      const clientStatus = !uncertain && response.status >= 400 && response.status < 500 && response.status !== 401 && response.status !== 403
        ? response.status
        : 502;
      return failWithGateway(clientStatus, `Razorpay returned HTTP ${response.status} with a non-JSON error response.`, {
        upstreamStatus: response.status,
        isDeterministic: !uncertain && response.status >= 400 && response.status < 500,
        isUncertainOutcome: uncertain
      });
    }
    return failWithGateway(502, 'Razorpay returned an unreadable success response.', {
      upstreamStatus: response.status,
      isDeterministic: false,
      isUncertainOutcome: true
    });
  }

  if (!response.ok) {
    const gatewayError = payload.error && typeof payload.error === 'object'
      ? payload.error as Record<string, unknown>
      : {};
    const details = ['code', 'description', 'source', 'step', 'reason', 'field']
      .flatMap((key) => typeof gatewayError[key] === 'string' ? [`${key}: ${gatewayError[key]}`] : [])
      .join('; ');
    const safeDetails = redactCredentials(details || 'Razorpay did not provide an error description.');
    console.error('[razorpay] API request failed', {
      status: response.status,
      method,
      path,
      keyIdPresent: true,
      keySecretPresent: true,
      error: safeDetails
    });
    const credentialHint = response.status === 401 || response.status === 403
      ? ' Check that the Test Mode key ID and secret are a matching pair.'
      : '';
    const isUncertainOutcome = response.status === 408 || response.status === 429 || response.status >= 500;
    const isDeterministic = !isUncertainOutcome && response.status >= 400 && response.status < 500;
    const exposedStatus = isUncertainOutcome || response.status === 401 || response.status === 403
      ? 502
      : response.status;
    failWithGateway(exposedStatus, `Razorpay API error (HTTP ${response.status}): ${safeDetails}.${credentialHint}`, {
      upstreamStatus: response.status,
      isDeterministic,
      isUncertainOutcome
    });
  }
  return payload;
};

const sqliteTimestampToIso = (ts?: string | null): string | undefined => {
  if (!ts) return undefined;
  const trimmed = ts.trim();
  if (!trimmed) return undefined;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed.replace(' ', 'T')}Z`;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
};

type CouponDbRow = {
  code: string;
  data_json: string;
  is_active: number | null;
  starts_at: string | null;
  expires_at: string | null;
  usage_limit: number | null;
  per_user_limit: number | null;
  used_count: number | null;
  created_at: string | null;
  updated_at: string | null;
};

const hydrateCouponRow = (row: CouponDbRow): Coupon => {
  const parsed = JSON.parse(row.data_json) as Coupon;
  const isActive =
    row.is_active !== null && row.is_active !== undefined
      ? row.is_active !== 0
      : parsed.isActive !== false;
  return {
    ...parsed,
    code: row.code.toUpperCase(),
    isActive,
    startsAt: row.starts_at ?? parsed.startsAt ?? null,
    expiresAt: row.expires_at ?? parsed.expiresAt ?? null,
    usageLimit: row.usage_limit ?? parsed.usageLimit ?? null,
    perUserLimit: row.per_user_limit ?? parsed.perUserLimit ?? null,
    applicableCategories: Array.isArray(parsed.applicableCategories) ? parsed.applicableCategories : [],
    usedCount: Number(row.used_count ?? parsed.usedCount ?? 0),
    createdAt: sqliteTimestampToIso(row.created_at) || parsed.createdAt,
    updatedAt: sqliteTimestampToIso(row.updated_at) || parsed.updatedAt
  };
};

const isCouponCurrentlyOfferValid = (coupon: Coupon, nowMs = Date.now()): boolean => {
  if (coupon.isActive === false) return false;
  if (coupon.startsAt) {
    const startMs = Date.parse(coupon.startsAt);
    if (!Number.isNaN(startMs) && nowMs < startMs) return false;
  }
  if (coupon.expiresAt) {
    const endMs = Date.parse(coupon.expiresAt);
    if (!Number.isNaN(endMs) && nowMs > endMs) return false;
  }
  if (
    coupon.usageLimit !== null &&
    coupon.usageLimit !== undefined &&
    (coupon.usedCount ?? 0) >= coupon.usageLimit
  ) {
    return false;
  }
  return true;
};

const evaluateCouponForCart = async (
  rawCode: string,
  cartLines: { category: string; lineTotal: number }[],
  userId?: string,
  nowMs = Date.now()
): Promise<{ coupon: Coupon; couponDiscount: number; eligibleSubtotal: number }> => {
  const code = rawCode.trim().toUpperCase();
  const row = await database.get<CouponDbRow>(
    `
      SELECT code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at
      FROM coupons WHERE ${eqNoCase('code')}
    `,
    code
  );
  if (!row) return fail(400, 'This coupon code is not valid');

  const coupon = hydrateCouponRow(row);
  if (coupon.isActive === false) fail(400, 'This coupon is currently inactive');

  if (coupon.startsAt) {
    const startsMs = Date.parse(coupon.startsAt);
    if (!Number.isNaN(startsMs) && nowMs < startsMs) {
      fail(400, 'This coupon is not active yet');
    }
  }
  if (coupon.expiresAt) {
    const expiresMs = Date.parse(coupon.expiresAt);
    if (!Number.isNaN(expiresMs) && nowMs > expiresMs) {
      fail(400, 'This coupon has expired');
    }
  }
  if (
    coupon.usageLimit !== null &&
    coupon.usageLimit !== undefined &&
    (coupon.usedCount ?? 0) >= coupon.usageLimit
  ) {
    fail(409, 'This coupon has reached its maximum redemption limit');
  }

  if (userId && coupon.perUserLimit !== null && coupon.perUserLimit !== undefined) {
    const usedByUser = await database.get<{ count: number | string }>(
      `SELECT COUNT(*) AS count FROM coupon_usages WHERE ${eqNoCase('coupon_code')} AND user_id = ?`,
      coupon.code,
      userId
    );
    if (Number(usedByUser?.count ?? 0) >= coupon.perUserLimit) {
      fail(409, `You have already reached the per-customer usage limit (${coupon.perUserLimit}) for this coupon`);
    }
  }

  const allowedCats = coupon.applicableCategories || [];
  const eligibleLines = allowedCats.length > 0
    ? cartLines.filter((line) => allowedCats.includes(line.category))
    : cartLines;

  if (allowedCats.length > 0 && eligibleLines.length === 0) {
    fail(400, `This coupon applies only to selected categories (${allowedCats.join(', ')})`);
  }

  const eligibleSubtotal = eligibleLines.reduce((sum, line) => sum + line.lineTotal, 0);
  if (eligibleSubtotal < coupon.minOrderValue) {
    fail(400, `This coupon requires a minimum order of ₹${coupon.minOrderValue}`);
  }

  const rawDiscount = coupon.discountType === 'percentage'
    ? Math.min((eligibleSubtotal * coupon.discountValue) / 100, coupon.maxDiscount ?? Number.POSITIVE_INFINITY)
    : coupon.discountValue;
  const couponDiscount = Math.round(Math.min(rawDiscount, eligibleSubtotal) * 100) / 100;

  return { coupon, couponDiscount, eligibleSubtotal };
};

const calculateCheckoutAmountPaise = async (userId: string, checkout: Record<string, unknown>): Promise<number> => {
  const rows = await database.all<{ quantity: number; data_json: string; stock: number; is_active: number }>(
    `
      SELECT c.quantity, p.data_json, p.stock, COALESCE(p.is_active, 1) AS is_active
      FROM cart_items c JOIN products p ON p.id = c.product_id WHERE c.user_id = ?
    `,
    userId
  );
  if (rows.length === 0) fail(400, 'Your cart is empty');
  if (rows.some((row) => Number(row.is_active) === 0)) fail(409, 'An item in your bag is no longer available');
  if (rows.some((row) => Number(row.quantity) > Number(row.stock))) fail(409, 'A cart item no longer has enough stock');

  const cartLines = rows.map((row) => {
    const prod = JSON.parse(row.data_json) as Product;
    return { category: prod.category, lineTotal: prod.discountPrice * Number(row.quantity) };
  });
  const subtotal = cartLines.reduce((sum, line) => sum + line.lineTotal, 0);
  const couponCode = typeof checkout.couponCode === 'string' ? checkout.couponCode.trim().toUpperCase() : '';
  const couponDiscount = couponCode
    ? (await evaluateCouponForCart(couponCode, cartLines, userId)).couponDiscount
    : 0;
  const deliveryFee = checkout.deliverySpeed === 'express' ? 149 : subtotal > 999 ? 0 : 99;
  const giftWrapFee = checkout.giftWrap === true ? 99 : 0;
  return Math.round(Math.max(0, subtotal - couponDiscount + deliveryFee + giftWrapFee) * 100);
};

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const passwordHash = async (password: string, salt = randomBytes(16).toString('hex')) => {
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString('hex')}`;
};

const verifyPassword = async (password: string, stored: string) => {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = (await scrypt(password, salt, expected.length)) as Buffer;
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

const allStaffPermissions: CmsPermission[] = [
  'view_overview','manage_products','manage_inventory','manage_categories','manage_orders','manage_shipping',
  'manage_returns','manage_refunds','manage_customers','manage_coupons','view_reports','manage_notifications',
  'manage_staff','view_audit_logs','view_advanced_analytics','manage_reviews','manage_banners','manage_seo',
  'manage_campaigns','manage_cms','manage_media','manage_contact','manage_settings'
];
const rolePermissionDefaults: Record<StaffRole, CmsPermission[]> = {
  super_admin: allStaffPermissions,
  admin: allStaffPermissions,
  order_manager: ['view_overview','manage_orders','manage_shipping','manage_returns','manage_refunds','manage_customers','manage_contact','manage_notifications'],
  inventory_manager: ['view_overview','manage_products','manage_inventory','manage_returns','view_reports','manage_notifications'],
  customer_support: ['view_overview','manage_orders','manage_customers','manage_returns','manage_contact','manage_notifications'],
  content_manager: ['view_overview','manage_cms','manage_banners','manage_media','manage_seo','view_reports'],
  analyst: ['view_overview','view_reports','view_advanced_analytics']
};
const staffRoleSet = new Set<StaffRole>(Object.keys(rolePermissionDefaults) as StaffRole[]);
const sqlAdminRolePredicate = "lower(trim(role)) IN ('admin', 'super_admin', 'super-admin', 'superadmin', 'staff')";
const normalizeUserRole = (rawRole: unknown): User['role'] => {
  const normalized = String(rawRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (normalized === 'admin' || normalized === 'super_admin' || normalized === 'superadmin' || normalized === 'staff') {
    return 'admin';
  }
  return 'customer';
};
const normalizeStaffRole = (rawStaffRole: unknown, rawRole?: unknown): StaffRole => {
  const normalized = String(rawStaffRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (normalized === 'superadmin') return 'super_admin';
  if (staffRoleSet.has(normalized as StaffRole)) return normalized as StaffRole;
  const roleNormalized = String(rawRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (roleNormalized === 'staff') return 'order_manager';
  return 'super_admin';
};
const effectiveStaffPermissions = (user: Pick<User, 'role' | 'staffRole' | 'permissions'>): CmsPermission[] => {
  if (user.role !== 'admin') return [];
  const role = normalizeStaffRole(user.staffRole);
  const cap = rolePermissionDefaults[role];
  if (!user.permissions?.length) return cap;
  const filtered = cap.filter((permission) => user.permissions!.includes(permission));
  return filtered.length ? filtered : cap;
};

const publicUser = (row: Record<string, unknown>): User => {
  const role: User['role'] = normalizeUserRole(row.role);
  const staffRole: StaffRole | null = role === 'admin' ? normalizeStaffRole(row.staff_role, row.role) : null;
  const rawPermissions = (() => {
    try {
      const value = JSON.parse(String(row.permissions_json || '[]'));
      return Array.isArray(value) ? value as CmsPermission[] : [];
    } catch {
      return [];
    }
  })();
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email).endsWith('@phone.vyora.invalid') ? '' : String(row.email),
    phone: String(row.phone || ''),
    role,
    staffRole,
    permissions: role === 'admin' ? effectiveStaffPermissions({ role, staffRole, permissions: rawPermissions }) : [],
    clubTier: row.club_tier === 'Platinum' || row.club_tier === 'Gold' ? row.club_tier : 'Silver',
    clubPoints: Number(row.club_points || 0),
    addresses: JSON.parse(String(row.addresses_json || '[]')) as Address[],
    isActive: row.is_active === null || row.is_active === undefined ? true : Number(row.is_active) !== 0,
    whatsappOptIn: Number(row.whatsapp_opt_in || 0) !== 0,
    whatsappOptInAt: sqliteTimestampToIso(String(row.whatsapp_opt_in_at || '')) || undefined,
    whatsappOptOutAt: sqliteTimestampToIso(String(row.whatsapp_opt_out_at || '')) || undefined,
    createdAt: sqliteTimestampToIso(String(row.created_at || '')),
    updatedAt: sqliteTimestampToIso(String(row.updated_at || '')),
    lastLoginAt: sqliteTimestampToIso(String(row.last_login_at || '')) || undefined
  };
};

const userById = (id: string) =>
  database.get<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', id);

const getSessionToken = (req: Request) => {
  const authorization = req.get('authorization') || '';
  if (/^Bearer\s+/i.test(authorization)) return authorization.replace(/^Bearer\s+/i, '').trim();
  const rawCookie = req.headers.cookie || '';
  return rawCookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${sessionCookie}=`))
    ?.slice(sessionCookie.length + 1) || '';
};

const getSessionUser = async (req: Request): Promise<User | null> => {
  const token = getSessionToken(req);
  if (!token) return null;
  const session = await database.get<{ user_id: string }>(
    'SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?',
    hashToken(token),
    Date.now()
  );
  if (!session) return null;
  const row = await userById(session.user_id);
  if (!row || Number(row.is_active ?? 1) === 0) {
    await database.run('DELETE FROM sessions WHERE user_id = ?', session.user_id);
    return null;
  }
  return publicUser(row);
};

const requireAuth = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      const authHeader = req.get('authorization') || '';
      const rawCookie = req.headers.cookie || '';
      if (!/^Bearer\s+/i.test(authHeader) && rawCookie.split(';').some((part) => part.trim().startsWith(`${sessionCookie}=`))) {
        clearSessionCookie(req, res);
      }
      return next(Object.assign(new Error('Please sign in to continue'), { status: 401 }));
    }
    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
};

const requireAdmin = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator access is required' });
  }
  next();
};

const requireCustomerOnly = (req: AuthenticatedRequest) => {
  if (req.user?.role === 'admin') {
    fail(403, 'Administrator accounts cannot perform customer shopping or checkout actions. Sign in with a customer account.');
  }
};

const authenticate = (handler: (req: AuthenticatedRequest, res: Response) => unknown) =>
  [requireAuth, (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      Promise.resolve(handler(req, res)).catch(next);
    } catch (error) {
      next(error);
    }
  }];

const assertStaffPermission = (req: AuthenticatedRequest, permission: CmsPermission) => {
  if (!req.user || !effectiveStaffPermissions(req.user).includes(permission)) fail(403, 'Your staff role does not allow this action');
};

type NotificationEvent =
  | 'account_welcome'
  | 'order_confirmed'
  | 'order_status_updated'
  | 'shipment_updated'
  | 'inquiry_received'
  | 'admin_new_order'
  | 'admin_new_inquiry'
  | 'return_requested'
  | 'return_approved'
  | 'return_rejected'
  | 'return_received'
  | 'return_inspected'
  | 'refund_initiated'
  | 'refund_successful'
  | 'refund_failed'
  | 'refund_delayed'
  | 'admin_new_return'
  | 'admin_inspection_completed'
  | 'admin_refund_failed'
  | 'admin_refund_reconciliation';
class NotificationDeliveryUnconfirmed extends Error {}
class TransientNotificationError extends Error {
  readonly retryAfterMs?: number;
  readonly cooldownMs?: number;
  constructor(message: string, options?: { retryAfterMs?: number; cooldownMs?: number }) {
    super(message);
    this.name = 'TransientNotificationError';
    this.retryAfterMs = options?.retryAfterMs;
    this.cooldownMs = options?.cooldownMs;
  }
}
class PermanentNotificationError extends Error {}
class NotificationNotConfiguredError extends Error {}

const MAX_NOTIFICATION_ATTEMPTS = 5;
const NOTIFICATION_CLAIM_LEASE_MS = 90_000;
const NOTIFICATION_RETRY_MIN_DELAY_MS = 5_000;
const NOTIFICATION_RETRY_MAX_DELAY_MS = 1_800_000;
const NOTIFICATION_RETRY_BASE_MS = [60_000, 180_000, 540_000, 1_620_000, 1_800_000] as const;
const NOTIFICATION_WHATSAPP_TIMEOUT_MS = 15_000;
const PRE_TRANSMISSION_NETWORK_CODES = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ENETUNREACH',
  'EHOSTUNREACH'
]);
const WHATSAPP_RATE_LIMIT_CODES = new Set([4, 613, 80007, 130429, 131048, 131056]);
const WHATSAPP_TRANSIENT_503_CODES = new Set([2, 131016]);
const SMTP_TRANSIENT_REPLY_CODES = new Set([421, 450, 451, 452]);

const clampNotificationDelayMs = (rawMs: number) =>
  Math.min(NOTIFICATION_RETRY_MAX_DELAY_MS, Math.max(NOTIFICATION_RETRY_MIN_DELAY_MS, Math.round(rawMs)));

const parseRetryAfterMs = (rawHeader: string | null | undefined): number | undefined => {
  const trimmed = String(rawHeader || '').trim();
  if (!trimmed) return undefined;
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isFinite(seconds) ? clampNotificationDelayMs(seconds * 1000) : undefined;
  }
  const timestamp = Date.parse(trimmed);
  if (!Number.isFinite(timestamp)) return undefined;
  return clampNotificationDelayMs(timestamp - Date.now());
};

const isPreTransmissionNetworkError = (error: unknown): boolean => {
  if (!error || typeof error !== 'object') return false;
  const err = error as { name?: string; code?: unknown; cause?: { code?: unknown; name?: string; cause?: { code?: unknown } } };
  if (err.name === 'TimeoutError' || err.name === 'AbortError') return false;
  if (err.cause?.name === 'TimeoutError' || err.cause?.name === 'AbortError') return false;
  const code =
    typeof err.cause?.cause?.code === 'string'
      ? err.cause.cause.code
      : typeof err.cause?.code === 'string'
        ? err.cause.code
        : typeof err.code === 'string'
          ? err.code
          : '';
  return PRE_TRANSMISSION_NETWORK_CODES.has(code);
};

const utcIsoNow = (offsetMs = 0) => new Date(Date.now() + offsetMs).toISOString();

const computeNextRetryAtIso = (attemptCount: number, retryAfterMs?: number): string => {
  if (testDatabaseMode) {
    const overrideBase = Number(environmentValue('VYORA_TEST_NOTIFICATION_RETRY_BASE_MS'));
    if (Number.isFinite(overrideBase) && overrideBase >= 10 && overrideBase <= 60_000) {
      const effectiveMs =
        typeof retryAfterMs === 'number' && Number.isFinite(retryAfterMs)
          ? Math.max(overrideBase, Math.min(overrideBase * 4, retryAfterMs))
          : overrideBase;
      return utcIsoNow(effectiveMs);
    }
  }
  if (typeof retryAfterMs === 'number' && Number.isFinite(retryAfterMs)) {
    const jitterMs = retryAfterMs < 60_000 ? Math.floor(Math.random() * 5_000) : 0;
    return utcIsoNow(clampNotificationDelayMs(retryAfterMs + jitterMs));
  }
  const index = Math.min(NOTIFICATION_RETRY_BASE_MS.length - 1, Math.max(0, attemptCount - 1));
  const baseMs = NOTIFICATION_RETRY_BASE_MS[index];
  const jitterMs = Math.floor(baseMs * Math.random() * 0.15);
  return utcIsoNow(Math.min(NOTIFICATION_RETRY_MAX_DELAY_MS, baseMs + jitterMs));
};

type NotificationSettings = { emailEnabled: boolean; whatsappEnabled: boolean; events: Record<NotificationEvent, boolean> };
const notificationEventDefaults: Record<NotificationEvent, boolean> = {
  account_welcome: true,
  order_confirmed: true, order_status_updated: true, shipment_updated: true, inquiry_received: true,
  admin_new_order: true, admin_new_inquiry: true,
  return_requested: true, return_approved: true, return_rejected: true, return_received: true,
  return_inspected: true, refund_initiated: true, refund_successful: true, refund_failed: true,
  refund_delayed: true, admin_new_return: true, admin_inspection_completed: true,
  admin_refund_failed: true, admin_refund_reconciliation: true
};
const notificationEventSet = new Set<string>(Object.keys(notificationEventDefaults));
const defaultNotificationSettings: NotificationSettings = { emailEnabled: true, whatsappEnabled: false, events: notificationEventDefaults };
const readNotificationSettings = async (): Promise<NotificationSettings> => {
  const row = await database.get<{ settings_json: string }>("SELECT settings_json FROM notification_channel_settings WHERE id='global'");
  if (!row) return defaultNotificationSettings;
  try {
    const stored = JSON.parse(row.settings_json) as Partial<NotificationSettings>;
    const events = stored.events && typeof stored.events === 'object' ? stored.events as Partial<Record<NotificationEvent, boolean>> : {};
    return {
      emailEnabled: stored.emailEnabled !== false,
      whatsappEnabled: stored.whatsappEnabled === true,
      events: Object.fromEntries(Object.keys(notificationEventDefaults).map((key) => [key, typeof events[key as NotificationEvent] === 'boolean' ? events[key as NotificationEvent] : true])) as Record<NotificationEvent, boolean>
    };
  } catch { return defaultNotificationSettings; }
};
const notificationTemplateEnvironment: Partial<Record<NotificationEvent, string>> = WHATSAPP_TEMPLATE_ENV_MAP;
const isLoopbackHttp = (value: string) => {
  try { const url = new URL(value); return url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname); }
  catch { return false; }
};
const emailCaptureUrl = environmentValue('VYORA_TEST_EMAIL_CAPTURE_URL');
const brevoCaptureUrl = environmentValue('VYORA_TEST_BREVO_API_URL');
const whatsappMockUrl = environmentValue('VYORA_TEST_WHATSAPP_API_URL');
if (emailCaptureUrl && (!testDatabaseMode || !isLoopbackHttp(emailCaptureUrl))) throw new Error('VYORA_TEST_EMAIL_CAPTURE_URL is allowed only in isolated test mode and must target loopback HTTP.');
if (brevoCaptureUrl && (!testDatabaseMode || !isLoopbackHttp(brevoCaptureUrl))) throw new Error('VYORA_TEST_BREVO_API_URL is allowed only in isolated test mode and must target loopback HTTP.');
if (whatsappMockUrl && (!testDatabaseMode || !isLoopbackHttp(whatsappMockUrl))) throw new Error('VYORA_TEST_WHATSAPP_API_URL is allowed only in isolated test mode and must target loopback HTTP.');

const notificationEventCopy: Record<NotificationEvent, { title: string; summary: string }> = {
  account_welcome: { title: 'Welcome to VYORA', summary: 'Welcome to VYORA. Your private patron account has been created and your heritage circle benefits are ready.' },
  order_confirmed: { title: 'Order confirmed', summary: 'Thank you for your VYORA order.' },
  order_status_updated: { title: 'Order status updated', summary: 'There is an update on your VYORA order.' },
  shipment_updated: { title: 'Shipment update', summary: 'Your VYORA shipment details have been updated.' },
  inquiry_received: { title: 'Concierge inquiry received', summary: 'We have received your inquiry and our concierge will respond shortly.' },
  admin_new_order: { title: 'New order placed', summary: 'A customer placed a new order.' },
  admin_new_inquiry: { title: 'New concierge inquiry', summary: 'A customer submitted a contact inquiry.' },
  return_requested: { title: 'Return request received', summary: 'We received your return request.' },
  return_approved: { title: 'Return request approved', summary: 'Your return request was approved.' },
  return_rejected: { title: 'Return request update', summary: 'Your return request was declined.' },
  return_received: { title: 'Returned item received', summary: 'We received the returned item.' },
  return_inspected: { title: 'Return inspection complete', summary: 'Inspection of your return is complete.' },
  refund_initiated: { title: 'Refund initiated', summary: 'Your refund has been initiated.' },
  refund_successful: { title: 'Refund successful', summary: 'Your refund has been confirmed as successful.' },
  refund_failed: { title: 'Refund needs attention', summary: 'Your refund could not be completed yet.' },
  refund_delayed: { title: 'Refund is being checked', summary: 'Your refund is taking longer than expected and is being reconciled.' },
  admin_new_return: { title: 'New return request', summary: 'A customer submitted a return request.' },
  admin_inspection_completed: { title: 'Return inspection completed', summary: 'A return inspection is complete.' },
  admin_refund_failed: { title: 'Refund failed', summary: 'A refund requires staff attention.' },
  admin_refund_reconciliation: { title: 'Refund reconciliation required', summary: 'A refund status needs gateway reconciliation.' }
};
const notificationDetails = (
  eventType: NotificationEvent,
  orderId: string,
  returnId: string,
  refundId: string,
  amount: number | null,
  status: string,
  context?: {
    entityId?: string;
    courierName?: string;
    trackingNumber?: string;
    estimatedDeliveryDate?: string;
    inquirySubject?: string;
    inquiryName?: string;
    customerName?: string;
    customerEmail?: string;
  }
) => {
  const copy = notificationEventCopy[eventType];
  if (eventType === 'account_welcome') {
    return `${copy.summary}\nPatron: ${context?.customerName || 'VYORA Patron'}\nAccount ID: ${context?.entityId || '—'}\nMembership tier: Silver\nEmail: ${context?.customerEmail || '—'}`;
  }
  if (eventType === 'order_confirmed' || eventType === 'order_status_updated' || eventType === 'admin_new_order') {
    const summaryLine = eventType === 'order_status_updated' && status === 'delivered'
      ? 'Your VYORA order has been delivered. We hope your curated pieces bring enduring craft to your wardrobe and home.'
      : copy.summary;
    return `${summaryLine}\nOrder ID: ${orderId || context?.entityId || '—'}\nOrder total: ${amount === null ? '—' : `₹${Number(amount).toFixed(2)}`}\nCurrent status: ${status}${context?.trackingNumber ? `\nTracking AWB: ${context.trackingNumber}` : ''}${context?.courierName ? `\nCourier: ${context.courierName}` : ''}`;
  }
  if (eventType === 'shipment_updated') {
    const summaryLine = status === 'delivered'
      ? 'Your VYORA shipment has been delivered to your destination.'
      : copy.summary;
    return `${summaryLine}\nOrder ID: ${orderId || context?.entityId || '—'}\nCourier: ${context?.courierName || 'VYORA Courier Partner'}\nTracking AWB: ${context?.trackingNumber || 'Pending'}\nEstimated delivery: ${context?.estimatedDeliveryDate || 'To be confirmed'}\nShipment status: ${status}`;
  }
  if (eventType === 'inquiry_received' || eventType === 'admin_new_inquiry') {
    return `${copy.summary}\nInquiry ID: ${context?.entityId || '—'}\nSubject: ${context?.inquirySubject || 'Customer inquiry'}\nPatron: ${context?.inquiryName || 'VYORA Patron'}\nCurrent status: ${status}`;
  }
  return `${copy.summary}\nOrder ID: ${orderId || '—'}\nReturn ID: ${returnId || '—'}\nRefund ID: ${refundId || '—'}\nRefund amount: ${amount === null ? '—' : `₹${Number(amount).toFixed(2)}`}\nCurrent status: ${status}`;
};
export const redactNotificationError = (error: unknown) => {
  const rawMessage = error instanceof Error ? error.message : typeof error === 'string' ? error : 'Provider request failed';
  let scrubbed = rawMessage
    .replace(/([a-z][a-z0-9+.-]*:\/\/)[^/\s:@]+(?::[^/\s@]*)?@/gi, '$1***@')
    .replace(/([?&](?:password|pass|passwd|pwd|token|secret|api[-_]?key|apikey|access[-_]?token|auth|session)=)[^&\s"'`]+/gi, '$1[redacted]')
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, '$1 [redacted]')
    .replace(
      /\b(authorization|password|passwd|pwd|pass|token|secret|api[-_ ]?key|apikey|access[-_ ]?token|smtp[-_ ]?pass(?:word)?|whatsapp[-_ ]?access[-_ ]?token)\s*[:=]\s*(?:(?:Bearer|Basic)\s+)?(?:"[^"]*"|'[^']*'|[^\s,;'"&]+)/gi,
      '$1: [redacted]'
    )
    .replace(/\b(password|passwd|pwd|token|secret|api[-_ ]?key|apikey)\s+(?!\[redacted\])[^\s,;'"&]+/gi, '$1 [redacted]');
  for (const envKey of ['SMTP_PASSWORD', 'RESEND_API_KEY', 'BREVO_API_KEY', 'WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_APP_SECRET', 'RAZORPAY_KEY_SECRET']) {
    const secretValue = environmentValue(envKey);
    if (secretValue.length >= 6) {
      scrubbed = scrubbed.replaceAll(secretValue, '[redacted]');
    }
  }
  scrubbed = scrubBrevoSecret(scrubResendSecret(scrubbed));
  return scrubbed.slice(0, 400);
};

const smtpTransportMode = (): 'implicit_tls' | 'starttls' | null => {
  const rawPort = environmentValue('SMTP_PORT');
  const smtpPort = rawPort === '' ? 465 : Number(rawPort);
  if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535 || smtpPort === 25) {
    return null;
  }
  const secureEnv = environmentValue('SMTP_SECURE').toLowerCase();
  const explicitTrue = ['1', 'true', 'yes'].includes(secureEnv);
  const explicitFalse = ['0', 'false', 'no', 'off'].includes(secureEnv);
  const explicitStarttls = secureEnv === 'starttls';

  if (smtpPort === 587 || smtpPort === 2525) {
    if (!secureEnv || explicitTrue || explicitFalse || explicitStarttls) {
      return 'starttls';
    }
    return null;
  }
  if (smtpPort === 465) {
    if (!secureEnv || explicitTrue) {
      return 'implicit_tls';
    }
    return null;
  }
  if (explicitTrue) {
    return 'implicit_tls';
  }
  if (explicitStarttls) {
    return 'starttls';
  }
  return null;
};

type ParsedSmtpFrom = {
  address: string;
  domain: string;
  headerValue: string;
};

const parseSmtpFrom = (rawValue: string): ParsedSmtpFrom | null => {
  const trimmed = rawValue.trim();
  if (!trimmed || trimmed.length > 320 || /[\r\n\0]/.test(trimmed)) {
    return null;
  }
  const addressPattern = /^[^\s@<>",;:\\]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)$/;
  const bracketMatch = trimmed.match(/^(.*)<([^<>]+)>$/);
  if (!bracketMatch) {
    if (/[<>]/.test(trimmed)) return null;
    const addressMatch = trimmed.match(addressPattern);
    if (!addressMatch) return null;
    return {
      address: trimmed,
      domain: addressMatch[1].toLowerCase(),
      headerValue: `<${trimmed}>`
    };
  }

  let displayPart = bracketMatch[1].trim();
  const address = bracketMatch[2].trim();
  const addressMatch = address.match(addressPattern);
  if (!addressMatch) return null;
  const domain = addressMatch[1].toLowerCase();
  if (/[<>\r\n\0]/.test(displayPart)) return null;
  if (displayPart.startsWith('"') && displayPart.endsWith('"') && displayPart.length >= 2) {
    displayPart = displayPart.slice(1, -1).replace(/\\(["\\])/g, '$1').trim();
  }
  if (/[\x00-\x1f\x7f]/.test(displayPart)) return null;
  if (!displayPart) {
    return { address, domain, headerValue: `<${address}>` };
  }
  const isAscii = /^[\x20-\x7E]+$/.test(displayPart);
  const formattedDisplay = isAscii
    ? `"${displayPart.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
    : `=?UTF-8?B?${Buffer.from(displayPart, 'utf8').toString('base64')}?=`;
  return {
    address,
    domain,
    headerValue: `${formattedDisplay} <${address}>`
  };
};

const smtpSecureSetting = () => smtpTransportMode() !== null;

const smtpConnectTimeoutMs = () => {
  const raw = Number(environmentValue('SMTP_CONNECT_TIMEOUT_MS'));
  return Number.isFinite(raw) && raw >= 300 ? Math.min(15000, raw) : 10000;
};

const isLoopbackSmtpHost = (host: string) =>
  ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host.trim().toLowerCase());

const isSmtpConfigured = () => {
  const hasRealSmtpConfig = Boolean(
    environmentValue('SMTP_HOST') &&
    smtpSecureSetting() &&
    environmentValue('SMTP_USER') &&
    environmentValue('SMTP_PASSWORD') &&
    parseSmtpFrom(environmentValue('SMTP_FROM'))
  );
  if (testDatabaseMode) {
    return Boolean(emailCaptureUrl) || (hasRealSmtpConfig && isLoopbackSmtpHost(environmentValue('SMTP_HOST')));
  }
  return hasRealSmtpConfig;
};

const isResendConfigured = () => {
  if (testDatabaseMode) return false;
  return isResendConfigValid(environmentValue('RESEND_API_KEY'), environmentValue('RESEND_FROM'));
};

const isBrevoConfigured = () => {
  if (testDatabaseMode && !brevoCaptureUrl) return false;
  return isBrevoConfigValid(environmentValue('BREVO_API_KEY'), environmentValue('BREVO_FROM'));
};

const isResendTestingModeActive = () =>
  isResendConfigured() && isResendTestingSender(environmentValue('RESEND_FROM'));

const getActiveEmailProvider = (): ActiveEmailProvider =>
  resolveActiveEmailProvider({
    preference: environmentValue('EMAIL_PROVIDER'),
    testDatabaseMode,
    emailCaptureUrl,
    resendApiKey: environmentValue('RESEND_API_KEY'),
    resendFrom: environmentValue('RESEND_FROM'),
    brevoApiKey: environmentValue('BREVO_API_KEY'),
    brevoFrom: environmentValue('BREVO_FROM'),
    brevoCaptureUrl,
    smtpConfigured: isSmtpConfigured(),
    smtpIsLoopback: isLoopbackSmtpHost(environmentValue('SMTP_HOST'))
  });

const isEmailProviderConfigured = () => getActiveEmailProvider() !== 'none';

const escapeEmailHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatVyoraHtmlEmail = (params: { subject: string; heading?: string; eyebrow?: string; body: string }) => {
  const safeEyebrow = escapeEmailHtml(params.eyebrow || 'VYORA · CURATED INDIAN LUXURY');
  const safeHeading = escapeEmailHtml((params.heading || params.subject).replace(/^VYORA\s*·\s*/i, ''));
  const rawLines = params.body.split(/\r?\n/);
  const detailRows: Array<{ label: string; value: string }> = [];
  const narrativeParagraphs: string[] = [];
  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const colonIndex = trimmed.indexOf(':');
    const maybeLabel = colonIndex > 0 ? trimmed.slice(0, colonIndex).trim() : '';
    const maybeValue = colonIndex > 0 ? trimmed.slice(colonIndex + 1).trim() : '';
    if (colonIndex > 0 && maybeLabel.length <= 32 && /^[A-Za-z0-9 &/-]+$/.test(maybeLabel) && maybeValue) {
      detailRows.push({ label: maybeLabel, value: maybeValue });
    } else {
      narrativeParagraphs.push(trimmed);
    }
  }
  const paragraphsHtml = narrativeParagraphs
    .map((line) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.65;color:#3D2B24;">${escapeEmailHtml(line)}</p>`)
    .join('');
  const detailsTableHtml = detailRows.length > 0
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;border:1px solid #E8DDD5;border-radius:12px;background:#FAF7F4;border-collapse:separate;">${detailRows
        .map(
          (row, index) =>
            `<tr><td style="padding:10px 14px;${index < detailRows.length - 1 ? 'border-bottom:1px solid #EDE3DA;' : ''}font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#806F65;width:38%;">${escapeEmailHtml(row.label)}</td><td style="padding:10px 14px;${index < detailRows.length - 1 ? 'border-bottom:1px solid #EDE3DA;' : ''}font-size:14px;font-weight:600;color:#32101E;">${escapeEmailHtml(row.value)}</td></tr>`
        )
        .join('')}</table>`
    : '';
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>${escapeEmailHtml(params.subject)}</title></head><body style="margin:0;padding:0;background-color:#FAF7F4;font-family:Georgia,'Times New Roman',serif;color:#32101E;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FAF7F4;padding:28px 16px;"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #E6D8CC;border-radius:16px;overflow:hidden;"><tr><td style="background:linear-gradient(135deg,#32101E 0%,#5B112B 100%);padding:26px 28px;border-bottom:2px solid #C5A46D;"><div style="font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:700;letter-spacing:0.24em;text-transform:uppercase;color:#E7CE9D;">${safeEyebrow}</div><h1 style="margin:10px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:400;line-height:1.3;color:#FAF7F4;">${safeHeading}</h1></td></tr><tr><td style="padding:26px 28px;font-family:Arial,Helvetica,sans-serif;">${paragraphsHtml}${detailsTableHtml}</td></tr><tr><td style="background-color:#FAF7F4;padding:18px 28px;border-top:1px solid #EDE3DA;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#806F65;"><strong style="color:#5B112B;letter-spacing:0.1em;">VYORA</strong> · Heritage Couture, Polki Jewellery, Brass &amp; Ayurveda Atelier</td></tr></table></td></tr></table></body></html>`;
};

const createSmtpReplyReader = (initialSocket: Socket | tls.TLSSocket) => {
  let activeSocket: Socket | tls.TLSSocket = initialSocket;
  let smtpBuffer = '';
  const replies: Array<(value: string) => void> = [];
  const completedReplies: string[] = [];
  let replyLines: string[] = [];

  const onData = (chunk: Buffer) => {
    smtpBuffer += chunk.toString('utf8');
    const lines = smtpBuffer.split(/\r?\n/);
    smtpBuffer = lines.pop() || '';
    for (const line of lines) {
      replyLines.push(line);
      if (/^\d{3} /.test(line)) {
        const reply = replyLines.join('\n');
        const waiting = replies.shift();
        if (waiting) waiting(reply); else completedReplies.push(reply);
        replyLines = [];
      }
    }
  };

  activeSocket.on('data', onData);

  const attachSocket = (nextSocket: Socket | tls.TLSSocket) => {
    activeSocket.off('data', onData);
    smtpBuffer = '';
    replyLines = [];
    completedReplies.length = 0;
    activeSocket = nextSocket;
    activeSocket.on('data', onData);
  };

  const waitReply = () => new Promise<string>((resolveReply, rejectReply) => {
    if (completedReplies.length) { resolveReply(completedReplies.shift()!); return; }
    let settled = false;
    let queuedReply: (value: string) => void;
    const cleanup = () => {
      clearTimeout(timeout);
      const index = replies.indexOf(queuedReply);
      if (index >= 0) replies.splice(index, 1);
      activeSocket.off('error', onError);
      activeSocket.off('close', onClose);
    };
    const onError = () => {
      if (settled) return;
      settled = true;
      cleanup();
      rejectReply(new TransientNotificationError('SMTP connection failed.'));
    };
    const onClose = () => {
      if (settled) return;
      settled = true;
      cleanup();
      rejectReply(new TransientNotificationError('SMTP connection closed unexpectedly.'));
    };
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      rejectReply(new TransientNotificationError('SMTP server timed out.'));
    }, 12000);
    const resolveWithCleanup = (value: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolveReply(value);
    };
    queuedReply = resolveWithCleanup;
    replies.push(queuedReply);
    activeSocket.once('error', onError);
    activeSocket.once('close', onClose);
  });

  const command = async (value: string, expected: number[]) => {
    const replyPending = waitReply();
    activeSocket.write(`${value}\r\n`);
    const reply = await replyPending;
    const code = Number(reply.slice(0, 3));
    if (!expected.includes(code)) {
      if (SMTP_TRANSIENT_REPLY_CODES.has(code)) {
        throw new TransientNotificationError(
          `SMTP server temporarily unavailable (response ${code}).`,
          code === 421 ? { cooldownMs: 15_000 } : undefined
        );
      }
      if (code >= 500 && code <= 599) {
        throw new PermanentNotificationError(`SMTP server rejected a notification (response ${code}).`);
      }
      throw new TransientNotificationError(`SMTP server did not accept command (response ${code}).`);
    }
    return reply;
  };

  return { attachSocket, waitReply, command, getSocket: () => activeSocket };
};

const awaitSmtpSocketReady = (
  socket: Socket | tls.TLSSocket,
  readyEvent: 'connect' | 'secureConnect',
  timeoutMs: number,
  timeoutMessage: string,
  failureMessage: string
) =>
  new Promise<void>((resolveConnect, rejectConnect) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      socket.off(readyEvent, onReady);
      socket.off('error', onError);
      socket.destroy();
      rejectConnect(new TransientNotificationError(timeoutMessage));
    }, timeoutMs);
    const onReady = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.off('error', onError);
      resolveConnect();
    };
    const onError = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.off(readyEvent, onReady);
      rejectConnect(new TransientNotificationError(failureMessage));
    };
    socket.once(readyEvent, onReady);
    socket.once('error', onError);
  });

const runSmtpSession = async (
  onAuthenticated: (
    command: (value: string, expected: number[]) => Promise<string>,
    socket: tls.TLSSocket,
    waitReply: () => Promise<string>,
    parsedFrom: ParsedSmtpFrom
  ) => Promise<void>
) => {
  const host = environmentValue('SMTP_HOST');
  const rawPort = environmentValue('SMTP_PORT');
  const port = rawPort === '' ? 465 : Number(rawPort);
  const transportMode = smtpTransportMode();
  const username = environmentValue('SMTP_USER');
  const password = environmentValue('SMTP_PASSWORD');
  const parsedFrom = parseSmtpFrom(environmentValue('SMTP_FROM'));
  if (!host || !transportMode || !username || !password || !parsedFrom) {
    throw new Error('SMTP is not fully configured for TLS (port 465 implicit TLS or port 587/2525 STARTTLS).');
  }
  const configuredHelo = environmentValue('SMTP_HELO_NAME');
  if (configuredHelo && !/^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*$/.test(configuredHelo)) {
    throw new Error('SMTP HELO name contains invalid characters.');
  }
  const heloName = configuredHelo || parsedFrom.domain;
  const connectTimeoutMs = smtpConnectTimeoutMs();

  let rawTcpSocket: Socket | null = null;
  let tlsSocket: tls.TLSSocket | null = null;

  try {
    let reader: ReturnType<typeof createSmtpReplyReader>;
    if (transportMode === 'implicit_tls') {
      tlsSocket = tls.connect({ host, port, servername: host, rejectUnauthorized: true });
      reader = createSmtpReplyReader(tlsSocket);
      await awaitSmtpSocketReady(
        tlsSocket,
        'secureConnect',
        connectTimeoutMs,
        'SMTP TLS connection timed out.',
        'SMTP TLS connection failed.'
      );
    const greeting = await reader.waitReply();
    if (!greeting.startsWith('220')) {
      const code = Number(greeting.slice(0, 3));
      if (code >= 500 && code <= 599) {
        throw new PermanentNotificationError(`SMTP server rejected the connection (response ${code}).`);
      }
      throw new TransientNotificationError('SMTP server did not accept the TLS connection.');
    }
  } else {
    rawTcpSocket = netConnect({ host, port });
    reader = createSmtpReplyReader(rawTcpSocket);
    await awaitSmtpSocketReady(
      rawTcpSocket,
      'connect',
      connectTimeoutMs,
      'SMTP TCP connection timed out.',
      'SMTP TCP connection failed.'
    );
    const greeting = await reader.waitReply();
    if (!greeting.startsWith('220')) {
      const code = Number(greeting.slice(0, 3));
      if (code >= 500 && code <= 599) {
        throw new PermanentNotificationError(`SMTP server rejected the connection (response ${code}).`);
      }
      throw new TransientNotificationError('SMTP server did not accept the connection.');
    }
    const preTlsEhlo = await reader.command(`EHLO ${heloName}`, [250]);
    if (!/\bSTARTTLS\b/i.test(preTlsEhlo)) {
      throw new PermanentNotificationError('SMTP server does not advertise mandatory STARTTLS encryption.');
    }
    await reader.command('STARTTLS', [220]);
    rawTcpSocket.removeAllListeners('data');
    tlsSocket = tls.connect({ socket: rawTcpSocket, host, servername: host, rejectUnauthorized: true });
    reader.attachSocket(tlsSocket);
    await awaitSmtpSocketReady(
      tlsSocket,
      'secureConnect',
      connectTimeoutMs,
      'SMTP STARTTLS handshake timed out.',
      'SMTP STARTTLS upgrade failed.'
    );
  }

  const ehloReply = await reader.command(`EHLO ${heloName}`, [250]);
  const supportsPlain = /\bAUTH\b[^\n]*\bPLAIN\b/i.test(ehloReply);
  const supportsLogin = /\bAUTH\b[^\n]*\bLOGIN\b/i.test(ehloReply);
  if (supportsPlain && !supportsLogin) {
    const plainToken = Buffer.from(`\0${username}\0${password}`, 'utf8').toString('base64');
    await reader.command(`AUTH PLAIN ${plainToken}`, [235]);
  } else {
    await reader.command('AUTH LOGIN', [334]);
    await reader.command(Buffer.from(username).toString('base64'), [334]);
    await reader.command(Buffer.from(password).toString('base64'), [235]);
  }
  await onAuthenticated(reader.command, tlsSocket!, reader.waitReply, parsedFrom);
  } finally {
    tlsSocket?.destroy();
    rawTcpSocket?.destroy();
  }
};

const deliverSmtpEmail = async (
  recipient: string,
  subject: string,
  body: string,
  messageId: string,
  options?: { heading?: string; eyebrow?: string }
) => {
  if (testDatabaseMode && !emailCaptureUrl && !isLoopbackSmtpHost(environmentValue('SMTP_HOST'))) {
    throw new NotificationNotConfiguredError('Test mode permits local email capture or loopback SMTP mock only.');
  }
  const htmlBody = formatVyoraHtmlEmail({ subject, heading: options?.heading, eyebrow: options?.eyebrow, body });
  if (emailCaptureUrl) {
    let captureResponse: globalThis.Response;
    try {
      captureResponse = await fetch(emailCaptureUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ to: recipient, subject, text: body, html: htmlBody, messageId }),
        signal: AbortSignal.timeout(NOTIFICATION_WHATSAPP_TIMEOUT_MS)
      });
    } catch (error) {
      if (isPreTransmissionNetworkError(error)) {
        throw new TransientNotificationError('Local email capture is temporarily unreachable.');
      }
      throw new NotificationDeliveryUnconfirmed('Email capture acceptance is unconfirmed; check provider logs before retrying.');
    }
    if (!captureResponse.ok) {
      const retryAfterMs = parseRetryAfterMs(captureResponse.headers.get('retry-after'));
      if ([408, 425, 429, 503].includes(captureResponse.status)) {
        throw new TransientNotificationError(`Local email capture returned HTTP ${captureResponse.status}`, { retryAfterMs });
      }
      if (captureResponse.status >= 500) {
        throw new NotificationDeliveryUnconfirmed(`Local email capture returned ambiguous HTTP ${captureResponse.status}`);
      }
      throw new PermanentNotificationError(`Local email capture returned HTTP ${captureResponse.status}`);
    }
    return { messageId: `capture-${randomUUID()}` };
  }
  const cleanRecipient = recipient.trim();
  if (/[\r\n<>]/.test(cleanRecipient) || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(cleanRecipient)) {
    throw new NotificationNotConfiguredError('Email address contains invalid characters.');
  }
  const safeMessageId = messageId.replace(/[^A-Za-z0-9._-]/g, '') || randomUUID();
  await runSmtpSession(async (command, socket, waitReply, parsedFrom) => {
    await command(`MAIL FROM:<${parsedFrom.address}>`, [250]);
    await command(`RCPT TO:<${cleanRecipient}>`, [250, 251]);
    await command('DATA', [354]);
    const boundary = `vyora-alt-${randomUUID().replace(/-/g, '')}`;
    const safeSubject = Buffer.from(subject.replace(/[\r\n]/g, ' '), 'utf8').toString('base64');
    const encodedText = Buffer.from(body.replace(/\r?\n/g, '\r\n'), 'utf8').toString('base64').match(/.{1,76}/g)?.join('\r\n') || '';
    const encodedHtml = Buffer.from(htmlBody.replace(/\r?\n/g, '\r\n'), 'utf8').toString('base64').match(/.{1,76}/g)?.join('\r\n') || '';
    const mimePayload = [
      `From: ${parsedFrom.headerValue}`,
      `To: <${cleanRecipient}>`,
      `Message-ID: <${safeMessageId}@${parsedFrom.domain}>`,
      `Subject: =?UTF-8?B?${safeSubject}?=`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      encodedText,
      '',
      `--${boundary}`,
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      encodedHtml,
      '',
      `--${boundary}--`,
      '.',
      ''
    ].join('\r\n');
    let accepted: string;
    try {
      socket.write(mimePayload);
      accepted = await waitReply();
    } catch {
      throw new NotificationDeliveryUnconfirmed('SMTP acceptance is unconfirmed; check provider logs before retrying.');
    }
    const postDataCode = Number(accepted.slice(0, 3));
    if (postDataCode !== 250) {
      if (postDataCode >= 500 && postDataCode <= 599) {
        throw new PermanentNotificationError(`SMTP server rejected a notification (response ${postDataCode}).`);
      }
      throw new NotificationDeliveryUnconfirmed(`SMTP acceptance is unconfirmed after DATA (response ${accepted.slice(0, 3) || 'unknown'}); check provider logs before retrying.`);
    }
    await command('QUIT', [221]).catch(() => undefined);
  });
  return { messageId: `smtp-${randomUUID()}` };
};

const verifySmtpConnection = async (): Promise<{ ok: boolean; configured: boolean; mode: string; message: string }> => {
  if (testDatabaseMode) {
    if (!emailCaptureUrl) {
      return { ok: false, configured: false, mode: 'test', message: 'Test email capture URL is not configured.' };
    }
    return { ok: true, configured: true, mode: 'test_capture', message: 'Isolated test email capture endpoint is configured.' };
  }
  if (!isSmtpConfigured()) {
    return {
      ok: false,
      configured: false,
      mode: 'live',
      message: 'SMTP is not fully configured. Set SMTP_HOST, SMTP_PORT (465 implicit TLS or 587/2525 STARTTLS), SMTP_USER, SMTP_PASSWORD, and a valid SMTP_FROM.'
    };
  }
  try {
    const transportMode = smtpTransportMode();
    await runSmtpSession(async (command) => {
      await command('QUIT', [221]).catch(() => undefined);
    });
    return {
      ok: true,
      configured: true,
      mode: 'live',
      message: `SMTP ${transportMode === 'starttls' ? 'STARTTLS' : 'implicit TLS'} connection and authentication succeeded.`
    };
  } catch (error) {
    return { ok: false, configured: true, mode: 'live', message: redactNotificationError(error) };
  }
};

const deliverOutboundEmail = async (
  recipient: string,
  subject: string,
  body: string,
  messageId: string,
  options?: { heading?: string; eyebrow?: string }
): Promise<{ messageId: string }> => {
  const activeProvider = getActiveEmailProvider();
  if (activeProvider === 'none') {
    throw new NotificationNotConfiguredError(
      'No email provider is configured. Set RESEND_API_KEY + RESEND_FROM (Resend), BREVO_API_KEY + BREVO_FROM (Brevo), or configure SMTP_* variables.'
    );
  }
  if (activeProvider === 'resend') {
    const htmlBody = formatVyoraHtmlEmail({
      subject,
      heading: options?.heading,
      eyebrow: options?.eyebrow,
      body
    });
    const outcome = await sendViaResendApi({
      apiKey: environmentValue('RESEND_API_KEY'),
      from: environmentValue('RESEND_FROM'),
      to: recipient,
      subject,
      text: body,
      html: htmlBody,
      idempotencyKey: messageId,
      timeoutMs: smtpConnectTimeoutMs()
    });
    if (outcome.ok) {
      return { messageId: outcome.messageId };
    }
    if (outcome.kind === 'not_configured') {
      throw new NotificationNotConfiguredError(outcome.message);
    }
    if (outcome.kind === 'transient') {
      throw new TransientNotificationError(outcome.message, { retryAfterMs: outcome.retryAfterMs });
    }
    if (outcome.kind === 'unconfirmed') {
      throw new NotificationDeliveryUnconfirmed(outcome.message);
    }
    throw new PermanentNotificationError(outcome.message);
  }
  if (activeProvider === 'brevo') {
    const htmlBody = formatVyoraHtmlEmail({
      subject,
      heading: options?.heading,
      eyebrow: options?.eyebrow,
      body
    });
    const outcome = await sendViaBrevoApi({
      apiKey: environmentValue('BREVO_API_KEY'),
      from: environmentValue('BREVO_FROM'),
      to: recipient,
      subject,
      text: body,
      html: htmlBody,
      idempotencyKey: messageId,
      timeoutMs: smtpConnectTimeoutMs(),
      ...(brevoCaptureUrl ? { apiBaseUrl: brevoCaptureUrl } : {})
    });
    if (outcome.ok) {
      return { messageId: outcome.messageId };
    }
    if (outcome.kind === 'not_configured') {
      throw new NotificationNotConfiguredError(outcome.message);
    }
    if (outcome.kind === 'transient') {
      throw new TransientNotificationError(outcome.message, { retryAfterMs: outcome.retryAfterMs });
    }
    if (outcome.kind === 'unconfirmed') {
      throw new NotificationDeliveryUnconfirmed(outcome.message);
    }
    throw new PermanentNotificationError(outcome.message);
  }
  return deliverSmtpEmail(recipient, subject, body, messageId, options);
};

const verifyEmailProviderConnection = async (): Promise<{
  ok: boolean;
  configured: boolean;
  mode: string;
  provider: ActiveEmailProvider;
  testingMode?: boolean;
  message: string;
}> => {
  const activeProvider = getActiveEmailProvider();
  if (activeProvider === 'resend') {
    const verified = await verifyResendApiKey({
      apiKey: environmentValue('RESEND_API_KEY'),
      from: environmentValue('RESEND_FROM'),
      timeoutMs: smtpConnectTimeoutMs()
    });
    return {
      ok: verified.ok,
      configured: verified.configured,
      mode: verified.testingMode ? 'resend_testing' : 'live',
      provider: 'resend',
      testingMode: verified.testingMode,
      message: verified.message
    };
  }
  if (activeProvider === 'brevo') {
    const verified = await verifyBrevoApiKey({
      apiKey: environmentValue('BREVO_API_KEY'),
      from: environmentValue('BREVO_FROM'),
      timeoutMs: smtpConnectTimeoutMs(),
      ...(brevoCaptureUrl ? { apiBaseUrl: brevoCaptureUrl } : {})
    });
    return {
      ok: verified.ok,
      configured: verified.configured,
      mode: 'live',
      provider: 'brevo',
      message: verified.message
    };
  }
  if (activeProvider === 'smtp' || activeProvider === 'test_capture') {
    const smtpResult = await verifySmtpConnection();
    return { ...smtpResult, provider: activeProvider };
  }
  const preference = environmentValue('EMAIL_PROVIDER').toLowerCase();
  return {
    ok: false,
    configured: false,
    mode: 'live',
    provider: 'none',
    message:
      preference === 'resend'
        ? 'Resend is not fully configured. Set RESEND_API_KEY and a valid RESEND_FROM.'
        : preference === 'brevo'
          ? 'Brevo is not fully configured. Set BREVO_API_KEY and a valid BREVO_FROM.'
          : preference === 'smtp'
            ? 'SMTP is not fully configured. Set SMTP_HOST, SMTP_PORT (465 implicit TLS or 587/2525 STARTTLS), SMTP_USER, SMTP_PASSWORD, and a valid SMTP_FROM.'
            : 'No email provider is configured. Set RESEND_API_KEY + RESEND_FROM (Resend), BREVO_API_KEY + BREVO_FROM (Brevo), or SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, and SMTP_FROM (SMTP).'
  };
};

const deliverWhatsAppTemplate = async (
  phone: string,
  eventType: NotificationEvent,
  templateContext: WhatsAppTemplateContext
) => {
  if (testDatabaseMode && !whatsappMockUrl) {
    throw new NotificationNotConfiguredError('Test mode permits a local WhatsApp mock only.');
  }
  const token = environmentValue('WHATSAPP_ACCESS_TOKEN');
  const phoneNumberId = environmentValue('WHATSAPP_PHONE_NUMBER_ID');
  const version = environmentValue('WHATSAPP_API_VERSION');
  const defaultCountryCode = environmentValue('WHATSAPP_DEFAULT_COUNTRY_CODE');
  const templateEnv = notificationTemplateEnvironment[eventType];
  if (!templateEnv) throw new NotificationNotConfiguredError(`Event ${eventType} does not use a WhatsApp template.`);
  const templateName = environmentValue(templateEnv);
  if (!whatsappMockUrl) {
    if (!token || !phoneNumberId || !version || !templateName) {
      throw new NotificationNotConfiguredError('WhatsApp Cloud API or approved event template is not configured.');
    }
    if (!isValidWhatsAppApiVersion(version)) {
      throw new NotificationNotConfiguredError('WHATSAPP_API_VERSION is invalid. Expected format like v21.0.');
    }
    if (!isValidWhatsAppPhoneNumberId(phoneNumberId)) {
      throw new NotificationNotConfiguredError('WHATSAPP_PHONE_NUMBER_ID is invalid. Expected a numeric Meta Phone Number ID.');
    }
  }
  const normalizedPhone = normalizeWhatsAppRecipientPhone(phone, defaultCountryCode);
  if (!normalizedPhone.ok) {
    if (normalizedPhone.reason === 'missing_country_code') {
      throw new NotificationNotConfiguredError(
        'Recipient phone is missing a country code. Save an international number or configure WHATSAPP_DEFAULT_COUNTRY_CODE.'
      );
    }
    throw new NotificationNotConfiguredError('Recipient phone is not a valid international WhatsApp number.');
  }
  const url = whatsappMockUrl || `https://graph.facebook.com/${encodeURIComponent(version)}/${encodeURIComponent(phoneNumberId)}/messages`;
  const params = buildWhatsAppTemplateParameters(eventType as WhatsAppTemplateEvent, templateContext);
  let response: globalThis.Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: normalizedPhone.digits,
        type: 'template',
        template: {
          name: templateName || `qa_${eventType}`,
          language: { code: environmentValue('WHATSAPP_TEMPLATE_LANGUAGE') || 'en' },
          components: [{ type: 'body', parameters: params }]
        }
      }),
      signal: AbortSignal.timeout(NOTIFICATION_WHATSAPP_TIMEOUT_MS)
    });
  } catch (error) {
    if (isPreTransmissionNetworkError(error)) {
      throw new TransientNotificationError('WhatsApp provider could not be reached before transmission.');
    }
    throw new NotificationDeliveryUnconfirmed('WhatsApp provider acceptance is unconfirmed; check provider logs before retrying.');
  }

  const rawBody = await response.text().catch(() => '');
  let parsedPayload: unknown = null;
  if (rawBody.trim()) {
    try {
      parsedPayload = JSON.parse(rawBody);
    } catch {
      parsedPayload = null;
    }
  }
  const payloadObj =
    parsedPayload && typeof parsedPayload === 'object' && !Array.isArray(parsedPayload)
      ? (parsedPayload as {
          messages?: unknown;
          error?: {
            code?: unknown;
            error_subcode?: unknown;
            type?: unknown;
            message?: unknown;
            fbtrace_id?: unknown;
            is_transient?: unknown;
          };
        })
      : null;

  if (response.ok) {
    const messages = payloadObj?.messages;
    const rawId =
      !payloadObj?.error && Array.isArray(messages) && messages.length > 0 && messages[0] && typeof messages[0] === 'object'
        ? (messages[0] as { id?: unknown }).id
        : undefined;
    const validatedId = typeof rawId === 'string' ? rawId.trim() : '';
    if (!validatedId) {
      throw new NotificationDeliveryUnconfirmed(
        `WhatsApp provider returned HTTP ${response.status} without a valid message ID; acceptance is unconfirmed.`
      );
    }
    return { messageId: validatedId };
  }

  const retryAfterMs = parseRetryAfterMs(response.headers.get('retry-after'));
  const hasMessages = Boolean(payloadObj && Array.isArray(payloadObj.messages) && payloadObj.messages.length > 0);
  const errorObj = payloadObj?.error && typeof payloadObj.error === 'object' && !Array.isArray(payloadObj.error)
    ? payloadObj.error
    : null;
  const errorCode = errorObj ? Number(errorObj.code) : NaN;
  const isTransientFlag = errorObj?.is_transient === true;
  const hasMetaEnvelope = Boolean(
    errorObj &&
      (typeof errorObj.fbtrace_id === 'string' ||
        typeof errorObj.type === 'string' ||
        typeof errorObj.error_subcode === 'number' ||
        typeof errorObj.message === 'string')
  );

  if (response.status === 429) {
    if (!hasMessages && errorObj && (isTransientFlag || WHATSAPP_RATE_LIMIT_CODES.has(errorCode))) {
      throw new TransientNotificationError('WhatsApp provider rate-limited request (HTTP 429).', {
        retryAfterMs,
        cooldownMs: retryAfterMs ?? 30_000
      });
    }
    if (!hasMessages && errorObj) {
      throw new PermanentNotificationError(`WhatsApp provider rejected request (HTTP 429, code ${Number.isFinite(errorCode) ? errorCode : 'unknown'}).`);
    }
    throw new NotificationDeliveryUnconfirmed('WhatsApp provider acceptance is unconfirmed (HTTP 429); check provider logs before retrying.');
  }

  if (response.status === 503) {
    if (!hasMessages && errorObj && hasMetaEnvelope && (isTransientFlag || WHATSAPP_TRANSIENT_503_CODES.has(errorCode))) {
      throw new TransientNotificationError('WhatsApp provider rejected request before acceptance (HTTP 503).', {
        retryAfterMs,
        cooldownMs: retryAfterMs ?? 30_000
      });
    }
    throw new NotificationDeliveryUnconfirmed('WhatsApp provider acceptance is unconfirmed (HTTP 503); check provider logs before retrying.');
  }

  if (response.status >= 500) {
    throw new NotificationDeliveryUnconfirmed(`WhatsApp provider acceptance is unconfirmed (HTTP ${response.status}); check provider logs before retrying.`);
  }

  if (response.status === 408 || response.status === 425) {
    if (!hasMessages && errorObj && isTransientFlag) {
      throw new TransientNotificationError(`WhatsApp provider temporarily rejected request (HTTP ${response.status}).`, {
        retryAfterMs
      });
    }
    throw new NotificationDeliveryUnconfirmed(`WhatsApp provider acceptance is unconfirmed (HTTP ${response.status}); check provider logs before retrying.`);
  }

  throw new PermanentNotificationError(`WhatsApp provider returned HTTP ${response.status}.`);
};

const verifyWhatsAppConnection = async (): Promise<{ ok: boolean; configured: boolean; mode: string; verifiedName?: string; displayPhoneNumber?: string; message: string }> => {
  if (testDatabaseMode) {
    if (!whatsappMockUrl) {
      return { ok: false, configured: false, mode: 'test', message: 'Test WhatsApp mock URL is not configured.' };
    }
    return { ok: true, configured: true, mode: 'test_mock', message: 'Isolated test WhatsApp Cloud API mock is configured.' };
  }
  const token = environmentValue('WHATSAPP_ACCESS_TOKEN');
  const phoneNumberId = environmentValue('WHATSAPP_PHONE_NUMBER_ID');
  const version = environmentValue('WHATSAPP_API_VERSION');
  if (!token || !phoneNumberId || !version) {
    return {
      ok: false,
      configured: false,
      mode: 'live',
      message: 'WhatsApp Business Cloud API is not configured. Set WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, and WHATSAPP_API_VERSION.'
    };
  }
  if (!isValidWhatsAppApiVersion(version)) {
    return {
      ok: false,
      configured: false,
      mode: 'live',
      message: 'WHATSAPP_API_VERSION is invalid. Expected format like v21.0.'
    };
  }
  if (!isValidWhatsAppPhoneNumberId(phoneNumberId)) {
    return {
      ok: false,
      configured: false,
      mode: 'live',
      message: 'WHATSAPP_PHONE_NUMBER_ID is invalid. Expected a numeric Meta Phone Number ID.'
    };
  }
  try {
    const graphUrl = `https://graph.facebook.com/${encodeURIComponent(version)}/${encodeURIComponent(phoneNumberId)}?fields=display_phone_number,verified_name,quality_rating`;
    const response = await fetch(graphUrl, {
      method: 'GET',
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10000)
    });
    const payload = await response.json().catch(() => ({})) as {
      display_phone_number?: string;
      verified_name?: string;
      error?: { message?: string };
    };
    if (!response.ok) {
      return {
        ok: false,
        configured: true,
        mode: 'live',
        message: redactNotificationError(new Error(payload.error?.message || `WhatsApp Graph API returned HTTP ${response.status}.`))
      };
    }
    return {
      ok: true,
      configured: true,
      mode: 'live',
      verifiedName: payload.verified_name || undefined,
      displayPhoneNumber: payload.display_phone_number || undefined,
      message: `WhatsApp Cloud API verified${payload.display_phone_number ? ` (${payload.display_phone_number})` : ''}.`
    };
  } catch (error) {
    return { ok: false, configured: true, mode: 'live', message: redactNotificationError(error) };
  }
};

type NotificationDeliveryRow = Record<string, unknown>;

const POSTGRES_CLAIM_NEXT_DELIVERY_SQL = `
WITH candidate AS (
  SELECT id
  FROM notification_deliveries
  WHERE channel = ?
    AND attempt_count < 5
    AND (
      (
        status = 'queued'
        AND (
          claim_token = ''
          OR (claimed_until <> '' AND claimed_until <= ? AND dispatch_started = 0)
        )
        AND (next_retry_at = '' OR next_retry_at <= ?)
      )
      OR (
        status = 'failed'
        AND retry_eligible = 1
        AND (
          claim_token = ''
          OR (claimed_until <> '' AND claimed_until <= ? AND dispatch_started = 0)
        )
        AND (next_retry_at = '' OR next_retry_at <= ?)
      )
    )
  ORDER BY
    CASE WHEN status = 'queued' THEN 0 ELSE 1 END ASC,
    CASE WHEN next_retry_at = '' THEN updated_at ELSE next_retry_at END ASC,
    updated_at ASC
  LIMIT 1
  FOR UPDATE OF notification_deliveries SKIP LOCKED
)
UPDATE notification_deliveries AS d
SET status = 'queued',
    attempt_count = d.attempt_count + 1,
    claim_token = ?,
    claimed_until = ?,
    dispatch_started = 0,
    next_retry_at = '',
    last_error = '',
    updated_at = ?
FROM candidate
WHERE d.id = candidate.id
  AND d.attempt_count < 5
  AND d.status IN ('queued', 'failed')
RETURNING d.*`;

const POSTGRES_CLAIM_BY_ID_SQL = `
UPDATE notification_deliveries
SET status = 'queued',
    attempt_count = attempt_count + 1,
    claim_token = ?,
    claimed_until = ?,
    dispatch_started = 0,
    next_retry_at = '',
    last_error = '',
    updated_at = ?
WHERE id = ?
  AND status = 'queued'
  AND attempt_count < 5
  AND (next_retry_at = '' OR next_retry_at <= ?)
  AND (
    claim_token = ''
    OR (claimed_until <> '' AND claimed_until <= ? AND dispatch_started = 0)
  )
RETURNING *`;

const POSTGRES_RECOVER_STALE_DISPATCHED_SQL = `
WITH candidate AS (
  SELECT id
  FROM notification_deliveries
  WHERE status = 'queued'
    AND dispatch_started = 1
    AND claim_token <> ''
    AND claimed_until <> ''
    AND claimed_until <= ?
  ORDER BY claimed_until ASC
  LIMIT 25
  FOR UPDATE OF notification_deliveries SKIP LOCKED
)
UPDATE notification_deliveries AS d
SET status = 'unconfirmed',
    retry_eligible = 0,
    claim_token = '',
    claimed_until = '',
    dispatch_started = 0,
    next_retry_at = '',
    last_error = ?,
    updated_at = ?
FROM candidate
WHERE d.id = candidate.id
  AND d.status = 'queued'
  AND d.dispatch_started = 1
  AND d.claim_token <> ''
RETURNING d.*`;

const POSTGRES_RECOVER_EXHAUSTED_PREDISPATCH_SQL = `
WITH candidate AS (
  SELECT id
  FROM notification_deliveries
  WHERE status = 'queued'
    AND dispatch_started = 0
    AND attempt_count >= 5
    AND claim_token <> ''
    AND claimed_until <> ''
    AND claimed_until <= ?
  ORDER BY claimed_until ASC
  LIMIT 25
  FOR UPDATE OF notification_deliveries SKIP LOCKED
)
UPDATE notification_deliveries AS d
SET status = 'failed',
    retry_eligible = 0,
    claim_token = '',
    claimed_until = '',
    dispatch_started = 0,
    next_retry_at = '',
    last_error = ?,
    updated_at = ?
FROM candidate
WHERE d.id = candidate.id
  AND d.status = 'queued'
  AND d.dispatch_started = 0
  AND d.attempt_count >= 5
RETURNING d.*`;

const channelCooldownUntil: Record<'email' | 'whatsapp', number> = {
  email: 0,
  whatsapp: 0
};
const setChannelCooldown = (channel: 'email' | 'whatsapp', cooldownMs: number | undefined) => {
  if (typeof cooldownMs !== 'number' || !Number.isFinite(cooldownMs) || cooldownMs <= 0) return;
  let clamped = Math.min(NOTIFICATION_RETRY_MAX_DELAY_MS, cooldownMs);
  if (testDatabaseMode) {
    const overrideBase = Number(environmentValue('VYORA_TEST_NOTIFICATION_RETRY_BASE_MS'));
    const testCap = Number.isFinite(overrideBase) && overrideBase >= 10 && overrideBase <= 60_000 ? overrideBase : 2_000;
    clamped = Math.min(testCap, cooldownMs);
  }
  channelCooldownUntil[channel] = Math.max(channelCooldownUntil[channel], Date.now() + clamped);
};

const DEFAULT_NOTIFICATION_WORKER_START_DELAY_MS = 10_000;
const MAX_NOTIFICATION_WORKER_START_DELAY_MS = 300_000;

const parseBooleanEnvFlag = (raw: string | undefined): boolean => {
  const normalized = String(raw || '').trim().toLowerCase();
  return normalized === 'true' || normalized === '1';
};

const isNotificationWorkerEnabled = (): boolean =>
  parseBooleanEnvFlag(environmentValue('NOTIFICATION_WORKER_ENABLED'));

const getNotificationWorkerStartDelayMs = (): number => {
  const raw = environmentValue('NOTIFICATION_WORKER_START_DELAY_MS').trim();
  if (!raw) return DEFAULT_NOTIFICATION_WORKER_START_DELAY_MS;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0 || !Number.isInteger(parsed)) {
    return DEFAULT_NOTIFICATION_WORKER_START_DELAY_MS;
  }
  return Math.min(MAX_NOTIFICATION_WORKER_START_DELAY_MS, parsed);
};

let notificationWorkerStopping = false;
let notificationStartDelayTimer: ReturnType<typeof setTimeout> | null = null;
let notificationRetryTimer: ReturnType<typeof setInterval> | null = null;
let notificationCycleInFlight: Promise<void> | null = null;
const inFlightNotificationDeliveries = new Set<Promise<void>>();

const trackNotificationWork = (work: Promise<void>): Promise<void> => {
  inFlightNotificationDeliveries.add(work);
  work.finally(() => {
    inFlightNotificationDeliveries.delete(work);
  });
  return work;
};

export const runSerializedNotificationWrite = async <T>(
  work: (tx: DbExecutor) => Promise<T>,
  client: Pick<DbClient, 'transaction'> = database
): Promise<T> => client.transaction((tx) => work(tx));

const recoverStaleNotificationLeases = async () => {
  const nowIso = utcIsoNow();
  const dispatchedNote =
    'Previous delivery attempt expired after external dispatch started; check provider logs before retrying.';
  const exhaustedNote = 'Delivery failed after reaching the maximum attempt limit.';
  if (isPostgres) {
    return runSerializedNotificationWrite(async (tx) => {
      const recoveredDispatched = await tx.all<NotificationDeliveryRow>(
        POSTGRES_RECOVER_STALE_DISPATCHED_SQL,
        nowIso,
        dispatchedNote,
        nowIso
      );
      const recoveredExhausted = await tx.all<NotificationDeliveryRow>(
        POSTGRES_RECOVER_EXHAUSTED_PREDISPATCH_SQL,
        nowIso,
        exhaustedNote,
        nowIso
      );
      return {
        dispatchedCount: recoveredDispatched.length,
        exhaustedCount: recoveredExhausted.length
      };
    });
  }
  const hasStale = await database.get<{ found: number }>(
    `SELECT 1 AS found
     FROM notification_deliveries
     WHERE status = 'queued'
       AND claim_token <> ''
       AND claimed_until <> ''
       AND claimed_until <= ?
       AND (dispatch_started = 1 OR attempt_count >= ?)
     LIMIT 1`,
    nowIso,
    MAX_NOTIFICATION_ATTEMPTS
  );
  if (!hasStale) {
    return { dispatchedCount: 0, exhaustedCount: 0 };
  }
  return runSerializedNotificationWrite(async (tx) => {
    const dispatchedRes = await tx.run(
      `UPDATE notification_deliveries
       SET status = 'unconfirmed',
           retry_eligible = 0,
           claim_token = '',
           claimed_until = '',
           dispatch_started = 0,
           next_retry_at = '',
           last_error = ?,
           updated_at = ?
       WHERE status = 'queued'
         AND dispatch_started = 1
         AND claim_token <> ''
         AND claimed_until <> ''
         AND claimed_until <= ?`,
      dispatchedNote,
      nowIso,
      nowIso
    );
    const exhaustedRes = await tx.run(
      `UPDATE notification_deliveries
       SET status = 'failed',
           retry_eligible = 0,
           claim_token = '',
           claimed_until = '',
           dispatch_started = 0,
           next_retry_at = '',
           last_error = ?,
           updated_at = ?
       WHERE status = 'queued'
         AND dispatch_started = 0
         AND attempt_count >= ?
         AND claim_token <> ''
         AND claimed_until <> ''
         AND claimed_until <= ?`,
      exhaustedNote,
      nowIso,
      MAX_NOTIFICATION_ATTEMPTS,
      nowIso
    );
    return {
      dispatchedCount: dispatchedRes.changes,
      exhaustedCount: exhaustedRes.changes
    };
  });
};

const claimNextNotificationDelivery = async (
  channel: 'email' | 'whatsapp'
): Promise<NotificationDeliveryRow | undefined> => {
  const nowIso = utcIsoNow();
  const claimToken = randomUUID();
  const leaseUntilIso = utcIsoNow(NOTIFICATION_CLAIM_LEASE_MS);
  if (isPostgres) {
    return database.get<NotificationDeliveryRow>(
      POSTGRES_CLAIM_NEXT_DELIVERY_SQL,
      channel,
      nowIso,
      nowIso,
      nowIso,
      nowIso,
      claimToken,
      leaseUntilIso,
      nowIso
    );
  }
  const hasCandidate = await database.get<{ id: string }>(
    `SELECT id
     FROM notification_deliveries
     WHERE channel = ?
       AND attempt_count < ?
       AND (
         (
           status = 'queued'
           AND (
             claim_token = ''
             OR (claimed_until <> '' AND claimed_until <= ? AND dispatch_started = 0)
           )
           AND (next_retry_at = '' OR next_retry_at <= ?)
         )
         OR (
           status = 'failed'
           AND retry_eligible = 1
           AND (
             claim_token = ''
             OR (claimed_until <> '' AND claimed_until <= ? AND dispatch_started = 0)
           )
           AND (next_retry_at = '' OR next_retry_at <= ?)
         )
       )
     LIMIT 1`,
    channel,
    MAX_NOTIFICATION_ATTEMPTS,
    nowIso,
    nowIso,
    nowIso,
    nowIso
  );
  if (!hasCandidate) return undefined;
  return runSerializedNotificationWrite((tx) =>
    tx.get<NotificationDeliveryRow>(
      `UPDATE notification_deliveries
       SET status = 'queued',
           attempt_count = attempt_count + 1,
           claim_token = ?,
           claimed_until = ?,
           dispatch_started = 0,
           next_retry_at = '',
           last_error = '',
           updated_at = ?
       WHERE id = (
         SELECT id
         FROM notification_deliveries
         WHERE channel = ?
           AND attempt_count < ?
           AND (
             (
               status = 'queued'
               AND (
                 claim_token = ''
                 OR (claimed_until <> '' AND claimed_until <= ? AND dispatch_started = 0)
               )
               AND (next_retry_at = '' OR next_retry_at <= ?)
             )
             OR (
               status = 'failed'
               AND retry_eligible = 1
               AND (
                 claim_token = ''
                 OR (claimed_until <> '' AND claimed_until <= ? AND dispatch_started = 0)
               )
               AND (next_retry_at = '' OR next_retry_at <= ?)
             )
           )
         ORDER BY
           CASE WHEN status = 'queued' THEN 0 ELSE 1 END ASC,
           CASE WHEN next_retry_at = '' THEN updated_at ELSE next_retry_at END ASC,
           updated_at ASC
         LIMIT 1
       )
         AND attempt_count < ?
         AND (
           (
             status = 'queued'
             AND (
               claim_token = ''
               OR (claimed_until <> '' AND claimed_until <= ? AND dispatch_started = 0)
             )
             AND (next_retry_at = '' OR next_retry_at <= ?)
           )
           OR (
             status = 'failed'
             AND retry_eligible = 1
             AND (
               claim_token = ''
               OR (claimed_until <> '' AND claimed_until <= ? AND dispatch_started = 0)
             )
             AND (next_retry_at = '' OR next_retry_at <= ?)
           )
         )
       RETURNING *`,
      claimToken,
      leaseUntilIso,
      nowIso,
      channel,
      MAX_NOTIFICATION_ATTEMPTS,
      nowIso,
      nowIso,
      nowIso,
      nowIso,
      MAX_NOTIFICATION_ATTEMPTS,
      nowIso,
      nowIso,
      nowIso,
      nowIso
    )
  );
};

const claimNotificationDeliveryById = async (
  deliveryId: string
): Promise<NotificationDeliveryRow | undefined> => {
  const nowIso = utcIsoNow();
  const claimToken = randomUUID();
  const leaseUntilIso = utcIsoNow(NOTIFICATION_CLAIM_LEASE_MS);
  if (isPostgres) {
    return database.get<NotificationDeliveryRow>(
      POSTGRES_CLAIM_BY_ID_SQL,
      claimToken,
      leaseUntilIso,
      nowIso,
      deliveryId,
      nowIso,
      nowIso
    );
  }
  return runSerializedNotificationWrite((tx) =>
    tx.get<NotificationDeliveryRow>(
      POSTGRES_CLAIM_BY_ID_SQL,
      claimToken,
      leaseUntilIso,
      nowIso,
      deliveryId,
      nowIso,
      nowIso
    )
  );
};

const markDeliveryDispatchStarted = async (deliveryId: string, claimToken: string): Promise<boolean> => {
  const nowIso = utcIsoNow();
  const res = await runSerializedNotificationWrite((tx) =>
    tx.run(
      `UPDATE notification_deliveries
       SET dispatch_started = 1,
           updated_at = ?
       WHERE id = ?
         AND claim_token = ?
         AND status = 'queued'`,
      nowIso,
      deliveryId,
      claimToken
    )
  );
  return res.changes === 1;
};

const finalizeNotificationDelivery = async (
  deliveryId: string,
  claimToken: string,
  outcome: {
    status: 'sent' | 'failed' | 'unconfirmed' | 'not_configured' | 'disabled';
    providerMessageId?: string;
    retryEligible: boolean;
    nextRetryAt: string;
    lastError: string;
  }
): Promise<boolean> => {
  const res = await runSerializedNotificationWrite((tx) =>
    tx.run(
      `UPDATE notification_deliveries
       SET status = ?,
           provider_message_id = ?,
           retry_eligible = ?,
           next_retry_at = ?,
           last_error = ?,
           claim_token = '',
           claimed_until = '',
           dispatch_started = 0,
           updated_at = ?
       WHERE id = ?
         AND claim_token = ?`,
      outcome.status,
      outcome.providerMessageId || '',
      outcome.retryEligible ? 1 : 0,
      outcome.nextRetryAt,
      outcome.lastError,
      utcIsoNow(),
      deliveryId,
      claimToken
    )
  );
  return res.changes === 1;
};

const processClaimedNotificationDelivery = async (row: NotificationDeliveryRow) => {
  const deliveryId = String(row.id);
  const claimToken = String(row.claim_token || '');
  const attemptNumber = Number(row.attempt_count || 1);
  if (!claimToken) return;

  const channel = String(row.channel) as 'email' | 'whatsapp';
  const eventType = String(row.event_type) as NotificationEvent;

  try {
    const settings = await readNotificationSettings();
    const enabled = channel === 'email' ? settings.emailEnabled : settings.whatsappEnabled;
    if (!enabled || !settings.events[eventType]) {
      await finalizeNotificationDelivery(deliveryId, claimToken, {
        status: 'disabled',
        providerMessageId: '',
        retryEligible: false,
        nextRetryAt: '',
        lastError: ''
      });
      return;
    }

    const customer = await database.get<{ name: string; email: string; phone: string; whatsapp_opt_in?: number | null; whatsapp_opt_out_at?: string | null }>(
      'SELECT name,email,phone,whatsapp_opt_in,whatsapp_opt_out_at FROM users WHERE id=?',
      String(row.recipient_user_id)
    );
    if (!customer) {
      await finalizeNotificationDelivery(deliveryId, claimToken, {
        status: 'failed',
        providerMessageId: '',
        retryEligible: false,
        nextRetryAt: '',
        lastError: 'Notification recipient account no longer exists.'
      });
      return;
    }

    const entityType = String(row.entity_type);
    let status = eventType.replaceAll('_', ' ');
    let amount = row.refund_amount === null ? null : Number(row.refund_amount);
    let detailsContext: {
      entityId?: string;
      courierName?: string;
      trackingNumber?: string;
      estimatedDeliveryDate?: string;
      inquirySubject?: string;
      inquiryName?: string;
      customerName?: string;
      customerEmail?: string;
    } = { entityId: String(row.entity_id || ''), customerName: customer.name || '', customerEmail: customer.email || '' };
    let recipientEmailOverride = '';

    if (entityType === 'user') {
      status = 'registered';
    } else if (entityType === 'order' || entityType === 'shipment') {
      const orderRow = await database.get<{ status: string; data_json: string }>(
        'SELECT status, data_json FROM orders WHERE id=?',
        String(row.order_id || row.entity_id)
      );
      let parsedOrder: Partial<Order> = {};
      if (orderRow?.data_json) {
        try { parsedOrder = JSON.parse(orderRow.data_json) as Partial<Order>; } catch { /* ignore */ }
      }
      status = entityType === 'shipment'
        ? String(parsedOrder.shipment?.shipmentStatus || orderRow?.status || status)
        : String(orderRow?.status || status);
      if (amount === null && typeof parsedOrder.total === 'number') amount = parsedOrder.total;
      detailsContext = {
        ...detailsContext,
        courierName: parsedOrder.shipment?.courierName || parsedOrder.courierName,
        trackingNumber: parsedOrder.shipment?.trackingNumber || parsedOrder.trackingNumber,
        estimatedDeliveryDate: parsedOrder.shipment?.estimatedDeliveryDate || parsedOrder.estimatedDeliveryDate
      };
    } else if (entityType === 'inquiry') {
      const inquiryRow = await database.get<{ name: string; email: string; subject: string; status: string }>(
        'SELECT name,email,subject,status FROM contact_inquiries WHERE id=?',
        String(row.entity_id)
      );
      status = String(inquiryRow?.status || 'new');
      recipientEmailOverride = String(inquiryRow?.email || '');
      detailsContext = {
        ...detailsContext,
        inquirySubject: inquiryRow?.subject || '',
        inquiryName: inquiryRow?.name || customer.name || ''
      };
    } else {
      const eventStatusRow = entityType === 'refund'
        ? await database.get<{ status: string; estimated_refund_amount?: number }>('SELECT status FROM refund_records WHERE id=?', String(row.entity_id))
        : await database.get<{ status: string; estimated_refund_amount: number }>('SELECT status,estimated_refund_amount FROM return_requests WHERE id=?', String(row.return_id || row.entity_id));
      status = String(eventStatusRow?.status || status);
      if (amount === null) amount = eventStatusRow?.estimated_refund_amount ?? null;
    }

    let emailRecipient = '';
    let emailSubject = '';
    let emailTitle = '';
    if (channel === 'email') {
      emailRecipient = String((String(row.audience) === 'customer' && recipientEmailOverride) ? recipientEmailOverride : customer.email || '').trim();
      if (!emailRecipient || emailRecipient.endsWith('@phone.vyora.invalid')) {
        throw new NotificationNotConfiguredError('Recipient has no deliverable email address.');
      }
      if (/[\r\n<>]/.test(emailRecipient) || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(emailRecipient)) {
        throw new NotificationNotConfiguredError('Email address contains invalid characters.');
      }
      if (!isEmailProviderConfigured()) {
        throw new NotificationNotConfiguredError('Email delivery provider is not configured.');
      }
      const isDeliveredOrderEvent = (eventType === 'order_status_updated' || eventType === 'shipment_updated') && status === 'delivered';
      const subjectRef = entityType === 'user'
        ? 'Patron Account'
        : entityType === 'inquiry'
          ? (detailsContext.inquirySubject || `Inquiry ${row.entity_id}`)
          : row.order_id
            ? `Order ${row.order_id}`
            : String(row.entity_id || 'Update');
      emailTitle = eventType === 'account_welcome'
        ? 'Welcome to VYORA'
        : isDeliveredOrderEvent
          ? 'Order Delivered'
          : notificationEventCopy[eventType].title;
      emailSubject = eventType === 'account_welcome'
        ? 'VYORA · Welcome to VYORA'
        : `VYORA · ${emailTitle} · ${subjectRef}`;
    } else {
      if (String(row.audience) === 'customer' && Number(customer.whatsapp_opt_in || 0) === 0) {
        const optedOutReason = customer.whatsapp_opt_out_at
          ? 'Customer opted out of WhatsApp notifications.'
          : 'Customer has not opted in to WhatsApp notifications.';
        await finalizeNotificationDelivery(deliveryId, claimToken, {
          status: 'disabled',
          providerMessageId: '',
          retryEligible: false,
          nextRetryAt: '',
          lastError: optedOutReason
        });
        return;
      }
      const templateEnv = notificationTemplateEnvironment[eventType];
      if (!templateEnv) {
        throw new NotificationNotConfiguredError(`Event ${eventType} does not use a WhatsApp template.`);
      }
      const normalizedPhone = normalizeWhatsAppRecipientPhone(
        String(customer.phone || ''),
        environmentValue('WHATSAPP_DEFAULT_COUNTRY_CODE')
      );
      if (!normalizedPhone.ok) {
        if (normalizedPhone.reason === 'missing_country_code') {
          throw new NotificationNotConfiguredError(
            'Recipient phone is missing a country code. Save an international number or configure WHATSAPP_DEFAULT_COUNTRY_CODE.'
          );
        }
        throw new NotificationNotConfiguredError('Recipient phone is not a valid international WhatsApp number.');
      }
      const token = environmentValue('WHATSAPP_ACCESS_TOKEN');
      const phoneNumberId = environmentValue('WHATSAPP_PHONE_NUMBER_ID');
      const version = environmentValue('WHATSAPP_API_VERSION');
      const templateName = environmentValue(templateEnv);
      if (testDatabaseMode && !whatsappMockUrl) {
        throw new NotificationNotConfiguredError('Test mode permits a local WhatsApp mock only.');
      }
      if (!whatsappMockUrl && (!token || !phoneNumberId || !version || !templateName)) {
        throw new NotificationNotConfiguredError('WhatsApp Cloud API or approved event template is not configured.');
      }
      if (!whatsappMockUrl && !isValidWhatsAppApiVersion(version)) {
        throw new NotificationNotConfiguredError('WHATSAPP_API_VERSION is invalid. Expected format like v21.0.');
      }
      if (!whatsappMockUrl && !isValidWhatsAppPhoneNumberId(phoneNumberId)) {
        throw new NotificationNotConfiguredError('WHATSAPP_PHONE_NUMBER_ID is invalid. Expected a numeric Meta Phone Number ID.');
      }
    }

    const details = notificationDetails(
      eventType,
      String(row.order_id || ''),
      String(row.return_id || ''),
      entityType === 'refund' ? String(row.entity_id) : '',
      amount,
      status,
      detailsContext
    );

    const templateContext: WhatsAppTemplateContext = {
      orderId: String(row.order_id || ''),
      returnId: String(row.return_id || ''),
      refundId: entityType === 'refund' ? String(row.entity_id) : '',
      entityId: String(row.entity_id || ''),
      amount,
      status,
      courierName: detailsContext.courierName,
      trackingNumber: detailsContext.trackingNumber,
      estimatedDeliveryDate: detailsContext.estimatedDeliveryDate,
      inquirySubject: detailsContext.inquirySubject,
      inquiryName: detailsContext.inquiryName
    };

    const dispatchMarked = await markDeliveryDispatchStarted(deliveryId, claimToken);
    if (!dispatchMarked) return;

    const providerResult =
      channel === 'email'
        ? await deliverOutboundEmail(
            emailRecipient,
            emailSubject,
            `${customer.name || 'VYORA customer'},\n\n${details}\n\nVYORA Customer Care`,
            deliveryId,
            { heading: emailTitle }
          )
        : await deliverWhatsAppTemplate(String(customer.phone || ''), eventType, templateContext);

    await finalizeNotificationDelivery(deliveryId, claimToken, {
      status: 'sent',
      providerMessageId: providerResult.messageId,
      retryEligible: false,
      nextRetryAt: '',
      lastError: ''
    });
  } catch (error) {
    const message = redactNotificationError(error);
    const unconfigured =
      error instanceof NotificationNotConfiguredError ||
      /not configured|no deliverable email|not a valid international|does not use a WhatsApp template/i.test(message);
    if (unconfigured) {
      await finalizeNotificationDelivery(deliveryId, claimToken, {
        status: 'not_configured',
        providerMessageId: '',
        retryEligible: false,
        nextRetryAt: '',
        lastError: message
      });
      return;
    }

    if (error instanceof NotificationDeliveryUnconfirmed) {
      await finalizeNotificationDelivery(deliveryId, claimToken, {
        status: 'unconfirmed',
        providerMessageId: '',
        retryEligible: false,
        nextRetryAt: '',
        lastError: message
      });
      console.warn('[notifications] Delivery outcome is unconfirmed', { deliveryId, channel, attemptCount: attemptNumber });
      return;
    }

    if (error instanceof TransientNotificationError) {
      setChannelCooldown(channel, error.cooldownMs ?? error.retryAfterMs);
      let suppressManualAutoRetry = false;
      if (Number(row.retry_eligible || 0) === 0) {
        const manualRetryAudits = await database.all<{ metadata_json: string }>(
          `SELECT metadata_json
           FROM audit_logs
           WHERE action = 'notification.delivery_retried'
             AND target_entity = 'notification_delivery'
             AND target_id = ?`,
          deliveryId
        );
        if (manualRetryAudits.length > 0) {
          let matchedForAttempt: boolean | null = null;
          let hasLegacyAuditWithoutAttempt = false;
          for (const entry of manualRetryAudits) {
            try {
              const parsed = JSON.parse(entry.metadata_json || '{}') as Record<string, unknown>;
              if (typeof parsed.attemptCountBefore === 'number') {
                if (parsed.attemptCountBefore === attemptNumber - 1) {
                  matchedForAttempt = parsed.singleAttemptOnly !== false;
                }
              } else if (parsed.singleAttemptOnly !== false) {
                hasLegacyAuditWithoutAttempt = true;
              }
            } catch {
              hasLegacyAuditWithoutAttempt = true;
            }
          }
          if (matchedForAttempt !== null) {
            suppressManualAutoRetry = matchedForAttempt;
          } else if (attemptNumber >= 2 && hasLegacyAuditWithoutAttempt) {
            suppressManualAutoRetry = true;
          }
        }
      }
      const canRetry = !suppressManualAutoRetry && attemptNumber < MAX_NOTIFICATION_ATTEMPTS;
      const nextRetryAt = canRetry ? computeNextRetryAtIso(attemptNumber, error.retryAfterMs) : '';
      await finalizeNotificationDelivery(deliveryId, claimToken, {
        status: 'failed',
        providerMessageId: '',
        retryEligible: canRetry,
        nextRetryAt,
        lastError: message
      });
      console.warn('[notifications] Delivery encountered transient failure', {
        deliveryId,
        channel,
        attemptCount: attemptNumber,
        retryEligible: canRetry
      });
      return;
    }

    await finalizeNotificationDelivery(deliveryId, claimToken, {
      status: 'failed',
      providerMessageId: '',
      retryEligible: false,
      nextRetryAt: '',
      lastError: message
    });
    console.warn('[notifications] Delivery permanently failed', { deliveryId, channel, attemptCount: attemptNumber });
  }
};

const notificationAsyncContext = new AsyncResource('vyora.notification');
const scheduleNotificationDelivery = (deliveryId: string, options?: { manual?: boolean }) => {
  const manual = options?.manual === true;
  if (notificationWorkerStopping) return;
  if (!manual && !isNotificationWorkerEnabled()) return;
  setImmediate(() => {
    if (notificationWorkerStopping) return;
    if (!manual && !isNotificationWorkerEnabled()) return;
    notificationAsyncContext.runInAsyncScope(() => {
      const work = trackNotificationWork(
        (async () => {
          const claimed = await claimNotificationDeliveryById(deliveryId);
          if (claimed) {
            await processClaimedNotificationDelivery(claimed);
          }
        })().catch((error) => {
          console.warn('[notifications] Async delivery skipped:', redactNotificationError(error));
        })
      );
      void work;
    });
  });
};

const runNotificationRetryCycle = async () => {
  if (!isNotificationWorkerEnabled() || notificationWorkerStopping) {
    return undefined;
  }
  if (notificationCycleInFlight) {
    return notificationCycleInFlight;
  }
  const cycle = trackNotificationWork(
    (async () => {
      try {
        await recoverStaleNotificationLeases();
        for (const channel of ['email', 'whatsapp'] as const) {
          if (!isNotificationWorkerEnabled() || notificationWorkerStopping) break;
          if (Date.now() < channelCooldownUntil[channel]) continue;
          for (let processed = 0; processed < 10; processed += 1) {
            if (!isNotificationWorkerEnabled() || notificationWorkerStopping || Date.now() < channelCooldownUntil[channel]) break;
            const claimed = await claimNextNotificationDelivery(channel);
            if (!claimed) break;
            await processClaimedNotificationDelivery(claimed);
          }
        }
      } catch (error) {
        console.warn('[notifications] Retry worker tick failed:', redactNotificationError(error));
      } finally {
        notificationCycleInFlight = null;
      }
    })()
  );
  notificationCycleInFlight = cycle;
  return cycle;
};

const startNotificationRetryWorker = () => {
  if (!isNotificationWorkerEnabled()) {
    console.log('[notifications] Background retry worker disabled (NOTIFICATION_WORKER_ENABLED=false)');
    return;
  }
  if (notificationWorkerStopping || notificationStartDelayTimer || notificationRetryTimer) return;
  const startDelayMs = getNotificationWorkerStartDelayMs();
  const pollOverride = testDatabaseMode ? Number(environmentValue('VYORA_TEST_NOTIFICATION_POLL_MS')) : NaN;
  const pollMs = Number.isFinite(pollOverride) && pollOverride >= 25 && pollOverride <= 60_000 ? pollOverride : 15_000;
  console.log(`[notifications] Background retry worker enabled (startDelayMs=${startDelayMs}, pollMs=${pollMs})`);
  notificationStartDelayTimer = setTimeout(() => {
    notificationStartDelayTimer = null;
    if (notificationWorkerStopping || !isNotificationWorkerEnabled() || notificationRetryTimer) return;
    void runNotificationRetryCycle();
    notificationRetryTimer = setInterval(() => {
      if (notificationWorkerStopping || !isNotificationWorkerEnabled()) return;
      void runNotificationRetryCycle();
    }, pollMs);
    notificationRetryTimer.unref();
  }, startDelayMs);
  notificationStartDelayTimer.unref();
};

const NOTIFICATION_WORKER_DRAIN_TIMEOUT_MS = 4_000;
const SHUTDOWN_FORCE_EXIT_TIMEOUT_MS = NOTIFICATION_WORKER_DRAIN_TIMEOUT_MS + 2_000;

const stopNotificationRetryWorker = async () => {
  notificationWorkerStopping = true;
  if (notificationStartDelayTimer) {
    clearTimeout(notificationStartDelayTimer);
    notificationStartDelayTimer = null;
  }
  if (notificationRetryTimer) {
    clearInterval(notificationRetryTimer);
    notificationRetryTimer = null;
  }
  const active = [...inFlightNotificationDeliveries];
  if (active.length > 0) {
    let drainTimer: ReturnType<typeof setTimeout> | null = null;
    try {
      await Promise.race([
        Promise.allSettled(active),
        new Promise<void>((resolve) => {
          drainTimer = setTimeout(resolve, NOTIFICATION_WORKER_DRAIN_TIMEOUT_MS);
          drainTimer.unref();
        })
      ]);
    } finally {
      if (drainTimer) {
        clearTimeout(drainTimer);
      }
    }
  }
};

const enqueueNotificationEvent = async (
  eventKey: string,
  eventType: NotificationEvent,
  entityType: 'user' | 'return' | 'refund' | 'order' | 'shipment' | 'inquiry',
  entityId: string,
  orderId: string,
  returnId: string,
  amount: number | null,
  overrideCustomerUserId?: string
) => {
  const settings = await readNotificationSettings();
  const audience = eventType.startsWith('admin_') ? 'admin' : 'customer';
  const recipients: Array<{ id: string; phone?: string; whatsappOptIn?: boolean }> = audience === 'customer'
    ? (overrideCustomerUserId
        ? await database.all<{ id: string; phone: string; whatsapp_opt_in?: number | null }>('SELECT id,phone,whatsapp_opt_in FROM users WHERE id=?', overrideCustomerUserId)
        : (entityType === 'order' || entityType === 'shipment')
          ? await database.all<{ id: string; phone: string; whatsapp_opt_in?: number | null }>('SELECT id,phone,whatsapp_opt_in FROM users WHERE id=(SELECT user_id FROM orders WHERE id=? LIMIT 1)', orderId || entityId)
          : await database.all<{ id: string; phone: string; whatsapp_opt_in?: number | null }>(
              'SELECT id,phone,whatsapp_opt_in FROM users WHERE id=(SELECT user_id FROM return_requests WHERE id=? UNION SELECT user_id FROM refund_records WHERE id=? LIMIT 1)',
              entityId,
              entityId
            )).map((row) => ({ id: row.id, phone: row.phone, whatsappOptIn: Number(row.whatsapp_opt_in || 0) !== 0 }))
    : (await database.all<{ id: string; role: string | null; staff_role: string | null; permissions_json: string | null; phone: string | null }>(
        `SELECT id,role,staff_role,permissions_json,phone FROM users WHERE ${sqlAdminRolePredicate} AND COALESCE(is_active,1)=1`
      ))
      .filter((admin) => {
        const role = normalizeStaffRole(admin.staff_role, admin.role);
        let permissions: CmsPermission[] = [];
        try {
          const parsed = JSON.parse(admin.permissions_json || '[]');
          if (Array.isArray(parsed)) permissions = parsed as CmsPermission[];
        } catch { /* fallback to role defaults below */ }
        const effective = effectiveStaffPermissions({ role: 'admin', staffRole: role, permissions });
        const requiredPermission: CmsPermission = eventType.includes('refund') || eventType.includes('reconciliation')
          ? 'manage_refunds'
          : eventType === 'admin_new_order'
            ? 'manage_orders'
            : eventType === 'admin_new_inquiry'
              ? 'manage_contact'
              : 'manage_returns';
        return effective.includes(requiredPermission);
      })
      .map((admin) => ({ id: admin.id, phone: admin.phone || '' }));
  const supportsWhatsApp = Boolean(notificationTemplateEnvironment[eventType]);
  const defaultCountryCode = environmentValue('WHATSAPP_DEFAULT_COUNTRY_CODE');
  const pendingEntries: Array<{ id: string; recipientId: string; channel: 'email' | 'whatsapp'; status: string; nowIso: string }> = [];
  for (const recipient of recipients) {
    const normalizedAdminPhone = audience === 'admin'
      ? normalizeWhatsAppRecipientPhone(recipient.phone || '', defaultCountryCode)
      : { ok: false as const, reason: 'empty' as const, digits: '' as const };
    const recipientChannels: Array<'email' | 'whatsapp'> = audience === 'customer'
      ? (settings.whatsappEnabled && supportsWhatsApp && recipient.whatsappOptIn ? ['email', 'whatsapp'] : ['email'])
      : (settings.whatsappEnabled && supportsWhatsApp && normalizedAdminPhone.ok ? ['email', 'whatsapp'] : ['email']);
    for (const channel of recipientChannels) {
      const status = !settings.events[eventType] ? 'disabled' : channel === 'email' ? settings.emailEnabled ? 'queued' : 'disabled' : settings.whatsappEnabled ? 'queued' : 'disabled';
      pendingEntries.push({
        id: randomUUID(),
        recipientId: recipient.id,
        channel,
        status,
        nowIso: new Date().toISOString()
      });
    }
  }
  if (pendingEntries.length === 0) return;
  const queuedDeliveryIds: string[] = [];
  await runSerializedNotificationWrite(async (tx) => {
    for (const entry of pendingEntries) {
      const result = await tx.run(
        `INSERT INTO notification_deliveries(id,event_key,event_type,entity_type,entity_id,order_id,return_id,refund_amount,recipient_user_id,audience,channel,status,created_at,updated_at)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
         ON CONFLICT (event_key, recipient_user_id, channel) DO NOTHING`,
        entry.id, eventKey, eventType, entityType, entityId, orderId, returnId, amount, entry.recipientId, audience, entry.channel, entry.status, entry.nowIso, entry.nowIso
      );
      if (result.changes && entry.status === 'queued') {
        queuedDeliveryIds.push(entry.id);
      }
    }
  });
  for (const deliveryId of queuedDeliveryIds) {
    scheduleNotificationDelivery(deliveryId);
  }
};

app.get('/api/admin/notification-settings', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'manage_notifications');
  const smtpConfigured = isSmtpConfigured();
  const resendConfigured = isResendConfigured();
  const brevoConfigured = isBrevoConfigured();
  const emailProvider = getActiveEmailProvider();
  const emailConfigured = emailProvider !== 'none';
  const resendTestingMode = emailProvider === 'resend' && isResendTestingModeActive();
  const rawWhatsAppApiVersion = environmentValue('WHATSAPP_API_VERSION');
  const rawWhatsAppPhoneNumberId = environmentValue('WHATSAPP_PHONE_NUMBER_ID');
  const whatsappApiVersionValid = testDatabaseMode
    ? Boolean(whatsappMockUrl || isValidWhatsAppApiVersion(rawWhatsAppApiVersion))
    : isValidWhatsAppApiVersion(rawWhatsAppApiVersion);
  const whatsappPhoneNumberIdValid = testDatabaseMode
    ? Boolean(whatsappMockUrl || isValidWhatsAppPhoneNumberId(rawWhatsAppPhoneNumberId))
    : isValidWhatsAppPhoneNumberId(rawWhatsAppPhoneNumberId);
  const whatsappDefaultCountryCode = normalizeDefaultCountryCode(environmentValue('WHATSAPP_DEFAULT_COUNTRY_CODE'));
  const whatsappConfigured = Boolean(
    testDatabaseMode
      ? whatsappMockUrl
      : environmentValue('WHATSAPP_ACCESS_TOKEN') && whatsappPhoneNumberIdValid && whatsappApiVersionValid
  );
  const whatsappWebhookConfigured = Boolean(environmentValue('WHATSAPP_WEBHOOK_VERIFY_TOKEN') && environmentValue('WHATSAPP_APP_SECRET'));
  const whatsappTemplateLanguage = environmentValue('WHATSAPP_TEMPLATE_LANGUAGE') || 'en';
  const templateStatus = Object.fromEntries(Object.entries(notificationTemplateEnvironment).map(([event, env]) => [event, Boolean(testDatabaseMode ? whatsappMockUrl : env ? environmentValue(env) : false)]));
  const templateContracts = Object.fromEntries(
    Object.values(WHATSAPP_TEMPLATE_CONTRACTS).map((contract) => [
      contract.event,
      {
        envVar: contract.envVar,
        audience: contract.audience,
        placeholderCount: contract.placeholderCount,
        configured: Boolean(testDatabaseMode ? whatsappMockUrl : environmentValue(contract.envVar))
      }
    ])
  );
  const consentRow = await database.get<{ opted_in_count: number | string; opted_out_count: number | string; not_opted_in_count: number | string }>(
    `SELECT
       SUM(CASE WHEN COALESCE(whatsapp_opt_in, 0) <> 0 THEN 1 ELSE 0 END) AS opted_in_count,
       SUM(CASE WHEN COALESCE(whatsapp_opt_in, 0) = 0 AND whatsapp_opt_out_at IS NOT NULL AND whatsapp_opt_out_at <> '' THEN 1 ELSE 0 END) AS opted_out_count,
       SUM(CASE WHEN COALESCE(whatsapp_opt_in, 0) = 0 AND (whatsapp_opt_out_at IS NULL OR whatsapp_opt_out_at = '') THEN 1 ELSE 0 END) AS not_opted_in_count
     FROM users
     WHERE role = 'customer'`
  );
  res.json({
    settings: await readNotificationSettings(),
    providers: {
      emailConfigured,
      emailProvider,
      smtpConfigured,
      smtpSecure: testDatabaseMode ? Boolean(emailCaptureUrl) : smtpSecureSetting(),
      resendConfigured,
      resendTestingMode,
      brevoConfigured,
      whatsappConfigured,
      whatsappWebhookConfigured,
      whatsappWebhookPath: '/api/webhooks/whatsapp',
      whatsappApiVersionValid,
      whatsappPhoneNumberIdValid,
      whatsappDefaultCountryCode,
      whatsappTemplateLanguage,
      whatsappTemplates: templateStatus,
      whatsappTemplateContracts: templateContracts,
      whatsappConsentSummary: {
        optedInCount: Number(consentRow?.opted_in_count || 0),
        optedOutCount: Number(consentRow?.opted_out_count || 0),
        notOptedInCount: Number(consentRow?.not_opted_in_count || 0)
      }
    }
  });
}));
app.post('/api/admin/notification-test', requireAuth, (req: AuthenticatedRequest, res: Response, next: NextFunction) => notificationTestRateLimit(req, res, next), asyncRoute(async (req: AuthenticatedRequest, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'manage_notifications');
  const channel = req.body?.channel === 'email' ? 'email' : req.body?.channel === 'whatsapp' ? 'whatsapp' : '';
  const mode = req.body?.mode === 'verify' ? 'verify' : req.body?.mode === 'send' ? 'send' : '';
  if (!channel || !mode) fail(400, 'Specify a valid channel (email or whatsapp) and mode (verify or send).');

  if (mode === 'verify') {
    const result = channel === 'email' ? await verifyEmailProviderConnection() : await verifyWhatsAppConnection();
    const { mode: providerMode, ...verifyDetails } = result;
    await recordAdminActivity(req, 'notification.provider_verified', 'notification_settings', channel, { ok: result.ok, configured: result.configured, providerMode });
    return res.status(result.ok ? 200 : result.configured ? 502 : 503).json({
      channel,
      mode,
      providerMode,
      ...verifyDetails,
      ...(result.ok ? {} : { error: result.message })
    });
  }

  if (channel === 'email') {
    const recipient = typeof req.body?.recipient === 'string' ? req.body.recipient.trim().toLowerCase() : '';
    if (!recipient || recipient.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient) || /[\r\n<>]/.test(recipient) || recipient.endsWith('@phone.vyora.invalid')) {
      fail(400, 'Enter a valid deliverable email address for the test send.');
    }
    const activeProvider = getActiveEmailProvider();
    if (activeProvider === 'none') {
      return res.status(503).json({ ok: false, configured: false, channel, mode, error: 'Email delivery is not configured on this server.' });
    }
    try {
      const testId = `test-email-${randomUUID()}`;
      const channelLabel = activeProvider === 'resend'
        ? (isResendTestingModeActive() ? 'Email (Resend Free Testing Mode)' : 'Email (Resend HTTPS API)')
        : activeProvider === 'brevo'
          ? 'Email (Brevo HTTPS API)'
          : 'Email (SMTP TLS)';
      const textBody = [
        'This is an administrator connectivity test from VYORA.',
        `Channel: ${channelLabel}`,
        `Triggered by: ${req.user!.name || req.user!.email || 'Administrator'}`,
        `Timestamp: ${new Date().toISOString()}`,
        'Status: Provider test accepted'
      ].join('\n');
      const sent = await deliverOutboundEmail(recipient, 'VYORA · Email Connectivity Test', textBody, testId, { heading: 'Email Connectivity Verified' });
      await recordAdminActivity(req, 'notification.test_sent', 'notification_settings', 'email', { status: 'sent', provider: activeProvider });
      return res.json({
        ok: true,
        configured: true,
        channel,
        mode,
        provider: activeProvider,
        messageId: sent.messageId,
        message: activeProvider === 'resend'
          ? (isResendTestingModeActive()
              ? 'Test email accepted by Resend (free testing mode — owner email only).'
              : 'Test email accepted by Resend HTTPS API.')
          : activeProvider === 'brevo'
            ? 'Test email accepted by Brevo HTTPS API.'
            : 'Test email accepted by the SMTP provider.'
      });
    } catch (error) {
      const message = redactNotificationError(error);
      await recordAdminActivity(req, 'notification.test_sent', 'notification_settings', 'email', { status: 'failed', provider: activeProvider });
      return res.status(502).json({ ok: false, configured: true, channel, mode, provider: activeProvider, error: message });
    }
  }

  const rawRecipientPhone = typeof req.body?.recipient === 'string' ? req.body.recipient : '';
  const normalizedTestPhone = normalizeWhatsAppRecipientPhone(
    rawRecipientPhone,
    environmentValue('WHATSAPP_DEFAULT_COUNTRY_CODE')
  );
  if (!normalizedTestPhone.ok) {
    if (normalizedTestPhone.reason === 'missing_country_code') {
      fail(400, 'Include an international country code (e.g. +919876543210) or configure WHATSAPP_DEFAULT_COUNTRY_CODE.');
    }
    fail(400, 'Enter a valid international WhatsApp phone number (10 to 15 digits with country code).');
  }
  const eventTypeInput = typeof req.body?.eventType === 'string' ? req.body.eventType : 'order_confirmed';
  if (!notificationEventSet.has(eventTypeInput) || !notificationTemplateEnvironment[eventTypeInput as NotificationEvent]) {
    fail(400, 'Select a supported WhatsApp template event for the test send.');
  }
  const eventType = eventTypeInput as NotificationEvent;
  const testContext: WhatsAppTemplateContext = {
    orderId: 'VYO-TEST-1001',
    returnId: 'RET-TEST-1001',
    refundId: 'REF-TEST-1001',
    entityId: 'VYO-TEST-1001',
    amount: 4950,
    status: 'confirmed',
    courierName: 'VYORA Courier Partner',
    trackingNumber: 'AWB-TEST-1001',
    estimatedDeliveryDate: 'To be confirmed',
    inquirySubject: 'Connectivity verification',
    inquiryName: req.user!.name || 'VYORA Admin'
  };
  try {
    const sent = await deliverWhatsAppTemplate(normalizedTestPhone.digits, eventType, testContext);
    await recordAdminActivity(req, 'notification.test_sent', 'notification_settings', 'whatsapp', { status: 'sent', eventType });
    return res.json({ ok: true, configured: true, channel, mode, messageId: sent.messageId, message: 'Test WhatsApp template message accepted by provider.' });
  } catch (error) {
    const message = redactNotificationError(error);
    const unconfigured = /not configured|invalid|missing a country code/i.test(message);
    await recordAdminActivity(req, 'notification.test_sent', 'notification_settings', 'whatsapp', { status: 'failed', eventType });
    return res.status(unconfigured ? 503 : 502).json({ ok: false, configured: !unconfigured, channel, mode, error: message });
  }
}));
app.put('/api/admin/notification-settings', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'manage_notifications');
  const input = req.body?.settings;
  if (!input || typeof input !== 'object' || Array.isArray(input) || typeof input.emailEnabled !== 'boolean' || typeof input.whatsappEnabled !== 'boolean' || !input.events || typeof input.events !== 'object' || Array.isArray(input.events)) fail(400, 'Provide valid notification channel settings.');
  const current = await readNotificationSettings();
  const keys = Object.keys(input.events);
  if (keys.some((key) => !notificationEventSet.has(key) || typeof input.events[key] !== 'boolean')) fail(400, 'Provide a true or false value for every supported notification event.');
  const mergedEvents = { ...current.events, ...(input.events as Partial<Record<NotificationEvent, boolean>>) } as Record<NotificationEvent, boolean>;
  const settings: NotificationSettings = { emailEnabled: input.emailEnabled, whatsappEnabled: input.whatsappEnabled, events: mergedEvents };
  const now = new Date().toISOString();
  await runSerializedNotificationWrite((tx) =>
    tx.run(
      `INSERT INTO notification_channel_settings(id,settings_json,updated_by,updated_at) VALUES('global',?,?,?)
       ON CONFLICT(id) DO UPDATE SET settings_json=excluded.settings_json,updated_by=excluded.updated_by,updated_at=excluded.updated_at`,
      JSON.stringify(settings), req.user!.id, now
    )
  );
  await recordAdminActivity(req, 'notification.channels_updated', 'notification_settings', 'global', { emailEnabled: settings.emailEnabled, whatsappEnabled: settings.whatsappEnabled });
  res.json({ settings, updatedAt: now });
}));
const maskNotificationEmail = (rawEmail: string) => {
  const email = rawEmail.trim();
  const atIndex = email.indexOf('@');
  if (atIndex <= 0) return '';
  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex);
  const prefix = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${prefix}***${domain}`;
};

const maskNotificationPhone = (rawPhone: string) => {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length <= 4) return '****';
  if (digits.length <= 6) return `****${digits.slice(-2)}`;
  return `${'*'.repeat(digits.length - 4)}${digits.slice(-4)}`;
};

const formatMaskedNotificationRecipient = (row: Record<string, unknown>) => {
  if (row.audience === 'admin') return 'Admin';
  const rawEmail = String(row.email || '').trim();
  const deliverableEmail = rawEmail && !rawEmail.endsWith('@phone.vyora.invalid') ? rawEmail : '';
  const rawPhone = String(row.phone || '').trim();
  if (row.channel === 'whatsapp') {
    if (rawPhone) return maskNotificationPhone(rawPhone);
    if (deliverableEmail) return maskNotificationEmail(deliverableEmail);
    return 'Customer';
  }
  if (deliverableEmail) return maskNotificationEmail(deliverableEmail);
  if (rawPhone) return maskNotificationPhone(rawPhone);
  return 'Customer';
};

app.get('/api/admin/notification-deliveries', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'manage_notifications');
  const requestedLimit = Number(req.query.limit || 100);
  const limit = Number.isInteger(requestedLimit) ? Math.min(200, Math.max(1, requestedLimit)) : 100;
  const rows = await database.all<Record<string, unknown>>(
    "SELECT d.*,COALESCE(NULLIF(ci.email,''),u.email) AS email,u.phone FROM notification_deliveries d JOIN users u ON u.id=d.recipient_user_id LEFT JOIN contact_inquiries ci ON d.entity_type='inquiry' AND ci.id=d.entity_id ORDER BY d.created_at DESC LIMIT ?",
    limit
  );
  res.json({
    deliveries: rows.map((row) => ({
      id: row.id,
      eventKey: row.event_key,
      eventType: row.event_type,
      entityType: row.entity_type,
      entityId: row.entity_id,
      orderId: row.order_id,
      returnId: row.return_id,
      refundAmount: row.refund_amount === null ? null : Number(row.refund_amount),
      audience: row.audience,
      recipient: formatMaskedNotificationRecipient(row),
      channel: row.channel,
      status: row.status,
      providerMessageId: row.provider_message_id || '',
      attemptCount: Number(row.attempt_count),
      retryEligible: Boolean(Number(row.retry_eligible || 0)),
      nextRetryAt: String(row.next_retry_at || ''),
      lastError: row.last_error || '',
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }))
  });
}));
app.post('/api/admin/notification-deliveries/:deliveryId/retry', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'manage_notifications');
  const deliveryId = req.params.deliveryId;

  await runSerializedNotificationWrite(async (tx) => {
    const nowIso = utcIsoNow();
    const selectDeliverySql = isPostgres
      ? 'SELECT status,attempt_count,retry_eligible,claim_token,claimed_until FROM notification_deliveries WHERE id=? FOR UPDATE'
      : 'SELECT status,attempt_count,retry_eligible,claim_token,claimed_until FROM notification_deliveries WHERE id=?';
    const row = await tx.get<{
      status: string;
      attempt_count: number;
      retry_eligible: number;
      claim_token: string;
      claimed_until: string;
    }>(selectDeliverySql, deliveryId);
    if (!row) return fail(404, 'Notification delivery not found.');
    if (Boolean(row.claim_token) && String(row.claimed_until || '') > nowIso) {
      return fail(409, 'This notification is currently being processed by a worker.');
    }
    if (row.status === 'unconfirmed') {
      return fail(409, 'Delivery outcome is unconfirmed; check provider logs before manually overriding.');
    }
    if (row.status === 'not_configured') {
      return fail(409, 'Configure the notification channel or recipient before retrying.');
    }
    if (row.status === 'disabled') {
      return fail(409, 'Notification delivery is disabled by settings.');
    }
    if (row.status !== 'failed' || Number(row.attempt_count) >= MAX_NOTIFICATION_ATTEMPTS) {
      return fail(409, 'Only failed notifications with fewer than five attempts can be retried.');
    }

    const updated = await tx.run(
      `UPDATE notification_deliveries
       SET status = 'queued',
           next_retry_at = '',
           claim_token = '',
           claimed_until = '',
           dispatch_started = 0,
           last_error = '',
           updated_at = ?
       WHERE id = ?
         AND status = 'failed'
         AND attempt_count < ?
         AND (claim_token = '' OR claimed_until = '' OR claimed_until <= ?)`,
      nowIso,
      deliveryId,
      MAX_NOTIFICATION_ATTEMPTS,
      nowIso
    );
    if (updated.changes !== 1) {
      fail(409, 'This notification is already queued or is no longer eligible for retry.');
    }

    const retryEligibleBefore = Boolean(Number(row.retry_eligible || 0));
    const audited = await recordAdminActivity(
      req,
      'notification.delivery_retried',
      'notification_delivery',
      deliveryId,
      {
        retryEligibleBefore,
        attemptCountBefore: Number(row.attempt_count),
        singleAttemptOnly: !retryEligibleBefore,
        queuedAt: nowIso
      },
      tx
    );
    if (!audited) {
      fail(403, 'Administrator access is required');
    }
  });

  scheduleNotificationDelivery(deliveryId, { manual: true });
  res.status(202).json({ queued: true });
}));

app.get('/api/webhooks/whatsapp', (req, res, next) => whatsappWebhookRateLimit(req, res, next), (req, res) => {
  const verifyToken = environmentValue('WHATSAPP_WEBHOOK_VERIFY_TOKEN');
  const challenge = typeof req.query['hub.challenge'] === 'string' ? req.query['hub.challenge'] : '';
  if (
    req.query['hub.mode'] !== 'subscribe' ||
    !challenge ||
    !verifyWebhookVerifyToken(req.query['hub.verify_token'], verifyToken)
  ) {
    return res.sendStatus(403);
  }
  res.type('text/plain').send(challenge);
});
app.post('/api/webhooks/whatsapp', (req, res, next) => whatsappWebhookRateLimit(req, res, next), asyncRoute(async (req, res) => {
  const appSecret = environmentValue('WHATSAPP_APP_SECRET');
  const signature = req.header('x-hub-signature-256') || '';
  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
  if (!verifyWebhookSignature(rawBody, signature, appSecret)) return res.sendStatus(401);
  const statuses = Array.isArray(req.body?.entry) ? req.body.entry.flatMap((entry: any) => entry?.changes || []).flatMap((change: any) => change?.value?.statuses || []) : [];
  const updates: Array<{ providerStatus: string; error: string; id: string }> = [];
  for (const status of statuses) {
    const providerStatus = String(status?.status || '');
    if (!['sent', 'delivered', 'read', 'failed'].includes(providerStatus) || typeof status?.id !== 'string') continue;
    const error = providerStatus === 'failed' ? redactNotificationError(String(status?.errors?.[0]?.title || 'WhatsApp delivery failed')).slice(0, 300) : '';
    updates.push({ providerStatus, error, id: status.id });
  }
  const optOuts = extractInboundWhatsAppOptOuts(req.body);
  const defaultCountryCode = environmentValue('WHATSAPP_DEFAULT_COUNTRY_CODE');
  let optedOutUsers = 0;
  if (updates.length > 0 || optOuts.length > 0) {
    await runSerializedNotificationWrite(async (tx) => {
      const now = new Date().toISOString();
      for (const entry of updates) {
        if (entry.providerStatus === 'read') {
          await tx.run(
            `UPDATE notification_deliveries
             SET status='read', last_error='', updated_at=?
             WHERE provider_message_id=? AND channel='whatsapp' AND status IN ('sent','delivered')`,
            now, entry.id
          );
        } else if (entry.providerStatus === 'delivered') {
          await tx.run(
            `UPDATE notification_deliveries
             SET status='delivered', last_error='', updated_at=?
             WHERE provider_message_id=? AND channel='whatsapp' AND status='sent'`,
            now, entry.id
          );
        } else if (entry.providerStatus === 'failed') {
          await tx.run(
            `UPDATE notification_deliveries
             SET status='failed', last_error=?, updated_at=?
             WHERE provider_message_id=? AND channel='whatsapp' AND status='sent'`,
            entry.error, now, entry.id
          );
        }
      }
      for (const optOut of optOuts) {
        const candidates = buildPhoneLookupCandidates(optOut.fromDigits, defaultCountryCode);
        if (candidates.length === 0) continue;
        const placeholders = candidates.map(() => '?').join(',');
        const matchedUsers = await tx.all<{ id: string }>(
          `SELECT id FROM users WHERE phone IN (${placeholders})`,
          ...candidates
        );
        for (const matched of matchedUsers) {
          await tx.run(
            `UPDATE users
             SET whatsapp_opt_in=0, whatsapp_opt_out_at=?, updated_at=?
             WHERE id=?`,
            now, now, matched.id
          );
          await tx.run(
            `UPDATE notification_deliveries
             SET status='disabled', retry_eligible=0, next_retry_at='', last_error='Customer opted out of WhatsApp notifications.', updated_at=?
             WHERE recipient_user_id=? AND audience='customer' AND channel='whatsapp' AND (status='queued' OR (status='failed' AND retry_eligible=1))`,
            now, matched.id
          );
          optedOutUsers += 1;
        }
      }
    });
  }
  res.json({ received: true, statusesProcessed: updates.length, optOutsProcessed: optedOutUsers });
}));

const seedDemoAdmin = async () => {
  if (!testDatabaseMode) return false;
  const existingAdmins = await database.get<{ count: number | string }>(
    `SELECT COUNT(*) AS count FROM users WHERE ${sqlAdminRolePredicate}`
  );
  if (Number(existingAdmins?.count || 0) > 0) return false;
  const email = 'demo.admin@vyora.local';
  if (await database.get(`SELECT id FROM users WHERE ${eqNoCase('email')}`, email)) return false;
  const id = randomUUID();
  const hash = await passwordHash('VyoraDemo@2026');
  const now = new Date().toISOString();
  await database.run(
    `INSERT INTO users(id,name,email,phone,password_hash,role,staff_role,permissions_json,club_tier,addresses_json,created_at,updated_at)
     VALUES(?,?,?,?,?,'admin','super_admin',?,'Silver','[]',?,?)`,
    id, 'DEMO / QA Administrator', email, '', hash, JSON.stringify(rolePermissionDefaults.super_admin), now, now
  );
  console.info('[qa] Isolated DEMO / QA super-admin account seeded.');
  return true;
};
const requestPermissions = (path: string): CmsPermission[] => {
  const normalized = path.toLowerCase().replace(/^\/api\/admin/, '').replace(/\/+$/, '') || '/';
  const route = normalized.startsWith('/') ? normalized : `/${normalized}`;
  if (route === '/staff' || route.startsWith('/staff/')) return ['manage_staff'];
  if (route === '/cancellation-requests' || route.startsWith('/cancellation-requests/')) return ['manage_orders'];
  if (route === '/audit-logs' || route.startsWith('/audit-logs/')) return ['view_audit_logs'];
  if (route === '/notifications' || route.startsWith('/notifications/')) return ['manage_notifications'];
  if (route.startsWith('/notification-')) return ['manage_notifications'];
  if (route === '/loyalty' || route.startsWith('/loyalty/')) return ['manage_customers'];
  if (route === '/insights' || route.startsWith('/insights/')) return ['view_advanced_analytics'];
  if (route === '/campaign-performance' || route.startsWith('/campaign-performance/')) return ['manage_campaigns'];
  if (route === '/reviews' || route.startsWith('/reviews/')) return ['manage_reviews'];
  if (route === '/search' || route.startsWith('/search/')) return ['view_overview'];
  if (route === '/analytics' || route.startsWith('/analytics/')) return ['view_reports'];
  if (route === '/content/home-banners' || route.startsWith('/content/home-banners/')) return ['manage_banners'];
  if (route === '/media' || route.startsWith('/media/')) return ['manage_media'];
  if (route === '/content' || route.startsWith('/content/')) return ['manage_cms'];
  if (route === '/newsletter' || route.startsWith('/newsletter/')) return ['manage_cms'];
  if (route === '/settings' || route.startsWith('/settings/')) return ['manage_settings'];
  if (route === '/contact-inquiries' || route.startsWith('/contact-inquiries/')) return ['manage_contact'];
  if (/^\/products\/[^/]+\/threshold$/.test(route)) return ['manage_products', 'manage_inventory'];
  if (route === '/products' || route.startsWith('/products/')) return ['manage_products'];
  if (route === '/inventory' || route.startsWith('/inventory/')) return ['manage_inventory'];
  if (route === '/categories' || route.startsWith('/categories/')) return ['manage_categories'];
  if (route === '/orders' || route.startsWith('/orders/')) return ['manage_orders'];
  if (route === '/shipments' || route.startsWith('/shipments/')) return ['manage_shipping'];
  if (route === '/returns' || route.startsWith('/returns/')) return ['manage_returns'];
  if (route === '/refunds' || route.startsWith('/refunds/')) return ['manage_refunds'];
  if (route === '/customers' || route.startsWith('/customers/')) return ['manage_customers'];
  if (route === '/coupons' || route.startsWith('/coupons/')) return ['manage_coupons'];
  if (route === '/diagnostics/stage3-preflight') return ['manage_settings'];
  if (route === '/overview' || route.startsWith('/overview/')) return ['view_overview'];
  if (route === '/summary' || route.startsWith('/summary/')) return ['view_overview'];
  return [];
};
const noCacheDiagnosticHeaders = (_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
};
app.use('/api/admin/diagnostics/stage3-preflight', noCacheDiagnosticHeaders);
app.use('/api/admin', requireAuth, (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator access is required' });
  }
  const requiredAny = requestPermissions(req.path || '/');
  const userPermissions = effectiveStaffPermissions(req.user);
  if (requiredAny.length === 0 || !requiredAny.some((perm) => userPermissions.includes(perm))) {
    return res.status(403).json({ error: 'Your staff role does not allow this action.' });
  }
  next();
});

const recordAdminActivity = async (
  req: AuthenticatedRequest,
  action: string,
  targetEntity: string,
  targetId = '',
  metadata: Record<string, unknown> = {},
  dbExecutor: DbExecutor = database
): Promise<boolean> => {
  const actor = req.user;

  if (!actor || actor.role !== 'admin') return false;

  await dbExecutor.run(
    `
      INSERT INTO audit_logs (
        id, actor_id, actor_name, actor_role,
        action, target_entity, target_id, metadata_json, ip_address
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    randomUUID(),
    actor.id,
    actor.name || 'Administrator',
    actor.staffRole || actor.role,
    action,
    targetEntity,
    targetId,
    JSON.stringify(metadata),
    resolveClientIp(req)
  );
  return true;
};

const defaultStoreCmsContent = {
  about: { eyebrow: '', title: '', description: '', promiseTitle: '', promiseDescription: '' },
  contact: { eyebrow: '', title: '', description: '', email: '', hours: '', location: '', conciergeTitle: '', conciergeDescription: '' },
  faq: { eyebrow: '', title: '', description: '', items: [] as { category: string; question: string; answer: string }[] },
  policies: {
    shipping: { title: '', summary: '', body: '' },
    returns: { title: '', summary: '', body: '' },
    privacy: { title: '', summary: '', body: '' },
    terms: { title: '', summary: '', body: '' }
  },
  footer: { description: '', email: '', newsletterTitle: '', newsletterDescription: '' },
  seo: { title: 'VYORA | Curated Indian Luxury', description: '', keywords: '', ogTitle: '', ogDescription: '' },
  storySections: [] as { id: string; kind: string; eyebrow: string; heading: string; description: string; image: string; ctaLabel: string; category: string; active: boolean }[]
};

const MEDIA_UPLOAD_LIMIT = 10 * 1024 * 1024;
const mediaFormats = {
  jpg: { mime: 'image/jpeg', extension: 'jpg' },
  jpeg: { mime: 'image/jpeg', extension: 'jpg' },
  png: { mime: 'image/png', extension: 'png' },
  webp: { mime: 'image/webp', extension: 'webp' },
  avif: { mime: 'image/avif', extension: 'avif' }
} as const;

const imageDimensions = (content: Buffer, mimeType: string): { width: number; height: number } | null => {
  if (mimeType === 'image/png' && content.length >= 24 && content.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { width: content.readUInt32BE(16), height: content.readUInt32BE(20) };
  }
  if (mimeType === 'image/jpeg' && content.length >= 4 && content[0] === 0xff && content[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 < content.length) {
      if (content[offset] !== 0xff) { offset += 1; continue; }
      const marker = content[offset + 1];
      const length = content.readUInt16BE(offset + 2);
      if (length < 2 || offset + 2 + length > content.length) break;
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        return { width: content.readUInt16BE(offset + 7), height: content.readUInt16BE(offset + 5) };
      }
      offset += 2 + length;
    }
  }
  if (mimeType === 'image/webp' && content.length >= 30 && content.toString('ascii', 0, 4) === 'RIFF' && content.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = content.toString('ascii', 12, 16);
    if (chunk === 'VP8X') return { width: 1 + content.readUIntLE(24, 3), height: 1 + content.readUIntLE(27, 3) };
    if (chunk === 'VP8L' && content[20] === 0x2f) {
      const bits = content.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (chunk === 'VP8 ' && content.length >= 30 && content[23] === 0x9d && content[24] === 0x01 && content[25] === 0x2a) {
      return { width: content.readUInt16LE(26) & 0x3fff, height: content.readUInt16LE(28) & 0x3fff };
    }
  }
  if (mimeType === 'image/avif' && content.length >= 16 && content.toString('ascii', 4, 8) === 'ftyp') {
    const brands = content.toString('ascii', 8, Math.min(content.length, 64));
    if (!brands.includes('avif') && !brands.includes('avis')) return null;
    const marker = content.indexOf('ispe', 0, 'ascii');
    if (marker >= 0 && marker + 16 <= content.length) return { width: content.readUInt32BE(marker + 8), height: content.readUInt32BE(marker + 12) };
  }
  return null;
};

const validateMediaBytes = (raw: unknown, mimeHeader: string, originalName: string) => {
  if (!Buffer.isBuffer(raw) || !raw.length) fail(400, 'Choose an image file to upload');
  const content = raw as Buffer;
  if (content.length > MEDIA_UPLOAD_LIMIT) fail(413, 'Images must be 10 MB or smaller');
  const extension = originalName.split('.').pop()?.toLowerCase() || '';
  const format = mediaFormats[extension as keyof typeof mediaFormats];
  if (!Object.prototype.hasOwnProperty.call(mediaFormats, extension) || mimeHeader.toLowerCase() !== format.mime) fail(415, 'Use a JPG, PNG, WebP, or AVIF image with a matching file extension');
  const dimensions = imageDimensions(content, format.mime) ?? fail(415, 'The image file is invalid or its dimensions are unsupported');
  if (dimensions.width < 1 || dimensions.height < 1 || dimensions.width > 50000 || dimensions.height > 50000 || dimensions.width * dimensions.height > 100_000_000) fail(415, 'The image dimensions are unsupported');
  return { content, ...format, ...dimensions };
};

const cleanUploadedName = (value: string) => {
  const basename = value.replaceAll('\\', '/').split('/').pop() || 'image';
  return basename.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 180) || 'image';
};

const sqliteBlob = (content: Buffer): Uint8Array => {
  const bytes = new Uint8Array(new ArrayBuffer(content.length));
  bytes.set(content);
  return bytes;
};

const mediaAssetUrl = (id: string) => `/api/media/${encodeURIComponent(id)}`;

const mediaReferences = async (id: string): Promise<string[]> => {
  const locations: string[] = [];
  const target = mediaAssetUrl(id);
  const visit = (value: unknown, location: string): void => {
    if (typeof value === 'string') {
      if (value === target || value.endsWith(target)) locations.push(location);
      return;
    }
    if (Array.isArray(value)) { value.forEach((item, index) => visit(item, `${location} ${index + 1}`)); return; }
    if (!value || typeof value !== 'object') return;
    const record = value as Record<string, unknown>;
    const label = ['title', 'name', 'heading'].map((key) => record[key]).find((item) => typeof item === 'string' && item.trim()) as string | undefined;
    const childLocation = label ? `${location}: ${label}` : location;
    for (const [key, child] of Object.entries(record)) {
      if (key === 'image' || key === 'images' || key === 'primaryImage') visit(child, childLocation);
      else if (child && typeof child === 'object') visit(child, childLocation);
    }
  };
  const inspect = (json: string | undefined, label: string) => {
    if (!json) return;
    try { visit(JSON.parse(json), label); } catch { /* malformed legacy content cannot block safe deletion */ }
  };
  for (const row of await database.all<{ data_json: string }>('SELECT data_json FROM home_banners')) inspect(row.data_json, 'Homepage banner');
  for (const row of await database.all<{ data_json: string }>('SELECT data_json FROM products')) inspect(row.data_json, 'Product');
  for (const row of await database.all<{ image: string }>('SELECT image FROM categories WHERE image <> ?', '')) if (row.image === target || row.image.endsWith(target)) locations.push('Category image');
  for (const row of await readCmsContentRows()) inspect(row.content_json, row.id === 'brand_story' ? 'Brand story' : 'Store content');
  return [...new Set(locations)];
};

const mediaSummary = async (row: { id: string; filename: string; original_name: string; mime_type: string; size_bytes: number; width: number; height: number; alt_text: string; created_at: string; updated_at: string }) => ({
  id: row.id, filename: row.filename, originalName: row.original_name, mimeType: row.mime_type,
  sizeBytes: Number(row.size_bytes), width: Number(row.width), height: Number(row.height), altText: row.alt_text,
  url: mediaAssetUrl(row.id), createdAt: row.created_at, updatedAt: row.updated_at,
  usage: await mediaReferences(row.id)
});

const mediaUpload = express.raw({ type: 'image/*', limit: MEDIA_UPLOAD_LIMIT });
const authenticatedMediaHandler = (handler: (req: AuthenticatedRequest, res: Response) => unknown) => authenticate(handler)[1];
const uploadNameFromRequest = (req: Request) => {
  try { return cleanUploadedName(decodeURIComponent(String(req.headers['x-upload-filename'] || 'image'))); }
  catch { return fail(400, 'The uploaded filename is invalid'); }
};

const containsMediaTarget = (value: unknown, target: string): boolean => {
  if (typeof value === 'string') return value === target || value.endsWith(target);
  if (Array.isArray(value)) return value.some((item) => containsMediaTarget(item, target));
  if (!value || typeof value !== 'object') return false;
  return Object.values(value as Record<string, unknown>).some((child) => containsMediaTarget(child, target));
};

const isPublicMediaAsset = async (id: string): Promise<boolean> => {
  const target = mediaAssetUrl(id);
  const now = Date.now();
  for (const row of await database.all<{ data_json: string }>('SELECT data_json FROM home_banners')) {
    try {
      const banner = JSON.parse(row.data_json) as Record<string, unknown>;
      if (banner.active !== true) continue;
      const startsAt = typeof banner.startsAt === 'string' ? Date.parse(banner.startsAt) : Number.NaN;
      const endsAt = typeof banner.endsAt === 'string' ? Date.parse(banner.endsAt) : Number.NaN;
      if ((Number.isFinite(startsAt) && startsAt > now) || (Number.isFinite(endsAt) && endsAt < now)) continue;
      if (containsMediaTarget(banner, target)) return true;
    } catch {
      // ignore malformed banner JSON
    }
  }
  for (const row of await database.all<{ data_json: string }>('SELECT data_json FROM products WHERE COALESCE(is_active, 1) = 1')) {
    try {
      if (containsMediaTarget(JSON.parse(row.data_json), target)) return true;
    } catch {
      // ignore malformed product JSON
    }
  }
  for (const row of await database.all<{ image: string }>('SELECT image FROM categories WHERE image <> ?', '')) {
    if (row.image === target || row.image.endsWith(target)) return true;
  }
  const storeCms = await readStoreCmsRecord();
  if (storeCms.published && containsMediaTarget(storeCms.published, target)) return true;
  const brandStoryRow = await readCmsSettings('brand_story');
  if (brandStoryRow) {
    try {
      const parsed = JSON.parse(brandStoryRow.content_json) as { published?: unknown };
      if (parsed.published && containsMediaTarget(parsed.published, target)) return true;
    } catch {
      // ignore malformed brand story JSON
    }
  }
  return false;
};

app.get('/api/media/:id', asyncRoute(async (req, res) => {
  const user = await getSessionUser(req);
  if (!user && !(await isPublicMediaAsset(req.params.id))) {
    return res.status(401).json({ error: 'Please sign in to continue' });
  }
  const row = await database.get<{ mime_type: string; content: Uint8Array }>('SELECT mime_type, content FROM media_assets WHERE id = ?', req.params.id);
  if (!row) return res.status(404).json({ error: 'Image not found' });
  res.setHeader('Content-Type', row.mime_type);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', user ? 'private, max-age=300, must-revalidate' : 'public, max-age=300, must-revalidate');
  return res.status(200).send(Buffer.from(row.content));
}));

app.get('/api/admin/media', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const rows = await database.all<Parameters<typeof mediaSummary>[0]>('SELECT id, filename, original_name, mime_type, size_bytes, width, height, alt_text, created_at, updated_at FROM media_assets ORDER BY created_at DESC, id DESC');
  const assets = await Promise.all(rows.map(mediaSummary));
  res.json({ assets });
}));

app.post('/api/admin/media', requireAuth, requireAdmin, mediaUpload, authenticatedMediaHandler(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const originalName = uploadNameFromRequest(req);
  const validated = validateMediaBytes(req.body, String(req.headers['content-type'] || '').split(';')[0], originalName);
  const id = randomUUID();
  const filename = `${id}.${validated.extension}`;
  await database.run(
    'INSERT INTO media_assets (id, filename, original_name, mime_type, size_bytes, width, height, content) VALUES ($id, $filename, $originalName, $mime, $size, $width, $height, $content)',
    { $id: id, $filename: filename, $originalName: originalName, $mime: validated.mime, $size: validated.content.length, $width: validated.width, $height: validated.height, $content: sqliteBlob(validated.content) }
  );
  await recordAdminActivity(req, 'upload', 'media_asset', id, { filename, sizeBytes: validated.content.length });
  const row = (await database.get<Parameters<typeof mediaSummary>[0]>('SELECT id, filename, original_name, mime_type, size_bytes, width, height, alt_text, created_at, updated_at FROM media_assets WHERE id = ?', id))!;
  res.status(201).json({ asset: await mediaSummary(row) });
}));

app.patch('/api/admin/media/:id', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const altText = req.body?.altText;
  if (typeof altText !== 'string' || altText.length > 500) fail(400, 'Alt text must be 500 characters or fewer');
  const result = await database.run(`UPDATE media_assets SET alt_text = ?, updated_at = ${utcNowSqlExpr()} WHERE id = ?`, altText.trim(), req.params.id);
  if (!result.changes) fail(404, 'Image not found');
  await recordAdminActivity(req, 'update', 'media_asset', req.params.id, { field: 'alt_text' });
  const row = (await database.get<Parameters<typeof mediaSummary>[0]>('SELECT id, filename, original_name, mime_type, size_bytes, width, height, alt_text, created_at, updated_at FROM media_assets WHERE id = ?', req.params.id))!;
  res.json({ asset: await mediaSummary(row) });
}));

app.put('/api/admin/media/:id/replace', requireAuth, requireAdmin, mediaUpload, authenticatedMediaHandler(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const originalName = uploadNameFromRequest(req);
  const validated = validateMediaBytes(req.body, String(req.headers['content-type'] || '').split(';')[0], originalName);
  const replacementFilename = `${req.params.id}.${validated.extension}`;
  const result = await database.run(
    `UPDATE media_assets SET filename = $filename, original_name = $originalName, mime_type = $mime, size_bytes = $size, width = $width, height = $height, content = $content, updated_at = ${utcNowSqlExpr()} WHERE id = $id`,
    { $filename: replacementFilename, $originalName: originalName, $mime: validated.mime, $size: validated.content.length, $width: validated.width, $height: validated.height, $content: sqliteBlob(validated.content), $id: req.params.id }
  );
  if (!result.changes) fail(404, 'Image not found');
  await recordAdminActivity(req, 'replace', 'media_asset', req.params.id, { filename: replacementFilename, sizeBytes: validated.content.length });
  const row = (await database.get<Parameters<typeof mediaSummary>[0]>('SELECT id, filename, original_name, mime_type, size_bytes, width, height, alt_text, created_at, updated_at FROM media_assets WHERE id = ?', req.params.id))!;
  res.json({ asset: await mediaSummary(row) });
}));

app.delete('/api/admin/media/:id', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const row = await database.get('SELECT id FROM media_assets WHERE id = ?', req.params.id);
  if (!row) fail(404, 'Image not found');
  const usage = await mediaReferences(req.params.id);
  if (usage.length) return res.status(409).json({ error: 'This image is still used by saved content. Replace or remove those image references before deleting it.', usage });
  await database.run('DELETE FROM media_assets WHERE id = ?', req.params.id);
  await recordAdminActivity(req, 'delete', 'media_asset', req.params.id);
  res.json({ success: true });
}));

const emptyBrandStory = {
  title: '',
  introduction: '',
  mission: '',
  vision: '',
  values: [] as string[],
  milestones: [] as { id: string; year: string; title: string; description: string; image: string }[]
};

const readCmsSettings = (id: string) => database.get<{ content_json: string }>(
  usesLegacyCmsSettingsSchema
    ? 'SELECT data_json AS content_json FROM cms_settings WHERE key = ?'
    : 'SELECT content_json FROM cms_settings WHERE id = ?',
  id
);
const writeCmsSettings = (id: string, contentJson: string) => database.run(
  usesLegacyCmsSettingsSchema
    ? 'INSERT INTO cms_settings (key, data_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET data_json = excluded.data_json'
    : `INSERT INTO cms_settings (id, content_json) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET content_json = excluded.content_json, updated_at = ${utcNowSqlExpr()}`,
  id,
  contentJson
);
const defaultAdminSettings = { lowStockThreshold: 10, storeName: 'VYORA Indian Luxury', supportEmail: 'concierge@vyora.in', supportPhone: '', city: 'Pune', state: 'Maharashtra', timezone: 'Asia/Kolkata', currency: 'INR' };
const readAdminSettings = async () => {
  const row = await readCmsSettings('admin_settings');
  if (!row) return { ...defaultAdminSettings, updatedAt: null as string | null };
  try {
    const parsed = JSON.parse(row.content_json) as Partial<typeof defaultAdminSettings> & { updatedAt?: unknown };
    const threshold = Number(parsed.lowStockThreshold);
    return {
      ...defaultAdminSettings,
      ...Object.fromEntries(Object.keys(defaultAdminSettings).filter((key) => key !== 'lowStockThreshold').map((key) => [key, typeof parsed[key as keyof typeof defaultAdminSettings] === 'string' ? parsed[key as keyof typeof defaultAdminSettings] : defaultAdminSettings[key as keyof typeof defaultAdminSettings]])),
      lowStockThreshold: Number.isInteger(threshold) && threshold >= 1 && threshold <= 500 ? threshold : defaultAdminSettings.lowStockThreshold,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null
    };
  } catch { return { ...defaultAdminSettings, updatedAt: null }; }
};
const readCmsContentRows = () => database.all<{ id: string; content_json: string }>(
  usesLegacyCmsSettingsSchema
    ? "SELECT key AS id, data_json AS content_json FROM cms_settings WHERE key IN ('store_content','brand_story')"
    : "SELECT id, content_json FROM cms_settings WHERE id IN ('store_content','brand_story')"
);
const searchCmsSettings = (like: string) => database.all<{ key: string }>(
  usesLegacyCmsSettingsSchema
    ? `SELECT key FROM cms_settings WHERE key ${likeOp()} ? LIMIT 8`
    : `SELECT id AS key FROM cms_settings WHERE id ${likeOp()} ? LIMIT 8`,
  like
);

const readStoreCmsRecord = async () => {
  const defaultRecord = { draft: defaultStoreCmsContent, published: defaultStoreCmsContent, updatedAt: null as string | null };
  const row = await readCmsSettings('store_content');
  if (!row) return defaultRecord;
  try {
    const parsed = JSON.parse(row.content_json) as Record<string, unknown>;
    if (parsed && typeof parsed === 'object' && 'draft' in parsed) {
      return {
        draft: (parsed.draft || defaultStoreCmsContent) as typeof defaultStoreCmsContent,
        published: (parsed.published || null) as typeof defaultStoreCmsContent | null,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null
      };
    }
    // Existing Phase 3 records were live content; retain their public behavior.
    return { draft: parsed as typeof defaultStoreCmsContent, published: parsed as typeof defaultStoreCmsContent, updatedAt: null };
  } catch {
    return defaultRecord;
  }
};

const validBrandStory = (value: unknown): value is typeof emptyBrandStory => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const story = value as Record<string, unknown>;
  const textFields = ['title', 'introduction', 'mission', 'vision'];
  if (textFields.some((field) => typeof story[field] !== 'string' || (story[field] as string).length > (field === 'introduction' ? 4000 : 500))) return false;
  if (!Array.isArray(story.values) || story.values.length > 20 || story.values.some((item) => typeof item !== 'string' || item.length > 100)) return false;
  if (!Array.isArray(story.milestones) || story.milestones.length > 50) return false;
  return story.milestones.every((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
    const milestone = item as Record<string, unknown>;
    return typeof milestone.id === 'string' && milestone.id.length <= 80 &&
      typeof milestone.year === 'string' && milestone.year.length <= 24 &&
      typeof milestone.title === 'string' && milestone.title.trim().length > 0 && milestone.title.length <= 160 &&
      typeof milestone.description === 'string' && milestone.description.length <= 1200 &&
      typeof milestone.image === 'string' && milestone.image.length <= 2000 &&
      (milestone.imageAlt === undefined || (typeof milestone.imageAlt === 'string' && milestone.imageAlt.length <= 500));
  });
};

app.get('/api/content/home-banners', asyncRoute(async (_req, res) => {
  const rows = await database.all<{ data_json: string }>(`SELECT data_json FROM home_banners ORDER BY position ASC, ${rowidCol()} ASC`);
  const now = Date.now();
  const banners = rows.map((row) => JSON.parse(row.data_json) as Record<string, unknown>)
    .filter((banner) => {
      if (banner.active !== true) return false;
      const startsAt = typeof banner.startsAt === 'string' ? Date.parse(banner.startsAt) : Number.NaN;
      const endsAt = typeof banner.endsAt === 'string' ? Date.parse(banner.endsAt) : Number.NaN;
      return (!Number.isFinite(startsAt) || startsAt <= now) && (!Number.isFinite(endsAt) || endsAt >= now);
    });
  res.json({ banners });
}));

app.get('/api/content/settings', asyncRoute(async (_req, res) => {
  const record = await readStoreCmsRecord();
  res.json({ content: record.published || defaultStoreCmsContent });
}));

app.get('/api/admin/content/settings', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  res.json(await readStoreCmsRecord());
}));

app.get('/api/admin/content/home-banners', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const rows = await database.all<{ data_json: string }>(`SELECT data_json FROM home_banners ORDER BY position ASC, ${rowidCol()} ASC`);
  const banners = rows.map((row) => JSON.parse(row.data_json));
  res.json({ banners });
}));
app.put('/api/admin/content/home-banners', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const banners = req.body?.banners as unknown;
  const categoryRows = await database.all<{ id: string }>('SELECT id FROM categories');
  const categories = new Set(['all', ...categoryRows.map((row) => row.id)]);
  if (!Array.isArray(banners) || banners.length > 12) fail(400, 'Provide no more than 12 homepage banners');
  const bannerList = banners as unknown[];
  const ids = new Set<string>();
  for (const raw of bannerList) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail(400, 'Homepage banner details are invalid');
    const banner = raw as Record<string, unknown>;
    const id = typeof banner.id === 'string' ? banner.id : '';
    if (!id.trim() || id.length > 100 || ids.has(id)) fail(400, 'Each homepage banner needs a unique identifier');
    ids.add(id);
    const textLimits: Record<string, number> = { kicker: 100, edition: 100, title: 140, subtitle: 600, image: 2000, ctaText: 80, secondaryCta: 80, ...(banner.imageAlt === undefined ? {} : { imageAlt: 500 }) };
    for (const [field, maxLength] of Object.entries(textLimits)) {
      if (typeof banner[field] !== 'string' || (banner[field] as string).length > maxLength) fail(400, `Homepage banner ${field} is invalid`);
    }
    for (const field of ['startsAt', 'endsAt']) {
      if (banner[field] !== undefined && banner[field] !== '' && (typeof banner[field] !== 'string' || (banner[field] as string).length > 40 || !Number.isFinite(Date.parse(banner[field] as string)))) {
        fail(400, `Homepage banner ${field} must be a valid date and time`);
      }
    }
    if (typeof banner.startsAt === 'string' && banner.startsAt && typeof banner.endsAt === 'string' && banner.endsAt && Date.parse(banner.endsAt) <= Date.parse(banner.startsAt)) {
      fail(400, 'Homepage banner end time must be after its start time');
    }
    if (!(banner.title as string).trim() || !(banner.image as string).trim() || !categories.has(String(banner.category)) || !categories.has(String(banner.secondaryCategory)) || typeof banner.active !== 'boolean') {
      fail(400, 'Homepage banner title, image, categories, or visibility are invalid');
    }
  }

  await database.transaction(async (tx) => {
    await tx.run('DELETE FROM home_banners');
    for (let index = 0; index < bannerList.length; index += 1) {
      const banner = bannerList[index] as Record<string, unknown>;
      await tx.run('INSERT INTO home_banners (id, position, data_json) VALUES (?, ?, ?)', String(banner.id), index, JSON.stringify(banner));
    }
    await recordAdminActivity(req, 'update', 'home_banners', '', { count: bannerList.length });
  });
  res.json({ banners: bannerList });
}));

app.put('/api/admin/content/settings', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const content = req.body?.content;
  if (!content || typeof content !== 'object' || Array.isArray(content)) fail(400, 'CMS content must be a valid object');
  const sections = ['about', 'contact', 'faq', 'policies', 'footer', 'seo'];
  if (sections.some((section) => !(content as Record<string, unknown>)[section] || typeof (content as Record<string, unknown>)[section] !== 'object' || Array.isArray((content as Record<string, unknown>)[section]))) fail(400, 'One or more CMS sections are missing or invalid');
  const cms = content as Record<string, unknown>;
  const requireTextFields = (object: unknown, fields: string[], maxLength: number) => {
    if (!object || typeof object !== 'object' || Array.isArray(object)) return false;
    const value = object as Record<string, unknown>;
    return fields.every((field) => typeof value[field] === 'string' && (value[field] as string).length <= maxLength);
  };
  if (!requireTextFields(cms.about, ['eyebrow', 'title', 'description', 'promiseTitle', 'promiseDescription'], 5000) ||
    !requireTextFields(cms.contact, ['eyebrow', 'title', 'description', 'email', 'hours', 'location', 'conciergeTitle', 'conciergeDescription'], 2000) ||
    !requireTextFields(cms.faq, ['eyebrow', 'title', 'description'], 1000) ||
    !requireTextFields(cms.footer, ['description', 'email', 'newsletterTitle', 'newsletterDescription'], 2000) ||
    !requireTextFields(cms.seo, ['title', 'description', 'keywords', 'ogTitle', 'ogDescription'], 1000)) fail(400, 'CMS text fields are invalid or too long');
  const faq = cms.faq as { items?: unknown };
  if (!Array.isArray(faq.items) || faq.items.length > 100 || faq.items.some((item: unknown) => !item || typeof item !== 'object' || !requireTextFields(item, ['category', 'question', 'answer'], 4000))) fail(400, 'FAQ entries are invalid');
  const policies = cms.policies as Record<string, unknown>;
  for (const policyKey of ['shipping', 'returns', 'privacy', 'terms']) {
    if (!requireTextFields(policies[policyKey], ['title', 'summary', 'body'], 25000)) fail(400, `The ${policyKey} policy is invalid`);
  }
  const storySections = (content as Record<string, unknown>).storySections;
  const allowedStoryKinds = new Set(['featured-collections', 'category-highlights', 'editorial', 'promotion', 'featured-products', 'testimonial']);
  if (storySections !== undefined && (!Array.isArray(storySections) || storySections.length > 30 || storySections.some((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return true;
    const section = item as Record<string, unknown>;
    return typeof section.id !== 'string' || section.id.length > 100 || !allowedStoryKinds.has(String(section.kind)) ||
      typeof section.eyebrow !== 'string' || section.eyebrow.length > 120 ||
      typeof section.heading !== 'string' || section.heading.trim().length === 0 || section.heading.length > 180 ||
      typeof section.description !== 'string' || section.description.length > 2000 ||
      typeof section.image !== 'string' || section.image.length > 2000 ||
      (section.imageAlt !== undefined && (typeof section.imageAlt !== 'string' || section.imageAlt.length > 500)) ||
      typeof section.ctaLabel !== 'string' || section.ctaLabel.length > 80 ||
      typeof section.category !== 'string' || section.category.length > 80 ||
      typeof section.active !== 'boolean';
  }))) fail(400, 'Story Builder sections are invalid');
  const serialized = JSON.stringify(content);
  if (serialized.length > 200000) fail(400, 'CMS content exceeds the allowed size');
  const previous = await readStoreCmsRecord();
  const publish = req.body?.publish === true;
  const nextRecord = { draft: content, published: publish ? content : previous.published, updatedAt: new Date().toISOString() };
  await database.transaction(async (tx) => {
    await writeCmsSettings('store_content', JSON.stringify(nextRecord));
    await tx.run(
      'INSERT INTO cms_publication_history(id,content_key,action,snapshot_json,actor_id) VALUES(?,?,?,?,?)',
      randomUUID(), 'store_content', publish ? 'publish' : 'draft', JSON.stringify(nextRecord), req.user!.id
    );
    await recordAdminActivity(req, publish ? 'publish' : 'save_draft', 'store_content', 'store_content', { sections });
  });
  res.json({ content, ...nextRecord });
}));

app.get('/api/admin/content/brand-story', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const row = await readCmsSettings('brand_story');
  let record: { draft: typeof emptyBrandStory; published: typeof emptyBrandStory | null; updatedAt: string | null } = { draft: emptyBrandStory, published: null, updatedAt: null };
  if (row) {
    try { record = { ...record, ...JSON.parse(row.content_json) }; } catch { /* use safe empty content */ }
  }
  res.json(record);
}));

app.get('/api/content/brand-story', asyncRoute(async (_req, res) => {
  const row = await readCmsSettings('brand_story');
  if (!row) return res.json({ story: null });
  try {
    const record = JSON.parse(row.content_json) as { published?: typeof emptyBrandStory | null };
    return res.json({ story: record.published || null });
  } catch {
    return res.json({ story: null });
  }
}));

app.put('/api/admin/content/brand-story', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const story = req.body?.story as unknown;
  if (!validBrandStory(story)) return fail(400, 'Brand story content is invalid');
  const validStory = story as typeof emptyBrandStory;
  const serializedStory = JSON.stringify(validStory);
  if (serializedStory.length > 100000) fail(400, 'Brand story exceeds the allowed size');
  const publish = req.body?.publish === true;
  if (publish) {
    const hasTitle = validStory.title.trim().length > 0;
    const hasBody = validStory.introduction.trim().length > 0 || validStory.mission.trim().length > 0 || validStory.vision.trim().length > 0 ||
      validStory.values.some((value) => value.trim().length > 0) || validStory.milestones.some((item) => item.title.trim().length > 0 && item.description.trim().length > 0);
    if (!hasTitle || !hasBody) fail(400, 'Add a story title and meaningful story content before publishing');
  }
  const previous = await readCmsSettings('brand_story');
  let record: { draft: typeof emptyBrandStory; published: typeof emptyBrandStory | null; updatedAt: string | null } = { draft: emptyBrandStory, published: null, updatedAt: null };
  if (previous) {
    try { record = { ...record, ...JSON.parse(previous.content_json) }; } catch { /* replace malformed content with validated draft */ }
  }
  const nextRecord = { draft: validStory, published: publish ? validStory : record.published, updatedAt: new Date().toISOString() };
  await database.transaction(async (tx) => {
    await writeCmsSettings('brand_story', JSON.stringify(nextRecord));
    await tx.run(
      'INSERT INTO cms_publication_history(id,content_key,action,snapshot_json,actor_id) VALUES(?,?,?,?,?)',
      randomUUID(), 'brand_story', publish ? 'publish' : 'draft', JSON.stringify(nextRecord), req.user!.id
    );
    await recordAdminActivity(req, publish ? 'publish' : 'save_draft', 'brand_story', 'brand_story');
  });
  res.json(nextRecord);
}));

app.post('/api/contact/inquiries', requireAuth, (req, res, next) => contactInquiryRateLimit(req, res, next), asyncRoute(async (req: AuthenticatedRequest, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (name.length < 2 || name.length > 100) fail(400, 'Enter a name between 2 and 100 characters');
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Enter a valid email address');
  if (!subject || subject.length > 150) fail(400, 'Enter an inquiry subject');
  if (message.length < 10 || message.length > 5000) fail(400, 'Your message must be between 10 and 5000 characters');
  const id = randomUUID();
  await database.run('INSERT INTO contact_inquiries (id, name, email, subject, message) VALUES (?, ?, ?, ?, ?)', id, name, email, subject, message);
  try {
    await insertAdminNotification(`inquiry:${id}`, 'contact_inquiry', 'info', 'New contact inquiry', subject || 'A customer sent a message.', 'contact', id);
    await enqueueNotificationEvent(`inquiry_received:${id}`, 'inquiry_received', 'inquiry', id, '', '', null, req.user?.id);
    await enqueueNotificationEvent(`admin_new_inquiry:${id}`, 'admin_new_inquiry', 'inquiry', id, '', '', null);
  } catch (notifyError) {
    console.warn('[notifications] Could not queue inquiry notifications:', redactNotificationError(notifyError));
  }
  res.status(201).json({ success: true, inquiryId: id });
}));

app.get('/api/admin/contact-inquiries', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const inquiries = await database.all('SELECT id, name, email, subject, message, status, created_at AS "createdAt" FROM contact_inquiries ORDER BY created_at DESC LIMIT 200');
  res.json({ inquiries });
}));

app.patch('/api/admin/contact-inquiries/:inquiryId', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const status = req.body?.status;
  if (!['new', 'in_progress', 'resolved'].includes(status)) fail(400, 'Choose a valid inquiry status');
  const existing = await database.get<{ id: string }>('SELECT id FROM contact_inquiries WHERE id = ?', req.params.inquiryId);
  if (!existing) fail(404, 'Contact inquiry was not found');
  await database.run('UPDATE contact_inquiries SET status = ? WHERE id = ?', status, req.params.inquiryId);
  await recordAdminActivity(req, 'contact_inquiry.status_updated', 'contact_inquiry', req.params.inquiryId, { status });
  const inquiry = await database.get('SELECT id, name, email, subject, message, status, created_at AS "createdAt" FROM contact_inquiries WHERE id = ?', req.params.inquiryId);
  res.json({ inquiry });
}));

app.post('/api/newsletter/subscribe', (req, res, next) => newsletterSubscribeRateLimit(req, res, next), asyncRoute(async (req, res) => {
  const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const email = rawEmail.toLowerCase();
  if (!email || email.length > 254 || /[\r\n]/.test(email) || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    fail(400, 'Please enter a valid email address.');
  }
  const rawSource = typeof req.body?.source === 'string' ? req.body.source.trim().toLowerCase() : 'homepage';
  const source = /^[a-z0-9_-]{1,40}$/.test(rawSource) ? rawSource : 'homepage';
  const sessionUser = await getSessionUser(req);
  const existing = await database.get<{ id: string; email: string }>(
    `SELECT id, email FROM newsletter_subscribers WHERE ${eqNoCase('email')}`,
    email
  );
  if (existing) {
    return res.status(409).json({
      subscribed: false,
      duplicate: true,
      error: 'This email address is already subscribed to the VYORA dispatch.',
      message: 'This email address is already subscribed to the VYORA dispatch.'
    });
  }
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  try {
    await database.run(
      'INSERT INTO newsletter_subscribers (id, email, user_id, source, created_at) VALUES (?, ?, ?, ?, ?)',
      id,
      email,
      sessionUser?.id ?? null,
      source,
      createdAt
    );
  } catch (error) {
    if (isUniqueViolationError(error)) {
      return res.status(409).json({
        subscribed: false,
        duplicate: true,
        error: 'This email address is already subscribed to the VYORA dispatch.',
        message: 'This email address is already subscribed to the VYORA dispatch.'
      });
    }
    throw error;
  }

  let couponEligible = false;
  let couponCode: string | null = null;
  const firstCouponRow = await database.get<CouponDbRow>(
    `SELECT code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at
     FROM coupons WHERE ${eqNoCase('code')}`,
    'FIRST500'
  );
  if (firstCouponRow) {
    const coupon = hydrateCouponRow(firstCouponRow);
    const totalUsed = Number(coupon.usedCount ?? 0);
    const underGlobalLimit = !coupon.usageLimit || totalUsed < coupon.usageLimit;
    let underUserLimit = true;
    if (sessionUser?.id && coupon.perUserLimit) {
      const usageRow = await database.get<{ count: number | string }>(
        `SELECT COUNT(*) AS count FROM coupon_usages WHERE ${eqNoCase('coupon_code')} AND user_id = ?`,
        'FIRST500',
        sessionUser.id
      );
      underUserLimit = Number(usageRow?.count ?? 0) < coupon.perUserLimit;
    }
    if (isCouponCurrentlyOfferValid(coupon) && underGlobalLimit && underUserLimit) {
      couponEligible = true;
      couponCode = coupon.code;
    }
  }

  res.status(201).json({
    subscribed: true,
    duplicate: false,
    subscriber: { id, email, source, createdAt },
    couponEligible,
    couponCode,
    message: 'Welcome to The Vyora Inner Circle.'
  });
}));

app.get('/api/admin/newsletter/subscribers', ...authenticate(async (req, res) => {
  assertStaffPermission(req, 'manage_cms');
  const subscribers = await database.all<{
    id: string;
    email: string;
    userId: string | null;
    source: string;
    createdAt: string;
  }>('SELECT id, email, user_id AS "userId", source, created_at AS "createdAt" FROM newsletter_subscribers ORDER BY created_at DESC LIMIT 200');
  const countRow = await database.get<{ count: number | string }>('SELECT COUNT(*) AS count FROM newsletter_subscribers');
  res.json({ subscribers, totalCount: Number(countRow?.count ?? subscribers.length) });
}));

const staffMemberFromRow = (row: Record<string, unknown>) => {
  const role = normalizeStaffRole(row.staff_role, row.role);
  let requested: CmsPermission[] = [];
  try { const parsed = JSON.parse(String(row.permissions_json || '[]')); if (Array.isArray(parsed)) requested = parsed.filter((p): p is CmsPermission => allStaffPermissions.includes(p)); } catch { requested = []; }
  const permissions = effectiveStaffPermissions({ role: 'admin', staffRole: role, permissions: requested });
  return {
    id: String(row.id), name: String(row.name), email: String(row.email), phone: String(row.phone || ''),
    staffRole: role, permissions, isActive: Number(row.is_active ?? 1) !== 0,
    lastLoginAt: sqliteTimestampToIso(String(row.last_login_at || '')) || undefined,
    activityCount: Number(row.activity_count || 0), lastActivityAt: sqliteTimestampToIso(String(row.last_activity_at || '')) || undefined,
    createdAt: sqliteTimestampToIso(String(row.created_at || '')) || String(row.created_at || ''),
    updatedAt: sqliteTimestampToIso(String(row.updated_at || '')) || undefined
  };
};
const staffRows = async () => database.all<Record<string, unknown>>(`
  SELECT u.id, u.name, u.email, u.phone, u.role, u.staff_role, u.permissions_json, u.is_active,
         u.last_login_at, u.created_at, u.updated_at,
         COUNT(a.id) AS activity_count, MAX(a.created_at) AS last_activity_at
  FROM users u LEFT JOIN audit_logs a ON a.actor_id = u.id
  WHERE ${sqlAdminRolePredicate.replace(/\brole\b/g, 'u.role')}
  GROUP BY u.id, u.name, u.email, u.phone, u.role, u.staff_role, u.permissions_json, u.is_active, u.last_login_at, u.created_at, u.updated_at
  ORDER BY u.created_at ASC
`);
app.get('/api/admin/staff', ...authenticate(async (req, res) => {
  assertStaffPermission(req, 'manage_staff');
  const rows = await staffRows();
  res.json({ staff: rows.map(staffMemberFromRow), roles: Object.keys(rolePermissionDefaults), permissions: allStaffPermissions, rolePermissions: rolePermissionDefaults });
}));
app.post('/api/admin/staff', ...authenticate(async (req, res) => {
  assertStaffPermission(req, 'manage_staff');
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const phone = typeof req.body.phone === 'string' ? req.body.phone.replace(/\D/g, '') : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const staffRole = req.body.staffRole as StaffRole;
  if (name.length < 2 || name.length > 100) fail(400, 'Name must be 2–100 characters');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) fail(400, 'Enter a valid administrator email');
  if (phone && !/^\d{10,15}$/.test(phone)) fail(400, 'Enter a valid phone number');
  if (password.length < 12 || password.length > 1024) fail(400, 'Initial password must be at least 12 characters');
  if (!staffRoleSet.has(staffRole)) fail(400, 'Choose a valid staff role');
  if (await database.get(`SELECT 1 FROM users WHERE ${eqNoCase('email')}`, email)) fail(409, 'An account already uses that email');
  if (phone && await database.get('SELECT 1 FROM users WHERE phone = ?', phone)) fail(409, 'An account already uses that phone number');
  const id = randomUUID();
  const hash = await passwordHash(password);
  const now = new Date().toISOString();
  await database.run(`INSERT INTO users (id, name, email, phone, password_hash, role, staff_role, permissions_json, club_tier, addresses_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'admin', ?, ?, 'Silver', '[]', ?, ?)`,
    id, name, email, phone, hash, staffRole, JSON.stringify(rolePermissionDefaults[staffRole]), now, now);
  await recordAdminActivity(req, 'staff.created', 'admin_account', id, { staffRole });
  const rows = await staffRows();
  res.status(201).json({ staff: staffMemberFromRow(rows.find((row) => row.id === id)!) });
}));
app.patch('/api/admin/staff/:staffId', ...authenticate(async (req, res) => {
  assertStaffPermission(req, 'manage_staff');
  const target = await database.get<{ id:string;name:string;email:string;phone:string|null;role:string;staff_role:string|null;permissions_json:string|null;is_active:number|null }>(
    `SELECT id, name, email, phone, role, staff_role, permissions_json, is_active FROM users WHERE id = ? AND ${sqlAdminRolePredicate}`,
    req.params.staffId
  );
  if (!target) return fail(404, 'Administrator account not found');
  const currentRole = normalizeStaffRole(target.staff_role, target.role);
  const nextRole = (req.body.staffRole ?? currentRole) as StaffRole;
  if (!staffRoleSet.has(nextRole)) fail(400, 'Choose a valid staff role');
  const isActive = typeof req.body.isActive === 'boolean' ? req.body.isActive : Number(target.is_active ?? 1) !== 0;
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : String(target.name);
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : String(target.email);
  const phone = typeof req.body.phone === 'string' ? req.body.phone.replace(/\D/g, '') : String(target.phone || '');
  if (name.length < 2 || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || (phone && !/^\d{10,15}$/.test(phone))) fail(400, 'Administrator details are invalid');
  const supplied = req.body.permissions;
  let permissions: CmsPermission[] = [];
  if (supplied !== undefined) {
    if (!Array.isArray(supplied) || supplied.some((p: unknown) => !allStaffPermissions.includes(p as CmsPermission))) fail(400, 'Permission list is invalid');
    permissions = Array.from(new Set(supplied as CmsPermission[]));
    if (permissions.length === 0) fail(400, 'Select at least one permission, or deactivate this administrator account');
    if (permissions.some((p) => !rolePermissionDefaults[nextRole].includes(p))) fail(400, 'Selected permissions exceed this role’s allowed access');
    if (nextRole === 'super_admin' && permissions.length !== rolePermissionDefaults.super_admin.length) fail(400, 'Super Admin retains the complete permission set');
  } else {
    try { permissions = JSON.parse(String(target.permissions_json || '[]')) as CmsPermission[]; } catch { permissions = []; }
    if (nextRole !== currentRole || !permissions.length) permissions = rolePermissionDefaults[nextRole];
  }
  const currentActive = Number(target.is_active ?? 1) !== 0;
  if (target.id === req.user!.id && !isActive) {
    fail(409, 'You cannot deactivate your own account');
  }
  if (target.id === req.user!.id && currentRole === 'super_admin' && nextRole !== 'super_admin') {
    const otherRoot = await database.get<{ count: number | string }>(
      `SELECT COUNT(*) AS count FROM users WHERE ${sqlAdminRolePredicate} AND COALESCE(NULLIF(trim(staff_role),''),'super_admin')='super_admin' AND is_active=1 AND id<>?`,
      String(target.id)
    );
    if (Number(otherRoot?.count ?? 0) === 0) fail(409, 'You cannot remove your own access as the final active Super Admin');
  }
  if ((currentRole === 'super_admin' && currentActive) && (nextRole !== 'super_admin' || !isActive)) {
    const roots = await database.get<{ count: number | string }>(
      `SELECT COUNT(*) AS count FROM users WHERE ${sqlAdminRolePredicate} AND COALESCE(NULLIF(trim(staff_role),''),'super_admin')='super_admin' AND is_active=1 AND id<>?`,
      String(target.id)
    );
    if (Number(roots?.count ?? 0) === 0) fail(409, 'At least one active Super Admin account must remain');
  }
  const collision = await database.get(`SELECT id FROM users WHERE ${eqNoCase('email')} AND id <> ?`, email, target.id);
  if (collision) fail(409, 'Another account already uses that email');
  if (phone) {
    const phoneCollision = await database.get('SELECT id FROM users WHERE phone = ? AND id <> ?', phone, target.id);
    if (phoneCollision) fail(409, 'Another account already uses that phone number');
  }
  await database.run(
    "UPDATE users SET name=?, email=?, phone=?, role='admin', staff_role=?, permissions_json=?, is_active=?, updated_at=? WHERE id=?",
    name, email, phone, nextRole, JSON.stringify(permissions), isActive ? 1 : 0, new Date().toISOString(), target.id
  );
  if (!isActive) await database.run('DELETE FROM sessions WHERE user_id = ?', target.id);
  await recordAdminActivity(req, 'staff.updated', 'admin_account', String(target.id), { staffRole: nextRole, isActive, permissionCount: permissions.length });
  const rows = await staffRows();
  const row = rows.find((item) => item.id === target!.id)!;
  res.json({ staff: staffMemberFromRow(row) });
}));

const insertAdminNotification = async (eventKey: string, type: string, severity: string, title: string, message: string, targetTab: string, entityId: string, createdAt?: string) => {
  await database.run(
    `INSERT INTO admin_notifications (id,event_key,type,severity,title,message,target_tab,entity_id,created_at)
     VALUES (?,?,?,?,?,?,?,?,?)
     ON CONFLICT (event_key) DO NOTHING`,
    randomUUID(), eventKey, type, severity, title, message, targetTab, entityId, createdAt || new Date().toISOString()
  );
};
const collectAdminNotifications = async () => {
  const defaultLowStockThreshold = (await readAdminSettings()).lowStockThreshold;
  const sinceExpr = thirtyDaysAgoExpr();
  const orderRows = await database.all<{id:string;status:string;created_at:string}>(`SELECT id, status, created_at FROM orders WHERE created_at >= ${sinceExpr} ORDER BY created_at DESC LIMIT 100`);
  for (const row of orderRows) await insertAdminNotification(`order:${row.id}`, 'new_order', 'info', 'New order received', `Order ${row.id} was placed.`, 'orders', row.id, row.created_at);
  const customers = await database.all<{id:string;created_at:string}>(`SELECT id, created_at FROM users WHERE role='customer' AND created_at >= ${sinceExpr} ORDER BY created_at DESC LIMIT 100`);
  for (const row of customers) await insertAdminNotification(`customer:${row.id}`, 'new_customer', 'info', 'New customer account', 'A new customer account was created.', 'customers', row.id, row.created_at);
  const inquiries = await database.all<{id:string;subject:string;created_at:string}>(`SELECT id, subject, created_at FROM contact_inquiries WHERE created_at >= ${sinceExpr} ORDER BY created_at DESC LIMIT 100`);
  for (const row of inquiries) await insertAdminNotification(`inquiry:${row.id}`, 'contact_inquiry', 'info', 'New contact inquiry', row.subject || 'A customer sent a message.', 'contact', row.id, row.created_at);
  const products = await database.all<{id:string;name:string;stock:number;low_stock_threshold:number;updated_at:string}>('SELECT id,name,stock,low_stock_threshold,updated_at FROM products WHERE COALESCE(is_active,1)=1');
  for (const row of products) {
    const stock = Number(row.stock);
    const threshold = Number.isInteger(row.low_stock_threshold) ? Number(row.low_stock_threshold) : defaultLowStockThreshold;
    const out = stock <= 0;
    const low = !out && stock <= threshold;
    if (out || low) await insertAdminNotification(`stock:${row.id}:${out?'out':'low'}:${row.updated_at}`, out?'out_of_stock':'low_stock', out?'critical':'warning', out?'Product out of stock':'Low stock alert', `${row.name}: ${stock} remaining.`, 'inventory', row.id, row.updated_at);
  }
  const returns = await database.all<{id:string;order_id:string;status:string;created_at:string}>(`SELECT id,order_id,status,created_at FROM return_requests WHERE created_at >= ${sinceExpr} ORDER BY created_at DESC LIMIT 100`);
  for (const row of returns) await insertAdminNotification(`return:${row.id}:${row.status}`, 'return_requested', 'warning', 'Return request updated', `Return ${row.id} for order ${row.order_id} is ${row.status}.`, 'returns', row.id, row.created_at);
  const refundRows = await database.all<{id:string;order_id:string;status:string;updated_at:string}>(`SELECT id,order_id,status,updated_at FROM refund_records WHERE updated_at >= ${sinceExpr} ORDER BY updated_at DESC LIMIT 100`);
  for (const row of refundRows) await insertAdminNotification(`refund:${row.id}:${row.status}`, 'refund_status', row.status === 'failed'?'critical':'info', 'Refund status updated', `Refund for order ${row.order_id}: ${row.status}.`, 'refunds', row.id, row.updated_at);
  const pendingReviews = await database.all<{id:string;product_id:string;user_name:string;created_at:string}>("SELECT id,product_id,user_name,created_at FROM product_reviews WHERE status='pending' ORDER BY created_at DESC LIMIT 50");
  for (const row of pendingReviews) await insertAdminNotification(`review:${row.id}:pending`, 'review_pending', 'info', 'Review awaiting moderation', `${row.user_name} reviewed ${row.product_id}.`, 'reviews', row.id, row.created_at);
};
app.get('/api/admin/notifications', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'manage_notifications');
  await collectAdminNotifications();
  const rows = await database.all<Record<string, unknown>>(`SELECT n.*, CASE WHEN r.notification_id IS NULL THEN 0 ELSE 1 END AS is_read FROM admin_notifications n LEFT JOIN admin_notification_reads r ON r.notification_id=n.id AND r.user_id=? ORDER BY n.created_at DESC LIMIT 100`, req.user!.id);
  const permissions = new Set(effectiveStaffPermissions(req.user!));
  const targetPermission: Record<string,CmsPermission> = {orders:'manage_orders',customers:'manage_customers',contact:'manage_contact',inventory:'manage_inventory',returns:'manage_returns',refunds:'manage_refunds',reviews:'manage_reviews'};
  const visibleRows = rows.filter((row) => permissions.has(targetPermission[String(row.target_tab)]));
  res.json({ notifications: visibleRows.map((row) => ({ id: row.id, eventKey: row.event_key, type: row.type, severity: row.severity, title: row.title, message: row.message, targetTab: row.target_tab, entityId: row.entity_id, isRead: Number(row.is_read) !== 0, createdAt: row.created_at })), unreadCount: visibleRows.filter((row) => Number(row.is_read) === 0).length });
}));
app.patch('/api/admin/notifications/:notificationId/read', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'manage_notifications');
  const exists = await database.get('SELECT id FROM admin_notifications WHERE id=?', req.params.notificationId);
  if (!exists) fail(404, 'Notification not found');
  await database.run(
    'INSERT INTO admin_notification_reads (notification_id,user_id) VALUES (?,?) ON CONFLICT (notification_id, user_id) DO NOTHING',
    req.params.notificationId,
    req.user!.id
  );
  res.json({ success: true });
}));
app.post('/api/admin/notifications/read-all', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'manage_notifications');
  await collectAdminNotifications();
  await database.run(
    'INSERT INTO admin_notification_reads (notification_id,user_id) SELECT id, ? FROM admin_notifications WHERE 1=1 ON CONFLICT (notification_id, user_id) DO NOTHING',
    req.user!.id
  );
  res.json({ success: true });
}));

const notificationPreferenceDefaults = { orders: true, inventory: true, customers: true, returns: true, refunds: true, inquiries: true };
app.get('/api/admin/notification-preferences', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'manage_notifications');
  const row = await database.get<{ preferences_json: string; updated_at: string }>('SELECT preferences_json, updated_at FROM admin_notification_preferences WHERE user_id=?', req.user!.id);
  let preferences = notificationPreferenceDefaults;
  if (row) {
    try { preferences = { ...notificationPreferenceDefaults, ...JSON.parse(row.preferences_json) }; } catch { /* keep safe defaults */ }
  }
  res.json({ preferences, updatedAt: row?.updated_at ?? null });
}));
app.put('/api/admin/notification-preferences', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'manage_notifications');
  const input = req.body?.preferences;
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail(400, 'Notification preferences must be an object');
  const preferences = { ...notificationPreferenceDefaults };
  for (const key of Object.keys(notificationPreferenceDefaults) as (keyof typeof notificationPreferenceDefaults)[]) {
    if (typeof input[key] !== 'boolean') fail(400, `Notification preference ${key} must be true or false`);
    preferences[key] = input[key];
  }
  const updatedAt = new Date().toISOString();
  await database.run(`INSERT INTO admin_notification_preferences(user_id,preferences_json,updated_at) VALUES(?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET preferences_json=excluded.preferences_json,updated_at=excluded.updated_at`,
    req.user!.id, JSON.stringify(preferences), updatedAt);
  await recordAdminActivity(req, 'update', 'notification_preferences', req.user!.id);
  res.json({ preferences, updatedAt });
}));

app.get(
  '/api/admin/diagnostics/stage3-preflight',
  noCacheDiagnosticHeaders,
  requireAuth,
  (req: AuthenticatedRequest, res: Response, next: NextFunction) =>
    stage3PreflightRateLimit(req, res, next),
  asyncRoute(async (req: AuthenticatedRequest, res: Response) => {
    if (req.user?.role !== 'admin' || req.user?.staffRole !== 'super_admin') {
      fail(403, 'Super Admin access is required');
    }

    try {
      const report = await runStage3PreflightDiagnostics({
        db: database,
        readEnv: environmentValue,
        razorpayMode,
        usesLegacyCmsSettingsSchema
      });
      res.json(report);
    } catch (error) {
      const safeMessage = scrubDiagnosticText(error, environmentValue);
      res.status(500).json({
        ok: false,
        readOnly: true,
        writesExecuted: 0,
        razorpayMode,
        error: safeMessage || 'Stage 3 preflight verification failed.'
      });
    }
  })
);

app.get('/api/admin/loyalty', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'manage_customers');
  const customers = await database.all<{id:string;name:string;email:string;phone:string;club_tier:string;club_points:number;created_at:string}>(`SELECT id,name,email,phone,club_tier,club_points,created_at FROM users
    WHERE role='customer' ORDER BY club_points DESC, created_at DESC LIMIT 500`);
  const ledgerRows = await database.all<Record<string, unknown>>(`SELECT l.id,l.user_id AS "userId",u.name AS "customerName",u.email AS "customerEmail",l.delta,l.balance_after AS "balanceAfter",l.reason,l.note,l.actor_id AS "actorId",l.created_at AS "createdAt"
    FROM loyalty_ledger l JOIN users u ON u.id=l.user_id ORDER BY l.created_at DESC LIMIT 200`);
  const ledger = ledgerRows.map((entry) => ({
    ...entry,
    delta: Number(entry.delta ?? 0),
    balanceAfter: Number(entry.balanceAfter ?? 0)
  }));
  res.json({ customers: customers.map((c) => ({ id:c.id,name:c.name,email:c.email.endsWith('@phone.vyora.invalid')?'':c.email,phone:c.phone,tier:c.club_tier,points:Number(c.club_points||0),joined:c.created_at })), ledger });
}));
app.post('/api/admin/loyalty/adjust', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'manage_customers');
  const customerId = typeof req.body?.customerId === 'string' ? req.body.customerId : '';
  const delta = Number(req.body?.delta);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
  if (!customerId || !Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 100000 || reason.length < 3 || reason.length > 120 || note.length > 500) fail(400, 'Enter a customer, a point change between -100,000 and 100,000, and a reason.');
  const customer = await database.get<{id:string;club_points:number}>("SELECT id,club_points FROM users WHERE id=? AND role='customer'", customerId);
  if (!customer) return fail(404, 'Customer account not found');
  const balance = Math.max(0, Number(customer.club_points||0) + delta);
  if (balance - Number(customer.club_points||0) !== delta) fail(400, 'Points cannot be reduced below zero');
  const id = randomUUID();
  const nowIso = new Date().toISOString();
  await database.transaction(async (tx) => {
    await tx.run('UPDATE users SET club_points=?,updated_at=? WHERE id=?', balance, nowIso, customerId);
    await tx.run('INSERT INTO loyalty_ledger(id,user_id,delta,balance_after,reason,note,actor_id) VALUES(?,?,?,?,?,?,?)', id, customerId, delta, balance, reason, note, req.user!.id);
    await recordAdminActivity(req, 'adjust_points', 'customer_loyalty', customerId, { delta, reason });
  });
  res.status(201).json({ entry:{ id,userId:customerId,delta,balanceAfter:balance,reason,note,actorId:req.user!.id,createdAt:nowIso } });
}));
app.patch('/api/admin/loyalty/:customerId/tier', ...authenticate(async (req, res) => {
  assertStaffPermission(req, 'manage_customers');
  const tier = req.body?.tier;
  if (!['Silver', 'Gold', 'Platinum'].includes(tier)) fail(400, 'Choose Silver, Gold, or Platinum');
  const result = await database.run("UPDATE users SET club_tier=?,updated_at=? WHERE id=? AND role='customer'", tier, new Date().toISOString(), req.params.customerId);
  if (!result.changes) fail(404, 'Customer account not found');
  await recordAdminActivity(req, 'loyalty.tier_updated', 'customer_loyalty', req.params.customerId, { tier });
  res.json({ customerId: req.params.customerId, tier });
}));

interface ClassifiedOrderEntry {
  userId: string;
  order: Order;
}

interface ClassifiedCustomerRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  club_tier: string;
  created_at: string;
}

interface CompletedRefundDbRow {
  id: string;
  user_id: string;
  order_id: string;
  amount: number;
  payment_id: string | null;
  gateway_refund_id: string | null;
  idempotency_key: string | null;
  completed_at: string | null;
}

const loadDemoPaymentIntentOrderIds = async (): Promise<Set<string>> => {
  const rows = await database.all<{
    razorpay_order_id: string;
    order_id: string | null;
    payment_id: string | null;
    data_json: string | null;
  }>(`
    SELECT razorpay_order_id, order_id, payment_id, data_json
    FROM payment_intents
    WHERE order_id IS NOT NULL
      AND (
        razorpay_order_id LIKE 'order_sim_vy_%'
        OR razorpay_order_id LIKE 'order_sim_qa_%'
        OR payment_id LIKE 'pay_sim_vy_%'
        OR payment_id LIKE 'pay_sim_qa_%'
        OR data_json LIKE '%demoSeed%'
      )
  `);
  const ids = new Set<string>();
  for (const row of rows) {
    if (!row.order_id) continue;
    let hasDemoMeta = false;
    if (row.data_json) {
      try {
        hasDemoMeta = isDemoOrderMetadata(JSON.parse(row.data_json) as Record<string, unknown>);
      } catch {
        hasDemoMeta = false;
      }
    }
    if (
      hasDemoMeta ||
      isDemoPaymentReference(row.razorpay_order_id) ||
      isDemoPaymentReference(row.payment_id)
    ) {
      ids.add(row.order_id);
    }
  }
  return ids;
};

const loadClassifiedFinancialEntities = async () => {
  const [demoPaymentIntentOrderIds, allUsers, orderRows] = await Promise.all([
    loadDemoPaymentIntentOrderIds(),
    database.all<ClassifiedCustomerRow & { role: string }>(`
      SELECT id, name, email, phone, club_tier, created_at, role
      FROM users
      ORDER BY created_at DESC
    `),
    database.all<{
      id: string;
      user_id: string;
      data_json: string;
      created_at: string;
      user_name: string | null;
      user_email: string | null;
      user_phone: string | null;
    }>(`
      SELECT o.id, o.user_id, o.data_json, o.created_at, u.name AS user_name, u.email AS user_email, u.phone AS user_phone
      FROM orders o
      LEFT JOIN users u ON u.id = o.user_id
      ORDER BY o.created_at DESC
    `)
  ]);

  const demoUserIds = new Set<string>();
  const genuineCustomers: ClassifiedCustomerRow[] = [];
  const demoCustomers: ClassifiedCustomerRow[] = [];
  for (const user of allUsers) {
    const isDemo = isDemoUserRecord({ id: user.id, email: user.email });
    if (isDemo) {
      demoUserIds.add(user.id);
    }
    if (user.role === 'customer') {
      const customerEntry: ClassifiedCustomerRow = {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        club_tier: user.club_tier,
        created_at: user.created_at
      };
      if (isDemo) demoCustomers.push(customerEntry);
      else genuineCustomers.push(customerEntry);
    }
  }

  const seenOrderIds = new Set<string>();
  const genuineOrders: ClassifiedOrderEntry[] = [];
  const demoOrders: ClassifiedOrderEntry[] = [];
  const demoOrderIds = new Set<string>();

  for (const row of orderRows) {
    if (row.id && seenOrderIds.has(row.id)) continue;
    const order = hydrateOrder(row.data_json, row.created_at, {
      name: row.user_name,
      email: row.user_email,
      phone: row.user_phone
    });
    const orderKey = order.id || row.id;
    if (orderKey) {
      if (seenOrderIds.has(orderKey)) continue;
      seenOrderIds.add(orderKey);
    }
    const isDemo = isDemoOrderRecord({
      order,
      userId: row.user_id,
      userEmail: row.user_email,
      demoPaymentIntentOrderIds,
      demoUserIds
    });
    const entry: ClassifiedOrderEntry = { userId: row.user_id, order };
    if (isDemo) {
      demoOrders.push(entry);
      if (orderKey) demoOrderIds.add(orderKey);
    } else {
      genuineOrders.push(entry);
    }
  }

  return {
    demoPaymentIntentOrderIds,
    demoUserIds,
    demoOrderIds,
    genuineCustomers,
    demoCustomers,
    genuineOrders,
    demoOrders
  };
};

const loadClassifiedCompletedRefunds = async (context: {
  demoOrderIds: ReadonlySet<string>;
  demoUserIds: ReadonlySet<string>;
}) => {
  const rows = await database.all<CompletedRefundDbRow>(`
    SELECT
      id,
      user_id,
      order_id,
      amount,
      payment_id,
      gateway_refund_id,
      idempotency_key,
      COALESCE(completed_at, updated_at, created_at) AS completed_at
    FROM refund_records
    WHERE status IN ('successful', 'manually_completed')
  `);
  const seenRefundIds = new Set<string>();
  const genuineRefunds: CompletedRefundDbRow[] = [];
  const demoRefunds: CompletedRefundDbRow[] = [];
  for (const row of rows) {
    if (row.id && seenRefundIds.has(row.id)) continue;
    if (row.id) seenRefundIds.add(row.id);
    if (isDemoRefundRecord(row, context)) {
      demoRefunds.push(row);
    } else {
      genuineRefunds.push(row);
    }
  }
  return { genuineRefunds, demoRefunds };
};

const buildBusinessInsightForOrders = (orders: Order[], emptyObservation: string) => {
  const monthly = new Map<string, { month: string; revenue: number; orders: number }>();
  const now = new Date();
  for (let i = 11; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    monthly.set(key, { month: key, revenue: 0, orders: 0 });
  }
  for (const order of orders) {
    const time = parseOrderTimeMs(order);
    if (!time) continue;
    const d = new Date(time);
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const m = monthly.get(key);
    if (m) {
      m.orders += 1;
      if (order.status !== 'cancelled') m.revenue = roundCurrency(m.revenue + Number(order.total || 0));
    }
  }
  const series = Array.from(monthly.values());
  const recent = series.slice(-6);
  const n = recent.length;
  const meanX = (n - 1) / 2;
  const meanY = n ? recent.reduce((s, p) => s + p.revenue, 0) / n : 0;
  const denom = recent.reduce((s, _, i) => s + (i - meanX) ** 2, 0);
  const slope = denom ? recent.reduce((s, p, i) => s + (i - meanX) * (p.revenue - meanY), 0) / denom : 0;
  const forecast = Array.from({ length: 3 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i + 1, 1));
    return {
      month: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
      forecastRevenue: Math.max(0, Math.round(meanY + slope * (n - meanX + i + 1)))
    };
  });
  const current = series[series.length - 1] || { revenue: 0, orders: 0 };
  const previous = series[series.length - 2] || { revenue: 0, orders: 0 };
  const recognizedOrders = orders.filter((order) => order.status !== 'cancelled');
  const allTimeRevenue = roundCurrency(recognizedOrders.reduce((sum, order) => sum + Number(order.total || 0), 0));
  return {
    generatedAt: new Date().toISOString(),
    source: isPostgres ? 'PostgreSQL order records; linear trend projection' : 'SQLite order records; linear trend projection',
    metrics: {
      allTimeRevenue,
      allTimeOrders: orders.length,
      averageOrderValue: recognizedOrders.length ? roundCurrency(allTimeRevenue / recognizedOrders.length) : 0,
      latestMonthRevenue: current.revenue,
      previousMonthRevenue: previous.revenue,
      latestMonthOrders: current.orders
    },
    monthly: series,
    forecast,
    observations: orders.length ? [] : [emptyObservation]
  };
};

const parseTimestampMs = (value?: string | null): number => {
  if (!value) return 0;
  const iso = sqliteTimestampToIso(value) || value;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
};

const sortOrderModelsNewestFirst = (orders: Order[]): Order[] =>
  [...orders].sort((a, b) => parseOrderTimeMs(b) - parseOrderTimeMs(a));

const sortClassifiedOrdersNewestFirst = (entries: ClassifiedOrderEntry[]): ClassifiedOrderEntry[] =>
  [...entries].sort((a, b) => parseOrderTimeMs(b.order) - parseOrderTimeMs(a.order));

const sortCustomersNewestFirst = (rows: ClassifiedCustomerRow[]): ClassifiedCustomerRow[] =>
  [...rows].sort((a, b) => parseTimestampMs(b.created_at) - parseTimestampMs(a.created_at));

const buildBusinessInsight = async () => {
  const { genuineOrders, demoOrders } = await loadClassifiedFinancialEntities();
  const genuineOrderModels = genuineOrders.map((entry) => entry.order);
  const demoOrderModels = demoOrders.map((entry) => entry.order);
  const allOrderModels = sortOrderModelsNewestFirst([...genuineOrderModels, ...demoOrderModels]);
  return {
    all: buildBusinessInsightForOrders(
      allOrderModels,
      'No order records are available yet; projections will appear after recorded sales.'
    ),
    genuine: buildBusinessInsightForOrders(
      genuineOrderModels,
      'No customer order records are available yet; projections will appear after recorded sales.'
    ),
    demo: buildBusinessInsightForOrders(
      demoOrderModels,
      'No test order records are currently present.'
    )
  };
};

app.get('/api/admin/insights', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'view_advanced_analytics');
  const { all, genuine, demo } = await buildBusinessInsight();
  const rawSnapshots = await database.all<{ id: string; granularity: string; metrics: string; createdBy: string; createdAt: string }>(
    'SELECT id,granularity,metrics_json AS metrics,created_by AS "createdBy",created_at AS "createdAt" FROM insight_snapshots ORDER BY created_at DESC LIMIT 30'
  );
  const allSnapshots: { id: string; granularity: string; metrics: unknown; createdBy: string; createdAt: string }[] = [];
  const genuineSnapshots: { id: string; granularity: string; metrics: unknown; createdBy: string; createdAt: string }[] = [];
  const demoSnapshots: { id: string; granularity: string; metrics: unknown; createdBy: string; createdAt: string }[] = [];
  for (const s of rawSnapshots) {
    let parsedMetrics: unknown = {};
    try {
      parsedMetrics = JSON.parse(s.metrics);
    } catch {
      parsedMetrics = {};
    }
    const item = { ...s, metrics: parsedMetrics };
    allSnapshots.push(item);
    if (isDemoInsightSnapshotRecord(item)) {
      demoSnapshots.push(item);
    } else {
      genuineSnapshots.push(item);
    }
  }
  res.json({
    insights: all,
    snapshots: allSnapshots,
    dataScope: 'all_records',
    genuineMetrics: {
      insights: genuine,
      snapshots: genuineSnapshots
    },
    demoMetrics: {
      insights: demo,
      snapshots: demoSnapshots
    }
  });
}));

app.post('/api/admin/insights/snapshots', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'view_advanced_analytics');
  const granularity = req.body?.granularity;
  if (granularity !== 'weekly' && granularity !== 'monthly') fail(400, 'Snapshot cadence must be weekly or monthly');
  const { all } = await buildBusinessInsight();
  const id = randomUUID();
  await database.run(
    'INSERT INTO insight_snapshots(id,granularity,metrics_json,created_by) VALUES(?,?,?,?)',
    id,
    granularity,
    JSON.stringify(all),
    req.user!.id
  );
  await recordAdminActivity(req, 'save_snapshot', 'business_insights', id, { granularity });
  res.status(201).json({ snapshot: { id, granularity, metrics: all, createdBy: req.user!.id, createdAt: new Date().toISOString() } });
}));

interface CouponUsageDbRow {
  id: string;
  coupon_code: string;
  order_id: string;
  user_id: string;
  customer_email: string;
  discount_amount: number;
  order_total: number;
  used_at: string;
}

const aggregateCampaignPerformance = (rows: CouponUsageDbRow[]) => {
  const seenUsageIds = new Set<string>();
  const seenOrderCodeKeys = new Set<string>();
  const byCode = new Map<string, {
    code: string;
    redemptions: number;
    discountGiven: number;
    attributedOrderValue: number;
    customerIds: Set<string>;
    lastUsedAt: string | null;
  }>();
  const totalCustomerIds = new Set<string>();
  let totalRedemptions = 0;
  let totalDiscountGiven = 0;
  let totalAttributedOrderValue = 0;

  for (const row of rows) {
    if (row.id) {
      if (seenUsageIds.has(row.id)) continue;
      seenUsageIds.add(row.id);
    }
    const code = String(row.coupon_code || '').trim().toUpperCase();
    if (!code) continue;
    if (row.order_id) {
      const orderCodeKey = `${row.order_id}::${code}`;
      if (seenOrderCodeKeys.has(orderCodeKey)) continue;
      seenOrderCodeKeys.add(orderCodeKey);
    }

    const discountAmount = Number(row.discount_amount || 0);
    const orderTotal = Number(row.order_total || 0);
    const entry = byCode.get(code) || {
      code,
      redemptions: 0,
      discountGiven: 0,
      attributedOrderValue: 0,
      customerIds: new Set<string>(),
      lastUsedAt: null
    };
    entry.redemptions += 1;
    entry.discountGiven = roundCurrency(entry.discountGiven + discountAmount);
    entry.attributedOrderValue = roundCurrency(entry.attributedOrderValue + orderTotal);
    if (row.user_id) {
      entry.customerIds.add(row.user_id);
      totalCustomerIds.add(row.user_id);
    }
    const usedAtIso = sqliteTimestampToIso(row.used_at) || row.used_at || null;
    if (usedAtIso && (!entry.lastUsedAt || usedAtIso > entry.lastUsedAt)) {
      entry.lastUsedAt = usedAtIso;
    }
    byCode.set(code, entry);

    totalRedemptions += 1;
    totalDiscountGiven = roundCurrency(totalDiscountGiven + discountAmount);
    totalAttributedOrderValue = roundCurrency(totalAttributedOrderValue + orderTotal);
  }

  const campaigns = Array.from(byCode.values())
    .map(({ customerIds, ...rest }) => ({
      ...rest,
      customers: customerIds.size
    }))
    .sort((a, b) => b.redemptions - a.redemptions || b.attributedOrderValue - a.attributedOrderValue || a.code.localeCompare(b.code));

  return {
    campaigns,
    summary: {
      redemptions: totalRedemptions,
      discountGiven: totalDiscountGiven,
      attributedOrderValue: totalAttributedOrderValue,
      customers: totalCustomerIds.size
    }
  };
};

app.get('/api/admin/campaign-performance', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'manage_campaigns');
  const [{ demoOrderIds, demoUserIds }, usageRows] = await Promise.all([
    loadClassifiedFinancialEntities(),
    database.all<CouponUsageDbRow>(
      'SELECT id, coupon_code, order_id, user_id, customer_email, discount_amount, order_total, used_at FROM coupon_usages'
    )
  ]);

  const genuineUsages: CouponUsageDbRow[] = [];
  const demoUsages: CouponUsageDbRow[] = [];
  for (const row of usageRows) {
    if (isDemoCouponUsageRecord(row, { demoOrderIds, demoUserIds })) {
      demoUsages.push(row);
    } else {
      genuineUsages.push(row);
    }
  }

  const allResult = aggregateCampaignPerformance(usageRows);
  const genuineResult = aggregateCampaignPerformance(genuineUsages);
  const demoResult = aggregateCampaignPerformance(demoUsages);

  res.json({
    campaigns: allResult.campaigns,
    summary: allResult.summary,
    attributionSource: 'Coupon redemption records linked to orders',
    dataScope: 'all_records',
    genuineMetrics: genuineResult,
    demoMetrics: demoResult
  });
}));

app.get('/api/admin/content/publications', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'manage_cms');
  const history=await database.all('SELECT id,content_key AS "contentKey",action,actor_id AS "actorId",created_at AS "createdAt" FROM cms_publication_history ORDER BY created_at DESC LIMIT 100');
  const bannerRows=await database.all<{id:string;data_json:string}>('SELECT id,data_json FROM home_banners ORDER BY position');
  const now=Date.now();const schedules=bannerRows.map((row)=>{const banner=JSON.parse(row.data_json) as Record<string,unknown>;const starts=typeof banner.startsAt==='string'?Date.parse(banner.startsAt):NaN;const ends=typeof banner.endsAt==='string'?Date.parse(banner.endsAt):NaN;const state=banner.active===false?'paused':Number.isFinite(starts)&&starts>now?'scheduled':Number.isFinite(ends)&&ends<=now?'expired':'live';return {id:row.id,title:banner.title||row.id,state,startsAt:banner.startsAt||null,endsAt:banner.endsAt||null};});
  res.json({history,schedules});
}));

app.get('/api/admin/search', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'view_overview');
  const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
  if (query.length < 2) return res.json({ results: [] });
  const safeQuery = query.replace(/[\\%_]/g, '');
  if (safeQuery.length < 2) return res.json({ results: [] });
  const like = `%${safeQuery}%`;
  const likeExpr = likeOp();
  const permissions = new Set(effectiveStaffPermissions(req.user!));
  const results: {type:string;id:string;label:string;detail?:string;targetTab:string}[] = [];
  if (permissions.has('manage_products')) for (const row of await database.all<{id:string;name:string;sku:string|null}>(`SELECT id,name,sku FROM products WHERE name ${likeExpr} ? OR id ${likeExpr} ? OR sku ${likeExpr} ? LIMIT 8`, like, like, like)) results.push({type:'Product',id:row.id,label:row.name,detail:row.sku||row.id,targetTab:'products'});
  if (permissions.has('manage_orders')) for (const row of await database.all<{id:string;status:string}>(`SELECT id,status FROM orders WHERE id ${likeExpr} ? ORDER BY created_at DESC LIMIT 8`, like)) results.push({type:'Order',id:row.id,label:`Order ${row.id}`,detail:row.status,targetTab:'orders'});
  if (permissions.has('manage_customers')) for (const row of await database.all<{id:string;name:string}>(`SELECT id,name FROM users WHERE role='customer' AND (name ${likeExpr} ? OR id ${likeExpr} ?) LIMIT 8`, like, like)) results.push({type:'Customer',id:row.id,label:row.name,detail:row.id,targetTab:'customers'});
  if (permissions.has('manage_coupons')) for (const row of await database.all<{code:string}>(`SELECT code FROM coupons WHERE code ${likeExpr} ? LIMIT 8`, like)) results.push({type:'Coupon',id:row.code,label:row.code,targetTab:'coupons'});
  if (permissions.has('manage_contact')) for (const row of await database.all<{id:string;subject:string;status:string}>(`SELECT id,subject,status FROM contact_inquiries WHERE subject ${likeExpr} ? OR id ${likeExpr} ? LIMIT 8`, like, like)) results.push({type:'Inquiry',id:row.id,label:row.subject||'Contact inquiry',detail:row.status,targetTab:'contact'});
  if (permissions.has('manage_reviews')) for (const row of await database.all<{id:string;user_name:string;title:string;status:string}>(`SELECT id,user_name,title,status FROM product_reviews WHERE title ${likeExpr} ? OR user_name ${likeExpr} ? OR product_id ${likeExpr} ? LIMIT 8`, like, like, like)) results.push({type:'Review',id:row.id,label:row.title||row.user_name,detail:row.status,targetTab:'reviews'});
  if (permissions.has('manage_cms')) for (const row of await searchCmsSettings(like)) results.push({type:'CMS content',id:row.key,label:row.key,targetTab:'siteContent'});
  res.json({results:results.slice(0,30)});
}));

app.get('/api/admin/audit-logs', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') {
    fail(403, 'Administrator access is required');
  }
  assertStaffPermission(req, 'view_audit_logs');

  const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number.parseInt(String(req.query.pageSize || '20'), 10) || 20)
  );

  const action = String(req.query.action || '').trim();
  const entity = String(req.query.entity || '').trim();
  const actorId = String(req.query.actorId || '').trim();
  const resultFilter = String(req.query.result || '').trim().toLowerCase();
  const search = String(req.query.search || '').trim();
  const fromDate = String(req.query.from || '').trim();
  const toDate = String(req.query.to || '').trim();

  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (action) {
    conditions.push('action = ?');
    params.push(action);
  }

  if (entity) {
    conditions.push('target_entity = ?');
    params.push(entity);
  }

  if (actorId) {
    conditions.push('actor_id = ?');
    params.push(actorId);
  }

  if (resultFilter === 'failure') {
    conditions.push("action = 'login.failed'");
  } else if (resultFilter === 'success') {
    conditions.push("action <> 'login.failed'");
  }

  if (search) {
    const pattern = `%${search}%`;
    const op = likeOp();
    conditions.push(
      `(actor_name ${op} ? OR actor_role ${op} ? OR action ${op} ? OR target_entity ${op} ? OR target_id ${op} ? OR ip_address ${op} ? OR metadata_json ${op} ?)`
    );
    params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern);
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
    const parsedFrom = Date.parse(`${fromDate}T00:00:00.000Z`);
    if (Number.isFinite(parsedFrom)) {
      conditions.push('created_at >= ?');
      params.push(new Date(parsedFrom).toISOString());
    }
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    const parsedTo = Date.parse(`${toDate}T23:59:59.999Z`);
    if (Number.isFinite(parsedTo)) {
      conditions.push('created_at <= ?');
      params.push(new Date(parsedTo).toISOString());
    }
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const totalRow = await database.get<{ total: number | string }>(
    `SELECT COUNT(*) AS total FROM audit_logs ${where}`,
    ...params
  );

  const rows = await database.all<{
    id: string;
    actor_id: string;
    actor_name: string;
    actor_role: string;
    action: string;
    target_entity: string;
    target_id: string;
    metadata_json: string;
    ip_address: string;
    created_at: string;
  }>(
    `
      SELECT id, actor_id, actor_name, actor_role, action,
             target_entity, target_id, metadata_json, ip_address, created_at
      FROM audit_logs
      ${where}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `,
    ...params,
    pageSize,
    (page - 1) * pageSize
  );

  const logs = rows.map((row) => {
    let metadata: Record<string, unknown> = {};

    try {
      const parsed: unknown = JSON.parse(row.metadata_json || '{}');
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        metadata = parsed as Record<string, unknown>;
      }
    } catch {
      metadata = {};
    }

    return {
      id: row.id,
      actorId: row.actor_id,
      actorName: row.actor_name,
      actorRole: row.actor_role,
      action: row.action,
      targetEntity: row.target_entity,
      targetId: row.target_id,
      result: row.action === 'login.failed' ? 'failure' : 'success',
      metadata,
      ipAddress: row.ip_address || '',
      createdAt: row.created_at
    };
  });

  const actors = await database.all<{ id: string; name: string }>(`
    SELECT DISTINCT actor_id AS id, actor_name AS name
    FROM audit_logs
    ORDER BY actor_name
  `);

  const actions = (
    await database.all<{ action: string }>(`
      SELECT DISTINCT action FROM audit_logs ORDER BY action
    `)
  ).map((row) => row.action);

  const entities = (
    await database.all<{ target_entity: string }>(`
      SELECT DISTINCT target_entity FROM audit_logs ORDER BY target_entity
    `)
  ).map((row) => row.target_entity);

  res.json({
    logs,
    total: Number(totalRow?.total || 0),
    page,
    pageSize,
    actors,
    actions,
    entities
  });
}));

const isHttpsRequest = (req: Request) =>
  req.secure ||
  ((req.get('origin') || '').startsWith('https://') &&
    (req.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase() === 'https');

// Same-site Vite/API traffic uses Lax. Cross-site deployments must opt in explicitly;
// Partitioned is only valid with Secure + SameSite=None.
const cookieAttributes = (req: Request) => {
  const sameSiteSetting = process.env.SESSION_COOKIE_SAMESITE?.toLowerCase();
  if (isHttpsRequest(req)) {
    return sameSiteSetting === 'lax' ? 'SameSite=Lax; Secure' : 'SameSite=None; Secure; Partitioned';
  }
  return 'SameSite=Lax';
};

const setSessionCookie = (req: Request, res: Response, token: string) => {
  res.setHeader(
    'Set-Cookie',
    `${sessionCookie}=${token}; HttpOnly; ${cookieAttributes(req)}; Path=/; Max-Age=${Math.floor(sessionLifetimeMs / 1000)}`
  );
};

const clearSessionCookie = (req: Request, res: Response) => {
  res.setHeader('Set-Cookie', `${sessionCookie}=; HttpOnly; ${cookieAttributes(req)}; Path=/; Max-Age=0`);
};

const issueSession = async (userId: string, req: Request, res: Response): Promise<string> => {
  const previousToken = getSessionToken(req);
  if (previousToken) {
    await database.run('DELETE FROM sessions WHERE token_hash = ?', hashToken(previousToken));
  }
  const token = randomBytes(32).toString('hex');
  await database.run(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
    hashToken(token),
    userId,
    Date.now() + sessionLifetimeMs
  );
  setSessionCookie(req, res, token);
  return token;
};

type RateLimitBucket = { count: number; resetAt: number };
const rateLimiterStores: Map<string, RateLimitBucket>[] = [];

const createRateLimiter = ({
  windowMs,
  maxRequests,
  message,
  keyGenerator,
  maxBuckets = 10_000
}: {
  windowMs: number;
  maxRequests: number;
  message: string;
  keyGenerator?: (req: AuthenticatedRequest) => string | Promise<string>;
  maxBuckets?: number;
}) => {
  const buckets = new Map<string, RateLimitBucket>();
  rateLimiterStores.push(buckets);

  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const now = Date.now();
      if (buckets.size >= maxBuckets) {
        for (const [bucketKey, entry] of buckets) {
          if (entry.resetAt <= now) buckets.delete(bucketKey);
        }
        if (buckets.size >= maxBuckets) {
          const oldestKey = buckets.keys().next().value;
          if (oldestKey !== undefined) buckets.delete(oldestKey);
        }
      }

      const key = keyGenerator ? await keyGenerator(req) : resolveClientIp(req);
      const existing = buckets.get(key);
      let bucket: RateLimitBucket;
      if (!existing || existing.resetAt <= now) {
        bucket = { count: 1, resetAt: now + windowMs };
        buckets.set(key, bucket);
      } else {
        existing.count += 1;
        bucket = existing;
      }

      const remaining = Math.max(0, maxRequests - bucket.count);
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(remaining));
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));

      if (bucket.count > maxRequests) {
        const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
        res.setHeader('Retry-After', String(retryAfterSeconds));
        return next(Object.assign(new Error(message), { status: 429 }));
      }
      return next();
    } catch (error) {
      return next(error);
    }
  };
};

const MAX_LOGIN_FAILURES_PER_ACCOUNT = 5;
const ACCOUNT_LOCKOUT_MS = 15 * 60 * 1000;
type AccountFailureRecord = { count: number; lockedUntil: number };
const accountLoginFailures = new Map<string, AccountFailureRecord>();

const clearAccountLoginFailures = (userId: string) => {
  accountLoginFailures.delete(userId);
};

const getAccountLockRemainingSeconds = (userId: string): number => {
  const entry = accountLoginFailures.get(userId);
  if (!entry) return 0;
  const now = Date.now();
  if (entry.lockedUntil > now) {
    return Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000));
  }
  if (entry.lockedUntil > 0 && entry.lockedUntil <= now) {
    accountLoginFailures.delete(userId);
  }
  return 0;
};

const recordAccountLoginFailure = (userId: string): { locked: boolean; retryAfterSeconds: number } => {
  const now = Date.now();
  const existing = accountLoginFailures.get(userId);
  const nextCount = (!existing || (existing.lockedUntil > 0 && existing.lockedUntil <= now)) ? 1 : existing.count + 1;
  if (nextCount >= MAX_LOGIN_FAILURES_PER_ACCOUNT) {
    const lockedUntil = now + ACCOUNT_LOCKOUT_MS;
    accountLoginFailures.set(userId, { count: nextCount, lockedUntil });
    return { locked: true, retryAfterSeconds: Math.ceil(ACCOUNT_LOCKOUT_MS / 1000) };
  }
  accountLoginFailures.set(userId, { count: nextCount, lockedUntil: 0 });
  return { locked: false, retryAfterSeconds: 0 };
};

setInterval(() => {
  const now = Date.now();
  for (const store of rateLimiterStores) {
    for (const [key, entry] of store) {
      if (entry.resetAt <= now) store.delete(key);
    }
  }
  for (const [userId, entry] of accountLoginFailures) {
    if (entry.lockedUntil > 0 && entry.lockedUntil <= now) accountLoginFailures.delete(userId);
  }
}, 5 * 60 * 1000).unref();

const authRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  message: 'Too many sign-in attempts. Try again later.'
});

const contactInquiryRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 5,
  message: 'Too many contact inquiries submitted. Please wait a few minutes and try again.'
});

const newsletterSubscribeRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  message: 'Too many newsletter subscription attempts. Please wait a few minutes and try again.'
});

const couponValidateRateLimit = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxRequests: 25,
  message: 'Too many coupon validation attempts. Please wait a few minutes and try again.',
  keyGenerator: async (req) => {
    const token = getSessionToken(req);
    const user = token ? await getSessionUser(req) : null;
    return user ? `user:${user.id}` : `ip:${resolveClientIp(req)}`;
  }
});

const returnRequestRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  message: 'Too many return requests submitted in a short period. Please try again shortly.',
  keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : `ip:${resolveClientIp(req)}`)
});

const reviewSubmitRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  message: 'Too many reviews submitted in a short period. Please wait a few minutes before submitting another review.',
  keyGenerator: async (req) => {
    const user = await getSessionUser(req);
    return user ? `user:${user.id}` : `ip:${resolveClientIp(req)}`;
  }
});

const reviewHelpfulRateLimit = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxRequests: 30,
  message: 'Too many helpful votes in a short period. Please try again shortly.',
  keyGenerator: (req) => `ip:${resolveClientIp(req)}`
});

const stage3PreflightRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  message: 'Too many Stage 3 preflight diagnostic requests. Please wait a few minutes and try again.',
  keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : `ip:${resolveClientIp(req)}`)
});

const notificationTestRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 15,
  message: 'Too many notification connectivity tests requested. Please wait a few minutes and try again.',
  keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : `ip:${resolveClientIp(req)}`)
});

const whatsappWebhookRateLimit = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 120,
  message: 'Too many WhatsApp webhook requests. Please slow down and retry.',
  keyGenerator: (req) => `ip:${resolveClientIp(req)}`
});

type ProductDbRow = {
  id: string;
  stock: number;
  sku: string | null;
  is_active: number | null;
  low_stock_threshold: number | null;
  updated_at: string | null;
  data_json: string;
};

const hydrateProductRow = (row: ProductDbRow): Product => {
  const parsed = JSON.parse(row.data_json) as Product;
  const threshold =
    row.low_stock_threshold !== null && row.low_stock_threshold !== undefined
      ? Number(row.low_stock_threshold)
      : (parsed.lowStockThreshold ?? 10);
  const isActive =
    row.is_active !== null && row.is_active !== undefined
      ? row.is_active !== 0
      : parsed.isActive !== false;
  const updatedAt = row.updated_at || parsed.updatedAt || undefined;
  return enrichProductImages({
    ...parsed,
    sku: row.sku || parsed.sku || '',
    isActive,
    lowStockThreshold: threshold,
    stockQuantity: Number(row.stock),
    inStock: Number(row.stock) > 0,
    updatedAt
  });
};

const generateUniqueSku = async (category: string): Promise<string> => {
  const prefix = category.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || 'ITEM';
  for (let i = 0; i < 20; i++) {
    const suffix = randomBytes(3).toString('hex').toUpperCase();
    const candidate = `VY-${prefix}-${suffix}`;
    const exists = await database.get(`SELECT id FROM products WHERE ${eqNoCase('sku')}`, candidate);
    if (!exists) return candidate;
  }
  return `VY-${prefix}-${Date.now().toString(36).toUpperCase()}`;
};

const recordInventoryLog = async (entry: {
  productId: string;
  sku: string;
  productName: string;
  previousQuantity: number;
  adjustedQuantity: number;
  newQuantity: number;
  reason: InventoryAdjustmentReason;
  note?: string;
  adminId?: string;
  adminName?: string;
  createdAt?: string;
}): Promise<InventoryLog> => {
  const id = `INV-${randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()}`;
  const createdAt = entry.createdAt || new Date().toISOString();
  await database.run(
    `INSERT INTO inventory_logs (
      id, product_id, sku, product_name, previous_quantity, adjusted_quantity,
      new_quantity, reason, note, admin_id, admin_name, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    entry.productId,
    entry.sku,
    entry.productName,
    entry.previousQuantity,
    entry.adjustedQuantity,
    entry.newQuantity,
    entry.reason,
    entry.note || '',
    entry.adminId || '',
    entry.adminName || '',
    createdAt
  );
  return {
    id,
    productId: entry.productId,
    sku: entry.sku,
    productName: entry.productName,
    previousQuantity: entry.previousQuantity,
    adjustedQuantity: entry.adjustedQuantity,
    newQuantity: entry.newQuantity,
    reason: entry.reason,
    note: entry.note || undefined,
    adminId: entry.adminId || undefined,
    adminName: entry.adminName || undefined,
    createdAt
  };
};

app.get('/api/health', async (_req, res) => {
  const localDurability = resolvedDatabasePath.startsWith('/tmp/')
    ? 'ephemeral_tmp'
    : requestedDatabasePath
      ? 'configured_unverified'
      : 'default_local_sqlite';
  try {
    const health = await database.healthCheck();
    if (health.status !== 'connected') throw new Error('database connectivity check failed');
    return res.json({
      status: 'ok',
      testMode: testDatabaseMode,
      demoMode: demoModeEnabled,
      database: {
        provider: health.provider,
        status: health.status,
        tableCount: health.tableCount,
        databasePathConfigured: Boolean(requestedDatabaseUrl || requestedDatabasePath),
        durability: isPostgres ? 'external_postgres' : localDurability
      }
    });
  } catch {
    return res.status(503).json({
      status: 'unhealthy',
      testMode: testDatabaseMode,
      demoMode: demoModeEnabled,
      database: {
        provider: database.dialect,
        status: 'unavailable',
        databasePathConfigured: Boolean(requestedDatabaseUrl || requestedDatabasePath),
        durability: isPostgres ? 'external_postgres' : localDurability
      }
    });
  }
});

app.get('/api/products', asyncRoute(async (_req, res) => {
  const rows = await database.all<ProductDbRow>(
    'SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products WHERE COALESCE(is_active, 1) = 1'
  );
  res.json(rows.map(hydrateProductRow));
}));

type ReviewDbRow = {
  id: string;
  product_id: string;
  product_name?: string | null;
  user_id: string | null;
  user_name: string;
  user_city: string;
  rating: number;
  title: string;
  comment: string;
  verified_purchase: number;
  helpful_count: number;
  status: 'pending' | 'approved' | 'rejected' | 'hidden';
  admin_note: string;
  created_at: string;
  updated_at: string;
};

const formatReviewDate = (iso: string): string => {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Date(parsed).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

const hydrateReviewRow = (row: ReviewDbRow) => ({
  id: row.id,
  productId: row.product_id,
  ...(row.product_name ? { productName: row.product_name } : {}),
  ...(row.user_id ? { userId: row.user_id } : {}),
  userName: row.user_name,
  userCity: row.user_city,
  rating: Number(row.rating),
  date: formatReviewDate(row.created_at),
  title: row.title,
  comment: row.comment,
  verifiedPurchase: Boolean(row.verified_purchase),
  helpfulCount: Number(row.helpful_count || 0),
  status: row.status,
  adminNote: row.admin_note || '',
  createdAt: row.created_at,
  updatedAt: row.updated_at
});

const hydratePublicReviewRow = (row: ReviewDbRow) => ({
  id: row.id,
  productId: row.product_id,
  ...(row.product_name ? { productName: row.product_name } : {}),
  userName: row.user_name,
  userCity: row.user_city,
  rating: Number(row.rating),
  date: formatReviewDate(row.created_at),
  title: row.title,
  comment: row.comment,
  verifiedPurchase: Boolean(row.verified_purchase),
  helpfulCount: Number(row.helpful_count || 0),
  status: row.status,
  createdAt: row.created_at,
  updatedAt: row.updated_at
});

const syncProductReviewAggregates = async (productId: string): Promise<void> => {
  const prodRow = await database.get<{ data_json: string }>(
    'SELECT data_json FROM products WHERE id = ?',
    productId
  );
  if (!prodRow) return;
  const parsed = JSON.parse(prodRow.data_json) as Product;
  const dbRows = await database.all<{ id: string; rating: number }>(
    "SELECT id, rating FROM product_reviews WHERE product_id = ? AND status = 'approved'",
    productId
  );
  if (dbRows.length === 0) {
    const initialProd = INITIAL_PRODUCTS.find((p) => p.id === productId);
    if (initialProd) {
      parsed.rating = initialProd.rating;
      parsed.reviewCount = initialProd.reviewCount;
    } else if (parsed.reviews?.length) {
      parsed.rating = Number(
        (parsed.reviews.reduce((sum, item) => sum + Number(item.rating || 5), 0) / parsed.reviews.length).toFixed(1)
      );
      parsed.reviewCount = parsed.reviews.length;
    } else {
      parsed.rating = 0;
      parsed.reviewCount = 0;
    }
    await database.run('UPDATE products SET data_json = ? WHERE id = ?', JSON.stringify(parsed), productId);
    return;
  }
  const dbIds = new Set(dbRows.map((item) => item.id));
  const seedRatings = (parsed.reviews || [])
    .filter((item) => !dbIds.has(item.id))
    .map((item) => Number(item.rating || 5));
  const combined = [...seedRatings, ...dbRows.map((item) => Number(item.rating))];
  if (combined.length === 0) return;
  const avg = Number((combined.reduce((sum, val) => sum + val, 0) / combined.length).toFixed(1));
  parsed.rating = avg;
  parsed.reviewCount = combined.length;
  await database.run('UPDATE products SET data_json = ? WHERE id = ?', JSON.stringify(parsed), productId);
};

app.get('/api/reviews', asyncRoute(async (req, res) => {
  const productId = typeof req.query.productId === 'string' ? req.query.productId.trim().slice(0, 100) : '';
  const rows = productId
    ? await database.all<ReviewDbRow>(
        `SELECT r.*, p.name AS product_name
         FROM product_reviews r
         LEFT JOIN products p ON p.id = r.product_id
         WHERE r.product_id = ? AND r.status = 'approved'
         ORDER BY r.created_at DESC
         LIMIT 100`,
        productId
      )
    : await database.all<ReviewDbRow>(
        `SELECT r.*, p.name AS product_name
         FROM product_reviews r
         LEFT JOIN products p ON p.id = r.product_id
         WHERE r.status = 'approved'
         ORDER BY r.created_at DESC
         LIMIT 100`
      );
  res.json({ reviews: rows.map(hydratePublicReviewRow) });
}));

app.post('/api/reviews', requireAuth, reviewSubmitRateLimit, asyncRoute(async (req, res) => {
  const productId = typeof req.body.productId === 'string' ? req.body.productId.trim().slice(0, 100) : '';
  const userName = typeof req.body.userName === 'string' ? req.body.userName.trim().slice(0, 80) : '';
  const userCity = typeof req.body.userCity === 'string' && req.body.userCity.trim()
    ? req.body.userCity.trim().slice(0, 100)
    : 'India';
  const rating = Number(req.body.rating);
  const title = typeof req.body.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
  const comment = typeof req.body.comment === 'string' ? req.body.comment.trim().slice(0, 1500) : '';

  if (!productId) return fail(400, 'Select a product to review.');
  if (userName.length < 2) return fail(400, 'Enter your name (at least 2 characters).');
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail(400, 'Rating must be between 1 and 5 stars.');
  if (comment.length < 10) return fail(400, 'Please share at least 10 characters in your review.');

  const prodRow = await database.get<{ id: string; name: string }>(
    'SELECT id, name FROM products WHERE id = ? AND COALESCE(is_active, 1) = 1',
    productId
  );
  if (!prodRow) return fail(404, 'Product not found.');

  const sessionUser = (req as AuthenticatedRequest).user || await getSessionUser(req);
  let verifiedPurchase = false;
  if (sessionUser) {
    const orderRows = await database.all<{ data_json: string }>(
      "SELECT data_json FROM orders WHERE user_id = ? AND status <> 'cancelled'",
      sessionUser.id
    );
    verifiedPurchase = orderRows.some((row) => {
      try {
        const parsedOrder = JSON.parse(row.data_json) as { items?: { productId?: string }[] };
        return Array.isArray(parsedOrder.items) && parsedOrder.items.some((item) => item.productId === productId);
      } catch {
        return false;
      }
    });
  }

  const status: 'approved' | 'pending' = verifiedPurchase ? 'approved' : 'pending';
  const id = `rev-${randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();

  await database.run(
    `INSERT INTO product_reviews (
      id, product_id, user_id, user_name, user_city, rating, title, comment,
      verified_purchase, helpful_count, status, admin_note, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, '', ?, ?)`,
    id,
    productId,
    sessionUser?.id ?? null,
    userName,
    userCity,
    rating,
    title || 'Patron Experience',
    comment,
    verifiedPurchase ? 1 : 0,
    status,
    now,
    now
  );

  if (status === 'approved') {
    await syncProductReviewAggregates(productId);
  } else {
    await insertAdminNotification(
      `review:${id}:pending`,
      'review_pending',
      'info',
      'Review awaiting moderation',
      `${userName} submitted a ${rating}★ review for ${prodRow.name}.`,
      'reviews',
      id,
      now
    );
  }

  const created = (await database.get<ReviewDbRow>(
    'SELECT r.*, p.name AS product_name FROM product_reviews r LEFT JOIN products p ON p.id = r.product_id WHERE r.id = ?',
    id
  ))!;

  res.status(201).json({
    review: hydrateReviewRow(created),
    moderationMessage:
      status === 'approved'
        ? 'Thank you! Your verified review is now live on the product page.'
        : 'Thank you! Your review has been queued for concierge moderation and will publish shortly.'
  });
}));

app.post('/api/reviews/:reviewId/helpful', requireAuth, reviewHelpfulRateLimit, asyncRoute(async (req, res) => {
  const reviewId = String(req.params.reviewId || '').trim();
  if (!reviewId) return res.status(400).json({ error: 'Review ID is required.' });
  const now = new Date().toISOString();
  const updated = await database.run(
    "UPDATE product_reviews SET helpful_count = helpful_count + 1, updated_at = ? WHERE id = ? AND status = 'approved'",
    now,
    reviewId
  );
  if (updated.changes === 0) {
    return res.status(404).json({ error: 'Approved review not found.' });
  }
  const row = (await database.get<{ helpful_count: number }>(
    'SELECT helpful_count FROM product_reviews WHERE id = ?',
    reviewId
  ))!;
  res.json({ reviewId, helpfulCount: Number(row.helpful_count) });
}));

app.get('/api/categories', asyncRoute(async (_req, res) => {
  const rows = await database.all<{ id: string; label: string; description: string; image: string }>(
    `SELECT id, label, description, image FROM categories ORDER BY ${rowidCol()}`
  );
  res.json({
    categories: rows.map((row) => ({
      ...row,
      label: resolveCanonicalCategoryLabel(row.id, row.label),
      image: resolveCategoryBannerFallback(row.id, row.image)
    }))
  });
}));

app.get('/api/coupons', asyncRoute(async (_req, res) => {
  const rows = await database.all<CouponDbRow>(
    `SELECT code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at
     FROM coupons ORDER BY created_at DESC, ${rowidCol()} ASC`
  );
  const nowMs = Date.now();
  const validOffers = rows
    .map(hydrateCouponRow)
    .filter((coupon) => isCouponCurrentlyOfferValid(coupon, nowMs));
  res.json({ coupons: validOffers });
}));

app.post('/api/coupons/validate', requireAuth, couponValidateRateLimit, asyncRoute(async (req, res) => {
  try {
    const code = typeof req.body.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    if (!code) fail(400, 'Enter a coupon code');

    const rawItems = Array.isArray(req.body.items) ? req.body.items as { productId?: string; quantity?: number }[] : [];
    const cartLines: { category: string; lineTotal: number }[] = [];
    for (const item of rawItems) {
      if (!item || typeof item.productId !== 'string') continue;
      const qty = Number(item.quantity);
      if (!Number.isInteger(qty) || qty < 1 || qty > 99) continue;
      const prodRow = await database.get<{ data_json: string; is_active: number }>(
        'SELECT data_json, COALESCE(is_active, 1) AS is_active FROM products WHERE id = ?',
        item.productId
      );
      if (!prodRow || Number(prodRow.is_active) === 0) continue;
      const product = JSON.parse(prodRow.data_json) as Product;
      cartLines.push({
        category: product.category,
        lineTotal: product.discountPrice * qty
      });
    }

    const sessionUser = (req as AuthenticatedRequest).user || await getSessionUser(req);
    const result = await evaluateCouponForCart(code, cartLines, sessionUser?.id);
    res.json({
      valid: true,
      coupon: result.coupon,
      discountAmount: result.couponDiscount,
      eligibleSubtotal: result.eligibleSubtotal
    });
  } catch (error) {
    const err = error as ApiError;
    res.status(err.status || 400).json({ error: err.message || 'This coupon could not be applied' });
  }
}));

app.get('/api/payments/config', requireAuth, (_req, res) => {
  const { credentials, error } = getRazorpayCredentials();
  const simulationMode = credentials?.simulated
    ? 'internal_simulated_test'
    : (testDatabaseMode && testRazorpayMockUrl ? 'mock_http' : 'gateway');
  res.json({
    configured: Boolean(credentials),
    mode: razorpayMode,
    simulated: Boolean(credentials?.simulated),
    simulationMode,
    keyId: credentials?.keyId || null,
    diagnostics: razorpayCredentialDiagnostics,
    ...(error ? { error } : {})
  });
});

app.post('/api/payments/razorpay/order', ...authenticate(async (req, res) => {
  requireCustomerOnly(req);
  const paymentMethod = req.body.paymentMethod;
  const deliverySpeed = req.body.deliverySpeed;
  const address = req.body.address as Address;
  if (!['UPI', 'Card', 'Netbanking', 'Wallet'].includes(paymentMethod)) fail(400, 'Choose an online payment method');
  if (!['standard', 'express'].includes(deliverySpeed)) fail(400, 'Choose a valid delivery speed');
  const addressFields = ['fullName', 'phone', 'pincode', 'city', 'state', 'street'] as const;
  if (!address || typeof address !== 'object' ||
      addressFields.some((field) => typeof address[field] !== 'string' || !address[field].trim()) ||
      !['Home', 'Work'].includes(address.type) ||
      !/^\d{10,15}$/.test(address.phone.replace(/\D/g, '')) || !/^\d{6}$/.test(address.pincode)) {
    fail(400, 'A complete delivery address with a valid phone number and 6-digit postal code is required');
  }

  const { credentials, error } = getRazorpayCredentials();
  if (!credentials) {
    return res.status(503).json({
      error: `Online payments are unavailable. ${error}${isProductionEnv ? ' Please choose Cash on Delivery or try again later.' : ' After updating .env, restart the API.'}`
    });
  }
  const checkout = {
    address,
    paymentMethod,
    deliverySpeed,
    couponCode: typeof req.body.couponCode === 'string' ? req.body.couponCode : undefined,
    giftWrap: req.body.giftWrap === true
  };
  const amountPaise = await calculateCheckoutAmountPaise(req.user!.id, checkout);
  if (amountPaise < 100) fail(400, 'Online payment requires a minimum order total of ₹1');

  const gatewayOrder = await razorpayRequest('/orders', 'POST', {
    amount: amountPaise,
    currency: 'INR',
    receipt: `VYO-${randomUUID()}`,
    notes: { userId: req.user!.id, paymentMethod }
  });
  const razorpayOrderId = String(gatewayOrder.id || '');
  if (!razorpayOrderId) fail(502, 'Razorpay did not return a payment order. Please try again.');
  const nowIso = new Date().toISOString();
  await database.run(
    `INSERT INTO payment_intents (
      razorpay_order_id, user_id, amount_paise, data_json, is_simulated, provider_mode, payment_method, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    razorpayOrderId,
    req.user!.id,
    amountPaise,
    JSON.stringify(checkout),
    credentials.simulated ? 1 : 0,
    credentials.simulated ? 'simulated_razorpay_test' : 'razorpay_gateway',
    paymentMethod,
    nowIso,
    nowIso
  );
  res.status(201).json({
    razorpayOrderId,
    amount: amountPaise,
    currency: 'INR',
    keyId: credentials.keyId,
    simulated: Boolean(credentials.simulated),
    simulationMode: credentials.simulated ? 'internal_simulated_test' : (testDatabaseMode ? 'mock_http' : 'gateway')
  });
}));

const applyOrderLoyaltyPoints = async ({
  userId,
  delta,
  reason,
  note,
  actorId,
  createdAt
}: {
  userId: string;
  delta: number;
  reason: string;
  note: string;
  actorId: string;
  createdAt: string;
}): Promise<void> => {
  const roundedDelta = Math.round(delta);
  if (!userId || roundedDelta === 0) return;
  const row = await database.get<{ club_points: number | null }>(
    'SELECT club_points FROM users WHERE id = ?',
    userId
  );
  if (!row) return;
  const prevPoints = Number(row.club_points || 0);
  const nextPoints = Math.max(0, prevPoints + roundedDelta);
  const appliedDelta = nextPoints - prevPoints;
  if (appliedDelta === 0) return;
  await database.run('UPDATE users SET club_points = ?, updated_at = ? WHERE id = ?', nextPoints, createdAt, userId);
  await database.run(
    'INSERT INTO loyalty_ledger (id, user_id, delta, balance_after, reason, note, actor_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    randomUUID(),
    userId,
    appliedDelta,
    nextPoints,
    reason,
    note,
    actorId,
    createdAt
  );
};

app.post('/api/payments/simulated/complete', ...authenticate(async (req, res) => {
  requireCustomerOnly(req);
  const { credentials } = getRazorpayCredentials();
  if ((isProductionEnv && !demoModeEnabled) || razorpayMode === 'live' || !credentials?.simulated) {
    return fail(403, 'Simulated Razorpay completion is disabled in production and live payment mode.');
  }

  const razorpayOrderId = typeof req.body.razorpayOrderId === 'string' ? req.body.razorpayOrderId.trim() : '';
  const outcome = typeof req.body.outcome === 'string' ? req.body.outcome.trim() : '';
  const requestedMethod = typeof req.body.paymentMethod === 'string' ? req.body.paymentMethod.trim() : '';
  const failureReason = typeof req.body.failureReason === 'string' && req.body.failureReason.trim()
    ? req.body.failureReason.trim().slice(0, 200)
    : 'Payment authorization declined by simulated test gateway.';
  if (!razorpayOrderId) return fail(400, 'Missing simulated payment order ID');
  if (!['success', 'failure', 'pending'].includes(outcome)) return fail(400, 'Choose a valid simulated payment outcome');

  const intent = await database.get<{
    razorpay_order_id: string;
    user_id: string;
    amount_paise: number;
    data_json: string;
    status: string;
    payment_method: string;
  }>(
    `SELECT razorpay_order_id, user_id, amount_paise, data_json, status, payment_method
     FROM payment_intents
     WHERE razorpay_order_id = ? AND user_id = ?`,
    razorpayOrderId,
    req.user!.id
  );
  if (!intent) return fail(404, 'Simulated payment session not found');

  const nowIso = new Date().toISOString();
  const checkoutData = JSON.parse(intent.data_json) as {
    address: Address;
    paymentMethod: Exclude<Order['paymentMethod'], 'COD'>;
    deliverySpeed: 'standard' | 'express';
    couponCode?: string;
    giftWrap?: boolean;
  };
  const resolvedMethod = (['UPI', 'Card', 'Netbanking', 'Wallet'].includes(requestedMethod)
    ? requestedMethod
    : intent.payment_method || checkoutData.paymentMethod || 'UPI') as Exclude<Order['paymentMethod'], 'COD'>;

  if (outcome === 'success') {
    if (intent.status !== 'pending') fail(409, 'This payment session is no longer pending');
    const paymentId = `pay_sim_${randomUUID().replaceAll('-', '').slice(0, 14).toUpperCase()}`;
    await database.run(
      `UPDATE payment_intents
       SET payment_id = ?, payment_method = ?, is_simulated = 1, provider_mode = 'simulated_razorpay_test', updated_at = ?
       WHERE razorpay_order_id = ? AND user_id = ? AND status = 'pending'`,
      paymentId,
      resolvedMethod,
      nowIso,
      razorpayOrderId,
      req.user!.id
    );
    const signature = createHmac('sha256', credentials.keySecret)
      .update(`${razorpayOrderId}|${paymentId}`)
      .digest('hex');
    return res.json({
      outcome: 'success',
      simulated: true,
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature
    });
  }

  if (outcome === 'failure') {
    if (intent.status !== 'pending') fail(409, 'This payment session is no longer pending');
    const failedPaymentId = `pay_sim_fail_${randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()}`;
    await database.run(
      `UPDATE payment_intents
       SET status = 'failed', payment_id = ?, payment_method = ?, failure_reason = ?, updated_at = ?
       WHERE razorpay_order_id = ? AND user_id = ? AND status = 'pending'`,
      failedPaymentId,
      resolvedMethod,
      failureReason,
      nowIso,
      razorpayOrderId,
      req.user!.id
    );
    await database.run(
      `INSERT INTO admin_notifications (id, event_key, type, severity, title, message, target_tab, entity_id, created_at)
       VALUES (?, ?, 'payment_failed', 'warning', 'Simulated online payment failed', ?, 'orders', ?, ?)
       ON CONFLICT (event_key) DO NOTHING`,
      randomUUID(),
      `payment-failed:${razorpayOrderId}`,
      `${req.user!.name || req.user!.email || 'Customer'} encountered a simulated ${resolvedMethod} payment failure (${failedPaymentId}).`,
      razorpayOrderId,
      nowIso
    );
    return res.json({
      outcome: 'failure',
      simulated: true,
      razorpayOrderId,
      paymentId: failedPaymentId,
      reason: failureReason
    });
  }

  // outcome === 'pending' -> create order cleanly with paymentStatus = 'Pending'
  const idempotencyKey = typeof req.body.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : '';
  if (idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    fail(400, 'A valid checkout request key is required');
  }
  const previousOrder = await database.get<{ data_json: string }>(
    'SELECT data_json FROM orders WHERE user_id = ? AND idempotency_key = ?',
    req.user!.id,
    idempotencyKey
  );
  if (previousOrder) {
    return res.json({ outcome: 'pending', simulated: true, order: JSON.parse(previousOrder.data_json) as Order });
  }
  if (intent.status !== 'pending') fail(409, 'This payment session is no longer pending');

  const cartRows = await database.all<{
    item_id: string; product_id: string; quantity: number; selected_size: string | null;
    selected_color: string | null; data_json: string; stock: number; is_active: number;
  }>(
    `SELECT c.item_id, c.product_id, c.quantity, c.selected_size, c.selected_color, p.data_json, p.stock, COALESCE(p.is_active, 1) AS is_active
     FROM cart_items c JOIN products p ON p.id = c.product_id WHERE c.user_id = ?`,
    req.user!.id
  );
  if (cartRows.length === 0) fail(400, 'Your cart is empty');
  if (cartRows.some((row) => Number(row.is_active) === 0)) fail(409, 'A product in your bag is no longer available');
  if (cartRows.some((row) => Number(row.quantity) > Number(row.stock))) fail(409, 'A cart item no longer has enough stock');

  const products = cartRows.map((row) => JSON.parse(row.data_json) as Product);
  const cartLines = cartRows.map((row, index) => ({
    category: products[index].category,
    lineTotal: products[index].discountPrice * row.quantity
  }));
  const subtotal = cartLines.reduce((sum, line) => sum + line.lineTotal, 0);
  const discount = cartRows.reduce((sum, row, index) =>
    sum + (products[index].originalPrice - products[index].discountPrice) * row.quantity, 0);
  const couponCode = typeof checkoutData.couponCode === 'string' ? checkoutData.couponCode.trim().toUpperCase() : '';
  const couponEvaluation = couponCode ? await evaluateCouponForCart(couponCode, cartLines, req.user!.id) : null;
  const coupon = couponEvaluation?.coupon;
  const couponDiscount = couponEvaluation?.couponDiscount ?? 0;
  const deliveryFee = checkoutData.deliverySpeed === 'express' ? 149 : subtotal > 999 ? 0 : 99;
  const giftWrap = checkoutData.giftWrap === true;
  const total = Math.max(0, subtotal - couponDiscount + deliveryFee + (giftWrap ? 99 : 0));
  if (Number(intent.amount_paise) !== Math.round(total * 100)) {
    fail(409, 'Your cart changed after payment started. Please refresh checkout and try again.');
  }

  const now = new Date();
  const address = checkoutData.address;
  const location = findLocationByCityOrState(`${address.city}, ${address.state}`);
  const deliveryDays = location
    ? checkoutData.deliverySpeed === 'express' ? location.expressDays : location.standardDays
    : checkoutData.deliverySpeed === 'express' ? 2 : 4;
  const deliveryDate = new Date(now.getTime() + deliveryDays * 86400000);
  const orderId = `VYO-${randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase()}`;
  const pendingPaymentId = `pay_sim_pend_${randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()}`;
  const estimatedDeliveryDate = deliveryDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const pendingOrder: Order = {
    id: orderId,
    date: now.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
    createdAt: nowIso,
    customerName: req.user!.name || address.fullName,
    customerEmail: req.user!.email || undefined,
    customerPhone: req.user!.phone || address.phone,
    items: cartRows.map((row, index) => ({
      productId: row.product_id,
      name: products[index].name,
      category: products[index].category,
      price: products[index].discountPrice,
      quantity: row.quantity,
      size: row.selected_size || undefined,
      color: row.selected_color || undefined,
      image: products[index].primaryImage
    })),
    subtotal,
    discount,
    couponApplied: coupon?.code,
    couponDiscount,
    ...(coupon?.applicableCategories?.length ? { couponApplicableCategories: coupon.applicableCategories } : {}),
    giftWrap,
    deliveryFee,
    total,
    paymentMethod: resolvedMethod,
    paymentStatus: 'Pending',
    paymentId: pendingPaymentId,
    paymentOrderId: razorpayOrderId,
    isSimulatedPayment: true,
    paymentProviderMode: 'simulated_razorpay_test',
    shippingAddress: address,
    billingAddress: address,
    status: 'placed',
    statusHistory: [{
      status: 'placed',
      timestamp: nowIso,
      note: 'Order placed with simulated payment pending confirmation',
      updatedBy: req.user!.name || 'Customer'
    }],
    shipment: {
      shipmentStatus: 'pending',
      estimatedDeliveryDate
    },
    estimatedDeliveryDate
  };

  const txOutcome = await database.transaction(async (tx) => {
    const duplicate = await tx.get<{ data_json: string }>(
      'SELECT data_json FROM orders WHERE user_id = ? AND idempotency_key = ?',
      req.user!.id,
      idempotencyKey
    );
    if (duplicate) {
      return { duplicateOrder: JSON.parse(duplicate.data_json) as Order };
    }
    const claimed = await tx.run(
      `UPDATE payment_intents
       SET status = 'pending_confirmation', order_id = ?, payment_id = ?, payment_method = ?, is_simulated = 1, provider_mode = 'simulated_razorpay_test', updated_at = ?
       WHERE razorpay_order_id = ? AND user_id = ? AND status = 'pending'`,
      orderId,
      pendingPaymentId,
      resolvedMethod,
      nowIso,
      razorpayOrderId,
      req.user!.id
    );
    if (Number(claimed.changes) !== 1) fail(409, 'This payment session was already updated');

    if (coupon) {
      if (coupon.perUserLimit !== null && coupon.perUserLimit !== undefined) {
        const currentUserUsage = await tx.get<{ count: number | string }>(
          `SELECT COUNT(*) AS count FROM coupon_usages WHERE ${eqNoCase('coupon_code')} AND user_id = ?`,
          coupon.code,
          req.user!.id
        );
        if (Number(currentUserUsage?.count || 0) >= coupon.perUserLimit) {
          fail(409, `You have already reached the per-customer usage limit (${coupon.perUserLimit}) for this coupon`);
        }
      }
      const couponClaim = await tx.run(
        `UPDATE coupons
         SET used_count = used_count + 1, updated_at = ?
         WHERE ${eqNoCase('code')} AND COALESCE(is_active, 1) = 1 AND (usage_limit IS NULL OR used_count < usage_limit)`,
        nowIso,
        coupon.code
      );
      if (Number(couponClaim.changes) !== 1) fail(409, 'This coupon is no longer available or has reached its usage limit');
      const refreshedCouponRow = (await tx.get<CouponDbRow>(
        `SELECT code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at
         FROM coupons WHERE ${eqNoCase('code')}`,
        coupon.code
      ))!;
      await tx.run(
        `UPDATE coupons SET data_json = ? WHERE ${eqNoCase('code')}`,
        JSON.stringify(hydrateCouponRow(refreshedCouponRow)),
        coupon.code
      );
      await tx.run(
        `INSERT INTO coupon_usages (id, coupon_code, order_id, user_id, customer_name, customer_email, discount_amount, order_total, used_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        `CU-${randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()}`,
        coupon.code,
        orderId,
        req.user!.id,
        req.user!.name || address.fullName,
        req.user!.email || '',
        couponDiscount,
        total,
        nowIso
      );
    }

    for (const row of cartRows) {
      const stockUpdate = await tx.run(
        'UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ? AND COALESCE(is_active, 1) = 1',
        row.quantity,
        row.product_id,
        row.quantity
      );
      if (Number(stockUpdate.changes) !== 1) fail(409, 'A cart item no longer has enough stock');
      const current = (await tx.get<{ stock: number; sku: string | null; data_json: string }>(
        'SELECT stock, sku, data_json FROM products WHERE id = ?',
        row.product_id
      ))!;
      const currentProduct = JSON.parse(current.data_json) as Product;
      const newStock = Number(current.stock);
      currentProduct.stockQuantity = Math.max(0, newStock);
      currentProduct.inStock = currentProduct.stockQuantity > 0;
      currentProduct.updatedAt = nowIso;
      await tx.run(
        'UPDATE products SET data_json = ?, updated_at = ? WHERE id = ?',
        JSON.stringify(currentProduct),
        nowIso,
        row.product_id
      );
      await recordInventoryLog({
        productId: row.product_id,
        sku: current.sku || currentProduct.sku || '',
        productName: currentProduct.name,
        previousQuantity: newStock + row.quantity,
        adjustedQuantity: -row.quantity,
        newQuantity: currentProduct.stockQuantity,
        reason: 'order_sale',
        note: `Order #${orderId} (Pending Simulated Payment)`,
        adminId: req.user!.id,
        adminName: req.user!.name || 'Customer',
        createdAt: nowIso
      });
    }

    await tx.run(
      'INSERT INTO orders (id, user_id, status, data_json, idempotency_key) VALUES (?, ?, ?, ?, ?)',
      pendingOrder.id,
      req.user!.id,
      pendingOrder.status,
      JSON.stringify(pendingOrder),
      idempotencyKey
    );
    await tx.run('DELETE FROM cart_items WHERE user_id = ?', req.user!.id);
    await applyOrderLoyaltyPoints({
      userId: req.user!.id,
      delta: Math.round(total / 10),
      reason: 'Order reward points',
      note: `Order #${pendingOrder.id}`,
      actorId: req.user!.id,
      createdAt: nowIso
    });
    return { duplicateOrder: null };
  });

  if (txOutcome.duplicateOrder) {
    return res.json({ outcome: 'pending', simulated: true, order: txOutcome.duplicateOrder });
  }

  return res.status(201).json({ outcome: 'pending', simulated: true, order: pendingOrder });
}));

app.post('/api/auth/signup', authRateLimit, asyncRoute(async (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const phone = typeof req.body.phone === 'string' ? req.body.phone.replace(/\D/g, '') : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (name.length < 2 || name.length > 100) fail(400, 'Enter your full name');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Enter a valid email address');
  if (phone && !/^\d{10,15}$/.test(phone)) fail(400, 'Enter a valid phone number');
  if (!email && !phone) fail(400, 'Enter an email address or phone number');
  if (password.length < 8 || password.length > 1024) fail(400, 'Password must be between 8 and 1024 characters');

  const identity = email || phone;
  const duplicate = await database.get(
    `SELECT id FROM users WHERE (? <> '' AND ${eqNoCase('email')}) OR (? <> '' AND phone = ?)`,
    email,
    email,
    phone,
    phone
  );
  if (duplicate) fail(409, 'An account with that email or phone number already exists');

  const id = randomUUID();
  const adminEmail = environmentValue('ADMIN_EMAIL').toLowerCase();
  const role = testDatabaseMode && email && adminEmail && email === adminEmail ? 'admin' : 'customer';
  const hash = await passwordHash(password);
  const nowIso = new Date().toISOString();
  await database.run(
    'INSERT INTO users (id, name, email, phone, password_hash, role, club_tier, addresses_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    id,
    name,
    email || `${identity}@phone.vyora.invalid`,
    phone,
    hash,
    role,
    'Silver',
    '[]',
    nowIso,
    nowIso
  );
  const sessionToken = await issueSession(id, req, res);
  const createdUser = await userById(id);
  if (role === 'customer' && email && !email.endsWith('@phone.vyora.invalid')) {
    try {
      await enqueueNotificationEvent(`account_welcome:${id}`, 'account_welcome', 'user', id, '', '', null, id);
    } catch (notifyError) {
      console.warn('[notifications] Could not queue customer welcome email:', redactNotificationError(notifyError));
    }
  }
  res.status(201).json({ user: publicUser(createdUser!), sessionToken });
}));

const countConfiguredAdmins = async (): Promise<number> => {
  const row = await database.get<{ count: number | string }>(
    `SELECT COUNT(*) AS count FROM users WHERE ${sqlAdminRolePredicate}`
  );
  return Number(row?.count || 0);
};

app.get('/api/auth/admin-setup-status', asyncRoute(async (_req, res) => {
  const adminCount = await countConfiguredAdmins();
  res.json({
    setupRequired: adminCount === 0,
    setupTokenRequired: Boolean(configuredAdminSetupToken),
    restrictedToConfiguredEmail: Boolean(configuredAdminEmail)
  });
}));

app.post('/api/auth/admin-setup', authRateLimit, asyncRoute(async (req, res) => {
  if ((await countConfiguredAdmins()) > 0) {
    fail(409, 'A store administrator account already exists. Please sign in instead.');
  }

  if (configuredAdminSetupToken) {
    const providedToken = typeof req.body.setupToken === 'string' ? req.body.setupToken.trim() : '';
    const expectedDigest = createHash('sha256').update(configuredAdminSetupToken).digest();
    const providedDigest = createHash('sha256').update(providedToken).digest();
    if (!providedToken || !timingSafeEqual(expectedDigest, providedDigest)) {
      fail(403, 'A valid administrator setup token is required.');
    }
  }

  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const phone = typeof req.body.phone === 'string' ? req.body.phone.replace(/\D/g, '') : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  if (name.length < 2 || name.length > 100) fail(400, 'Enter your full name (2–100 characters).');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) fail(400, 'Enter a valid administrator email address.');
  if (phone && !/^\d{10,15}$/.test(phone)) fail(400, 'Enter a valid phone number.');
  if (password.length < 10 || password.length > 1024) fail(400, 'Super Admin password must be between 10 and 1024 characters.');

  if (configuredAdminEmail && email !== configuredAdminEmail) {
    fail(403, 'Super Admin initialization is restricted to the configured ADMIN_EMAIL.');
  }

  const preExistingUser = await database.get<{ id: string; password_hash: string }>(
    `SELECT id, password_hash FROM users WHERE ${eqNoCase('email')}`,
    email
  );

  if (preExistingUser) {
    const matchesExistingPassword = await verifyPassword(password, String(preExistingUser.password_hash));
    if (!matchesExistingPassword) {
      fail(409, 'An account with that email already exists. Enter its current password to promote it, or use a different email.');
    }
  }

  const newPasswordHash = preExistingUser ? '' : await passwordHash(password);
  const nowIso = new Date().toISOString();
  const permissionsJson = JSON.stringify(rolePermissionDefaults.super_admin);
  let targetUserId = preExistingUser?.id || '';

  await database.transaction(async (tx) => {
    if ((await countConfiguredAdmins()) > 0) {
      fail(409, 'A store administrator account already exists. Please sign in instead.');
    }

    const existingInsideTx = await tx.get<{ id: string }>(
      `SELECT id FROM users WHERE ${eqNoCase('email')}`,
      email
    );

    if (preExistingUser) {
      if (!existingInsideTx || existingInsideTx.id !== preExistingUser.id) {
        fail(409, 'Account state changed during initialization. Please retry.');
      }
      if (phone) {
        const phoneCollision = await tx.get<{ id: string }>(
          'SELECT id FROM users WHERE phone = ? AND id <> ?',
          phone,
          preExistingUser.id
        );
        if (phoneCollision) fail(409, 'Another account already uses that phone number.');
      }
      await tx.run(
        `UPDATE users
         SET role = 'admin',
             staff_role = 'super_admin',
             permissions_json = ?,
             is_active = 1,
             updated_at = ?,
             last_login_at = ?
         WHERE id = ?`,
        permissionsJson,
        nowIso,
        nowIso,
        preExistingUser.id
      );
      targetUserId = preExistingUser.id;
    } else {
      if (existingInsideTx) {
        fail(409, 'An account with that email already exists. Please retry.');
      }
      if (phone) {
        const phoneCollision = await tx.get<{ id: string }>(
          'SELECT id FROM users WHERE phone = ?',
          phone
        );
        if (phoneCollision) fail(409, 'An account with that phone number already exists.');
      }
      targetUserId = randomUUID();
      await tx.run(
        `INSERT INTO users (
          id, name, email, phone, password_hash, role, staff_role, permissions_json,
          club_tier, addresses_json, is_active, created_at, updated_at, last_login_at
        ) VALUES (?, ?, ?, ?, ?, 'admin', 'super_admin', ?, 'Silver', '[]', 1, ?, ?, ?)`,
        targetUserId,
        name,
        email,
        phone,
        newPasswordHash,
        permissionsJson,
        nowIso,
        nowIso,
        nowIso
      );
    }

    await tx.run(
      `INSERT INTO audit_logs (
        id, actor_id, actor_name, actor_role, action, target_entity, target_id, metadata_json, ip_address
      ) VALUES (?, ?, ?, 'super_admin', 'admin.initialized', 'admin_account', ?, ?, ?)`,
      randomUUID(),
      targetUserId,
      name,
      targetUserId,
      JSON.stringify({ promotedExisting: Boolean(preExistingUser) }),
      resolveClientIp(req)
    );
  });

  const sessionToken = await issueSession(targetUserId, req, res);
  const setupUser = await userById(targetUserId);
  res.status(201).json({ user: publicUser(setupUser!), sessionToken });
}));

const performPortalLogin = async (req: Request, res: Response, expectedPortal: 'customer' | 'admin') => {
  const identity = typeof req.body.identity === 'string' ? req.body.identity.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!identity || !password || password.length > 1024) fail(400, 'Enter your email/phone and password');
  const normalizedEmail = identity.toLowerCase();
  const normalizedPhone = identity.replace(/\D/g, '');
  const row = await database.get<Record<string, unknown>>(
    `SELECT * FROM users WHERE ${eqNoCase('email')} OR (? <> '' AND phone = ?)`,
    normalizedEmail,
    normalizedPhone,
    normalizedPhone
  );
  if (row === undefined) return fail(401, 'The email/phone or password is incorrect');
  const userId = String(row.id);
  const lockRemaining = getAccountLockRemainingSeconds(userId);
  if (lockRemaining > 0) {
    res.setHeader('Retry-After', String(lockRemaining));
    return fail(429, `Too many failed sign-in attempts for this account. Try again in ${Math.max(1, Math.ceil(lockRemaining / 60))} minutes.`);
  }
  const isAdminAccount = normalizeUserRole(row.role) === 'admin';
  const normalizedActorRole = isAdminAccount ? normalizeStaffRole(row.staff_role, row.role) : 'customer';
  if (!(await verifyPassword(password, String(row.password_hash)))) {
    const failureState = recordAccountLoginFailure(userId);
    if (isAdminAccount) {
      await database.run(
        `INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, target_entity, target_id, metadata_json, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        randomUUID(),
        userId,
        String(row.name),
        normalizedActorRole,
        'login.failed',
        'admin_account',
        userId,
        JSON.stringify(failureState.locked ? { locked: true, lockoutMinutes: Math.ceil(ACCOUNT_LOCKOUT_MS / 60000) } : {}),
        resolveClientIp(req)
      );
    }
    return fail(401, 'The email/phone or password is incorrect');
  }
  clearAccountLoginFailures(userId);
  if (Number(row.is_active ?? 1) === 0) {
    return fail(403, 'Your account has been deactivated. Please contact VYORA support for assistance.');
  }
  if (expectedPortal === 'customer' && isAdminAccount) {
    return fail(403, 'Administrator accounts must sign in through the Admin Portal at /admin/login.');
  }
  if (expectedPortal === 'admin' && !isAdminAccount) {
    return fail(403, 'Administrator access is required. Please sign in at the customer portal.');
  }
  await database.run('UPDATE users SET last_login_at = ? WHERE id = ?', new Date().toISOString(), userId);
  if (isAdminAccount) {
    await database.run(
      `INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, target_entity, target_id, metadata_json, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      randomUUID(),
      userId,
      String(row.name),
      normalizedActorRole,
      'login.success',
      'admin_account',
      userId,
      '{}',
      resolveClientIp(req)
    );
  }
  const sessionToken = await issueSession(userId, req, res);
  const loggedInUser = await userById(userId);
  return res.json({ user: publicUser(loggedInUser!), sessionToken });
};

app.post('/api/auth/login', authRateLimit, asyncRoute(async (req, res) => {
  await performPortalLogin(req, res, 'customer');
}));

app.post('/api/auth/admin/login', authRateLimit, asyncRoute(async (req, res) => {
  await performPortalLogin(req, res, 'admin');
}));

app.get('/api/auth/me', ...authenticate((req, res) => res.json({ user: req.user })));

app.post('/api/auth/password', authRateLimit, ...authenticate(async (req, res) => {
  const currentPassword = typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';
  const minPasswordLength = req.user!.role === 'admin' ? 12 : 8;
  if (!currentPassword || newPassword.length < minPasswordLength || newPassword.length > 1024) {
    fail(400, `Enter your current password and a new password of at least ${minPasswordLength} characters`);
  }
  const row = await userById(req.user!.id);
  if (!row) return fail(403, 'Current password is incorrect');
  if (!(await verifyPassword(currentPassword, String(row.password_hash)))) fail(403, 'Current password is incorrect');
  if (await verifyPassword(newPassword, String(row.password_hash))) fail(400, 'Choose a password different from your current password');
  const newHash = await passwordHash(newPassword);
  await database.run('UPDATE users SET password_hash=?, updated_at=? WHERE id=?', newHash, new Date().toISOString(), req.user!.id);
  clearAccountLoginFailures(req.user!.id);
  await database.run('DELETE FROM sessions WHERE user_id=?', req.user!.id);
  const sessionToken = await issueSession(req.user!.id, req, res);
  if (req.user!.role === 'admin') await recordAdminActivity(req, 'password.changed', 'admin_account', req.user!.id);
  res.json({ success: true, sessionToken });
}));

app.post('/api/auth/logout', asyncRoute(async (req, res) => {
  const token = getSessionToken(req);
  if (token) await database.run('DELETE FROM sessions WHERE token_hash = ?', hashToken(token));
  clearSessionCookie(req, res);
  res.json({ success: true });
}));

app.post('/api/auth/forgot-password', authRateLimit, asyncRoute(async (req, res) => {
  const identity = typeof req.body.identity === 'string' ? req.body.identity.trim() : '';
  if (!identity || identity.length > 254) fail(400, 'Enter your email address or phone number');

  const smtpConfigured = isEmailProviderConfigured();
  if (isProductionEnv && !smtpConfigured && !demoModeEnabled) {
    return fail(503, 'Password reset email delivery is currently unavailable. Please try again later or contact support.');
  }

  const normalizedEmail = identity.toLowerCase();
  const normalizedPhone = identity.replace(/\D/g, '');
  const row = await database.get<{
    id: string;
    name: string;
    email: string;
    role: string;
    is_active: number | null;
  }>(
    `SELECT id, name, email, role, is_active FROM users WHERE ${eqNoCase('email')} OR (? <> '' AND phone = ?)`,
    normalizedEmail,
    normalizedPhone,
    normalizedPhone
  );

  const isActiveCustomer = Boolean(row && Number(row.is_active ?? 1) !== 0 && normalizeUserRole(row.role) === 'customer');
  const isSeededDemoAccount = Boolean(row && isDemoUserRecord({ id: row.id, email: row.email }));

  if (isProductionEnv && !smtpConfigured) {
    if (!(demoModeEnabled && isActiveCustomer && isSeededDemoAccount)) {
      return fail(503, 'Password reset email delivery is currently unavailable. Please try again later or contact support.');
    }
  }

  if (!isActiveCustomer || !row) {
    return res.json({
      success: true,
      message: 'If an eligible customer account exists for that email or phone number, a password reset code has been issued.'
    });
  }

  const recipientEmail = String(row.email || '').trim();
  const hasDeliverableEmail = Boolean(recipientEmail) && !recipientEmail.endsWith('@phone.vyora.invalid');
  if (isProductionEnv && !hasDeliverableEmail && !(demoModeEnabled && isSeededDemoAccount && !smtpConfigured)) {
    return res.json({
      success: true,
      message: 'If an eligible customer account exists for that email or phone number, a password reset code has been issued.'
    });
  }

  const exposeSimulatedCode =
    !smtpConfigured && (!isProductionEnv || (demoModeEnabled && isSeededDemoAccount));

  const tokenId = randomUUID();
  const code = String(randomInt(100000, 1000000));
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAt = nowMs + 15 * 60 * 1000;
  await database.transaction(async (tx) => {
    await tx.run('UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL', nowIso, row.id);
    await tx.run(
      'INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, failed_attempts, locked_at, created_at) VALUES (?, ?, ?, ?, 0, NULL, ?)',
      tokenId,
      row.id,
      hashToken(code),
      expiresAt,
      nowIso
    );
  });

  if (smtpConfigured && hasDeliverableEmail) {
    try {
      const subject = 'VYORA · Password Reset Verification Code';
      const body = [
        `${row.name || 'VYORA customer'},`,
        '',
        'We received a request to reset your VYORA customer account password.',
        `Your 6-digit verification code is: ${code}`,
        '',
        'This single-use verification code expires in 15 minutes.',
        'If you did not request a password reset, you can safely ignore this email.',
        '',
        'VYORA Customer Care'
      ].join('\n');
      await deliverOutboundEmail(recipientEmail, subject, body, tokenId);
    } catch (deliveryError) {
      await database.run(
        'UPDATE password_reset_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL',
        new Date().toISOString(),
        tokenId
      );
      console.warn('[auth] Password reset email delivery failed:', redactNotificationError(deliveryError));
      return fail(502, 'Could not deliver the password reset verification email right now. Please try again shortly.');
    }
  }

  res.json({
    success: true,
    message: isProductionEnv
      ? 'If an eligible customer account exists for that email or phone number, a password reset verification code has been sent.'
      : 'A 6-digit password reset verification code has been generated.',
    expiresInMinutes: 15,
    ...(exposeSimulatedCode ? { simulatedVerificationCode: code } : {})
  });
}));

app.post('/api/auth/reset-password', authRateLimit, asyncRoute(async (req, res) => {
  const MAX_PASSWORD_RESET_OTP_ATTEMPTS = 5;
  const GENERIC_RESET_CODE_ERROR = 'Invalid or expired password reset verification code';
  const identity = typeof req.body.identity === 'string' ? req.body.identity.trim() : '';
  const code = typeof req.body.code === 'string' ? req.body.code.trim() : '';
  const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';
  if (!identity || identity.length > 254) fail(400, 'Enter your email address or phone number');
  if (!/^\d{6}$/.test(code)) fail(400, 'Enter the 6-digit verification code');
  if (newPassword.length < 8 || newPassword.length > 1024) fail(400, 'New password must be between 8 and 1024 characters');

  const normalizedEmail = identity.toLowerCase();
  const normalizedPhone = identity.replace(/\D/g, '');
  const userRow = await database.get<{ id: string; role: string; is_active: number | null }>(
    `SELECT id, role, is_active FROM users WHERE ${eqNoCase('email')} OR (? <> '' AND phone = ?)`,
    normalizedEmail,
    normalizedPhone,
    normalizedPhone
  );

  if (!userRow || Number(userRow.is_active ?? 1) === 0 || normalizeUserRole(userRow.role) !== 'customer') {
    return fail(400, GENERIC_RESET_CODE_ERROR);
  }

  const submittedDigest = Buffer.from(hashToken(code), 'hex');
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const verificationResult = await database.transaction(async (tx) => {
    const selectTokenSql = isPostgres
      ? `SELECT id, token_hash, expires_at, used_at, failed_attempts, locked_at
         FROM password_reset_tokens
         WHERE user_id = ? AND used_at IS NULL AND locked_at IS NULL
         ORDER BY created_at DESC
         LIMIT 1
         FOR UPDATE`
      : `SELECT id, token_hash, expires_at, used_at, failed_attempts, locked_at
         FROM password_reset_tokens
         WHERE user_id = ? AND used_at IS NULL AND locked_at IS NULL
         ORDER BY created_at DESC
         LIMIT 1`;
    const tokenRow = await tx.get<{
      id: string;
      token_hash: string;
      expires_at: number;
      used_at: string | null;
      failed_attempts: number;
      locked_at: string | null;
    }>(selectTokenSql, userRow.id);

    if (
      !tokenRow ||
      tokenRow.used_at !== null ||
      tokenRow.locked_at !== null ||
      Number(tokenRow.failed_attempts ?? 0) >= MAX_PASSWORD_RESET_OTP_ATTEMPTS ||
      Number(tokenRow.expires_at) <= nowMs
    ) {
      return { ok: false as const };
    }

    const expectedDigest = Buffer.from(String(tokenRow.token_hash || ''), 'hex');
    const codeMatches =
      expectedDigest.length === submittedDigest.length &&
      timingSafeEqual(expectedDigest, submittedDigest);

    if (!codeMatches) {
      await tx.run(
        `UPDATE password_reset_tokens
         SET failed_attempts = failed_attempts + 1,
             locked_at = CASE WHEN failed_attempts + 1 >= ? THEN ? ELSE locked_at END,
             used_at = CASE WHEN failed_attempts + 1 >= ? THEN ? ELSE used_at END
         WHERE id = ?
           AND used_at IS NULL
           AND locked_at IS NULL
           AND failed_attempts < ?
           AND expires_at > ?`,
        MAX_PASSWORD_RESET_OTP_ATTEMPTS,
        nowIso,
        MAX_PASSWORD_RESET_OTP_ATTEMPTS,
        nowIso,
        tokenRow.id,
        MAX_PASSWORD_RESET_OTP_ATTEMPTS,
        nowMs
      );
      return { ok: false as const };
    }

    const nextHash = await passwordHash(newPassword);
    const consumed = await tx.run(
      `UPDATE password_reset_tokens
       SET used_at = ?
       WHERE id = ?
         AND used_at IS NULL
         AND locked_at IS NULL
         AND failed_attempts < ?
         AND expires_at > ?`,
      nowIso,
      tokenRow.id,
      MAX_PASSWORD_RESET_OTP_ATTEMPTS,
      nowMs
    );
    if (consumed.changes !== 1) {
      return { ok: false as const };
    }

    await tx.run('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', nextHash, nowIso, userRow.id);
    await tx.run('UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL', nowIso, userRow.id);
    await tx.run('DELETE FROM sessions WHERE user_id = ?', userRow.id);
    return { ok: true as const };
  });

  if (!verificationResult.ok) {
    return fail(400, GENERIC_RESET_CODE_ERROR);
  }

  clearAccountLoginFailures(userRow.id);

  const sessionToken = await issueSession(userRow.id, req, res);
  const updatedUser = await userById(userRow.id);
  res.json({ success: true, user: publicUser(updatedUser!), sessionToken });
}));

app.patch('/api/auth/profile', ...authenticate(async (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : req.user!.name;
  const phone = typeof req.body.phone === 'string' ? req.body.phone.replace(/\D/g, '') : req.user!.phone;
  const addresses = req.body.addresses;
  if (name.length < 2 || name.length > 100) fail(400, 'Enter a valid name');
  if (phone && !/^\d{10,15}$/.test(phone)) fail(400, 'Enter a valid phone number');
  if (addresses !== undefined && (!Array.isArray(addresses) || addresses.some((address) =>
    !address || typeof address.id !== 'string' || typeof address.fullName !== 'string' ||
    typeof address.phone !== 'string' || typeof address.pincode !== 'string' ||
    typeof address.city !== 'string' || typeof address.state !== 'string' ||
    typeof address.street !== 'string' || !['Home', 'Work'].includes(address.type) ||
    typeof address.isDefault !== 'boolean'
  ))) fail(400, 'One or more delivery addresses are invalid');

  if (phone) {
    const phoneCollision = await database.get('SELECT id FROM users WHERE phone = ? AND id <> ?', phone, req.user!.id);
    if (phoneCollision) fail(409, 'Another account already uses that phone number');
  }
  const currentRow = (await userById(req.user!.id))!;
  const previousPhone = String(currentRow.phone || '').replace(/\D/g, '');
  const phoneChanged = phone !== previousPhone;
  const savedAddresses = addresses === undefined
    ? String(currentRow.addresses_json)
    : JSON.stringify(addresses);
  const nowIso = new Date().toISOString();
  if (phoneChanged) {
    await database.run(
      'UPDATE users SET name = ?, phone = ?, addresses_json = ?, whatsapp_opt_in = 0, whatsapp_opt_in_at = NULL, whatsapp_opt_out_at = NULL, updated_at = ? WHERE id = ?',
      name,
      phone,
      savedAddresses,
      nowIso,
      req.user!.id
    );
  } else {
    await database.run(
      'UPDATE users SET name = ?, phone = ?, addresses_json = ?, updated_at = ? WHERE id = ?',
      name,
      phone,
      savedAddresses,
      nowIso,
      req.user!.id
    );
  }
  const updatedRow = (await userById(req.user!.id))!;
  res.json({ user: publicUser(updatedRow) });
}));

app.put('/api/auth/whatsapp-consent', ...authenticate(async (req, res) => {
  requireCustomerOnly(req);
  if (typeof req.body?.optIn !== 'boolean') {
    fail(400, 'Specify optIn as true or false.');
  }
  const optIn = req.body.optIn as boolean;
  const nowIso = new Date().toISOString();
  if (optIn) {
    await database.run(
      'UPDATE users SET whatsapp_opt_in = 1, whatsapp_opt_in_at = ?, whatsapp_opt_out_at = NULL, updated_at = ? WHERE id = ?',
      nowIso,
      nowIso,
      req.user!.id
    );
  } else {
    await runSerializedNotificationWrite(async (tx) => {
      await tx.run(
        'UPDATE users SET whatsapp_opt_in = 0, whatsapp_opt_out_at = ?, updated_at = ? WHERE id = ?',
        nowIso,
        nowIso,
        req.user!.id
      );
      await tx.run(
        `UPDATE notification_deliveries
         SET status='disabled', retry_eligible=0, next_retry_at='', last_error='Customer opted out of WhatsApp notifications.', updated_at=?
         WHERE recipient_user_id=? AND audience='customer' AND channel='whatsapp' AND (status='queued' OR (status='failed' AND retry_eligible=1))`,
        nowIso,
        req.user!.id
      );
    });
  }
  const updatedRow = (await userById(req.user!.id))!;
  res.json({ user: publicUser(updatedRow) });
}));

app.get('/api/cart', ...authenticate(async (req, res) => {
  requireCustomerOnly(req);
  const rows = await database.all<ProductDbRow & {
    item_id: string; product_id: string; quantity: number; selected_size: string | null;
    selected_color: string | null;
  }>(
    `SELECT c.item_id, c.product_id, c.quantity, c.selected_size, c.selected_color,
            p.id, p.stock, p.sku, p.is_active, p.low_stock_threshold, p.updated_at, p.data_json
     FROM cart_items c JOIN products p ON p.id = c.product_id WHERE c.user_id = ?`,
    req.user!.id
  );
  const items: CartItem[] = rows.map((row) => ({
    id: row.item_id,
    productId: row.product_id,
    product: hydrateProductRow(row),
    quantity: Number(row.quantity),
    selectedSize: row.selected_size || undefined,
    selectedColor: row.selected_color || undefined
  }));
  res.json({ items });
}));

app.post('/api/cart/items', ...authenticate(async (req, res) => {
  requireCustomerOnly(req);
  const productId = String(req.body.productId || '');
  const quantity = Number(req.body.quantity);
  const size = typeof req.body.size === 'string' ? req.body.size : undefined;
  const color = typeof req.body.color === 'string' ? req.body.color : undefined;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) fail(400, 'Quantity must be between 1 and 99');
  const row = await database.get<{ stock: number; is_active: number }>(
    'SELECT stock, COALESCE(is_active, 1) AS is_active FROM products WHERE id = ?',
    productId
  );
  if (row === undefined) return fail(404, 'Product not found');
  if (Number(row.is_active) === 0) fail(409, 'This product is currently unavailable');
  const itemId = `${productId}-${size || 'nosize'}-${color || 'nocolor'}`;
  const existing = await database.get<{ quantity: number }>(
    'SELECT quantity FROM cart_items WHERE user_id = ? AND item_id = ?',
    req.user!.id,
    itemId
  );
  const nextQuantity = (Number(existing?.quantity) || 0) + quantity;
  if (nextQuantity > Number(row.stock)) fail(409, 'The requested quantity is not available');
  await database.run(
    `INSERT INTO cart_items (user_id, item_id, product_id, quantity, selected_size, selected_color)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, item_id) DO UPDATE SET quantity = excluded.quantity`,
    req.user!.id,
    itemId,
    productId,
    nextQuantity,
    size || null,
    color || null
  );
  res.status(201).json({ success: true });
}));

app.patch('/api/cart/items/:itemId', ...authenticate(async (req, res) => {
  requireCustomerOnly(req);
  const quantity = Number(req.body.quantity);
  const itemId = req.params.itemId;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) fail(400, 'Quantity must be between 1 and 99');
  const row = await database.get<{ product_id: string; stock: number }>(
    `SELECT c.product_id, p.stock FROM cart_items c JOIN products p ON p.id = c.product_id
     WHERE c.user_id = ? AND c.item_id = ?`,
    req.user!.id,
    itemId
  );
  if (row === undefined) return fail(404, 'Cart item not found');
  if (quantity > Number(row.stock)) fail(409, 'The requested quantity is not available');
  await database.run(
    'UPDATE cart_items SET quantity = ? WHERE user_id = ? AND item_id = ?',
    quantity,
    req.user!.id,
    itemId
  );
  res.json({ success: true });
}));

app.delete('/api/cart/items/:itemId', ...authenticate(async (req, res) => {
  requireCustomerOnly(req);
  await database.run('DELETE FROM cart_items WHERE user_id = ? AND item_id = ?', req.user!.id, req.params.itemId);
  res.json({ success: true });
}));

app.get('/api/wishlist', ...authenticate(async (req, res) => {
  requireCustomerOnly(req);
  const rows = await database.all<{ product_id: string }>(
    'SELECT product_id FROM wishlists WHERE user_id = ?',
    req.user!.id
  );
  res.json({ productIds: rows.map((row) => row.product_id) });
}));

app.put('/api/wishlist', ...authenticate(async (req, res) => {
  requireCustomerOnly(req);
  const productIds: unknown = req.body.productIds;
  if (!Array.isArray(productIds) || productIds.some((id) => typeof id !== 'string')) fail(400, 'Wishlist is invalid');
  await database.transaction(async (tx) => {
    await tx.run('DELETE FROM wishlists WHERE user_id = ?', req.user!.id);
    for (const id of [...new Set(productIds as string[])]) {
      if (!(await tx.get('SELECT id FROM products WHERE id = ?', id))) fail(400, 'Wishlist includes an unknown product');
      await tx.run(
        'INSERT INTO wishlists (user_id, product_id) VALUES (?, ?) ON CONFLICT (user_id, product_id) DO NOTHING',
        req.user!.id,
        id
      );
    }
  });
  res.json({ productIds });
}));

// Timestamp helper sqliteTimestampToIso defined earlier in file

const isSimulatedOrderPayment = (order: {
  isSimulatedPayment?: boolean;
  paymentId?: string | null;
  paymentOrderId?: string | null;
}): boolean => {
  if (order.isSimulatedPayment) return true;
  const paymentId = String(order.paymentId || '').trim().toLowerCase();
  const paymentOrderId = String(order.paymentOrderId || '').trim().toLowerCase();
  return (
    paymentId.startsWith('pay_sim_') ||
    paymentOrderId.startsWith('order_sim_') ||
    isDemoPaymentReference(paymentId) ||
    isDemoPaymentReference(paymentOrderId)
  );
};

const hydrateOrder = (
  rawJson: string,
  dbCreatedAt?: string | null,
  customer?: { name?: string | null; email?: string | null; phone?: string | null }
): Order => {
  const order = JSON.parse(rawJson) as Order;
  const createdAt = order.createdAt || sqliteTimestampToIso(dbCreatedAt);
  const statusHistory = Array.isArray(order.statusHistory) && order.statusHistory.length > 0
    ? order.statusHistory
    : [{
        status: order.status,
        timestamp: createdAt || new Date().toISOString(),
        note: 'Order recorded'
      }];
  const cleanEmail = customer?.email && !customer.email.endsWith('@phone.vyora.invalid')
    ? customer.email
    : order.customerEmail;
  return enrichOrderItemImages({
    ...order,
    isSimulatedPayment: isSimulatedOrderPayment(order) || undefined,
    createdAt,
    customerName: order.customerName || customer?.name || order.shippingAddress?.fullName,
    customerEmail: cleanEmail,
    customerPhone: order.customerPhone || customer?.phone || order.shippingAddress?.phone,
    billingAddress: order.billingAddress || order.shippingAddress,
    statusHistory,
    shipment: order.shipment || {
      courierName: order.courierName,
      trackingNumber: order.trackingNumber,
      shipmentStatus: order.status === 'cancelled'
        ? 'cancelled'
        : order.status === 'delivered'
          ? 'delivered'
          : order.status === 'out_for_delivery'
            ? 'out_for_delivery'
            : order.status === 'shipped'
              ? 'dispatched'
              : order.status === 'packed'
                ? 'packed'
                : 'pending',
      estimatedDeliveryDate: order.estimatedDeliveryDate
    }
  });
};

const loadShipmentHistoryMap = async (orderIds: string[]): Promise<Map<string, ShipmentHistoryEvent[]>> => {
  const result = new Map<string, ShipmentHistoryEvent[]>();
  if (orderIds.length === 0) return result;
  const placeholders = orderIds.map(() => '?').join(', ');
  const rows = await database.all<{
    id: string;
    order_id: string;
    shipment_status: string;
    courier_name: string;
    tracking_number: string;
    dispatch_date: string;
    estimated_delivery_date: string;
    actual_delivery_date: string;
    notes: string;
    updated_by: string;
    created_at: string;
  }>(
    `SELECT id, order_id, shipment_status, courier_name, tracking_number, dispatch_date,
            estimated_delivery_date, actual_delivery_date, notes, updated_by, created_at
     FROM shipment_history
     WHERE order_id IN (${placeholders})
     ORDER BY created_at ASC, ${rowidCol()} ASC`,
    ...orderIds
  );

  for (const row of rows) {
    const list = result.get(row.order_id) || [];
    list.push({
      id: row.id,
      orderId: row.order_id,
      shipmentStatus: row.shipment_status as ShipmentStatus,
      courierName: row.courier_name || undefined,
      trackingNumber: row.tracking_number || undefined,
      dispatchDate: row.dispatch_date || undefined,
      estimatedDeliveryDate: row.estimated_delivery_date || undefined,
      actualDeliveryDate: row.actual_delivery_date || undefined,
      notes: row.notes || undefined,
      updatedBy: row.updated_by || undefined,
      createdAt: sqliteTimestampToIso(row.created_at) || row.created_at
    });
    result.set(row.order_id, list);
  }
  return result;
};

const attachShipmentHistoryToOrders = async (orders: Order[]): Promise<Order[]> => {
  if (orders.length === 0) return orders;
  const historyMap = await loadShipmentHistoryMap(orders.map((order) => order.id));
  return orders.map((order) => {
    const history = historyMap.get(order.id);
    if (!history || history.length === 0) return order;
    const latest = history[history.length - 1];
    return {
      ...order,
      shipment: {
        ...order.shipment,
        actualDeliveryDate: order.shipment?.actualDeliveryDate || order.shipment?.deliveredDate || latest.actualDeliveryDate,
        shipmentHistory: history
      }
    };
  });
};

const recordShipmentHistory = async (entry: {
  orderId: string;
  shipmentStatus: ShipmentStatus;
  courierName?: string;
  trackingNumber?: string;
  dispatchDate?: string;
  estimatedDeliveryDate?: string;
  actualDeliveryDate?: string;
  notes?: string;
  updatedBy?: string;
  createdAt?: string;
}): Promise<void> => {
  const id = `SH-${randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()}`;
  const createdAt = entry.createdAt || new Date().toISOString();
  await database.run(
    `INSERT INTO shipment_history (
      id, order_id, shipment_status, courier_name, tracking_number, dispatch_date,
      estimated_delivery_date, actual_delivery_date, notes, updated_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    entry.orderId,
    entry.shipmentStatus,
    entry.courierName || '',
    entry.trackingNumber || '',
    entry.dispatchDate || '',
    entry.estimatedDeliveryDate || '',
    entry.actualDeliveryDate || '',
    entry.notes || '',
    entry.updatedBy || '',
    createdAt
  );
};

app.get('/api/orders/cancellation-requests', ...authenticate(async (req, res) => {
  requireCustomerOnly(req);
  const rows = await database.all(
    'SELECT * FROM order_cancellation_requests WHERE user_id = ? ORDER BY created_at DESC',
    req.user!.id
  );
  res.json({ requests: rows });
}));

app.post('/api/orders/:orderId/cancellation-requests', ...authenticate(async (req, res) => {
  requireCustomerOnly(req);
  const reason = typeof req.body.reason === 'string' ? req.body.reason.trim().slice(0, 500) : '';
  if (reason.length < 8) fail(400, 'Please provide a cancellation reason (at least 8 characters).');
  const row = await database.get<{ id: string; user_id: string; data_json: string; created_at: string }>(
    'SELECT id, user_id, data_json, created_at FROM orders WHERE id = ?',
    req.params.orderId
  );
  if (!row || row.user_id !== req.user!.id) return fail(404, 'Order not found.');
  const order = hydrateOrder(row.data_json, row.created_at);
  if (!['placed', 'confirmed', 'processing', 'packed'].includes(order.status)) {
    fail(409, 'This order can no longer be cancelled online. Contact support if you need help.');
  }
  const existing = await database.get(
    "SELECT id FROM order_cancellation_requests WHERE order_id = ? AND status = 'pending'",
    order.id
  );
  if (existing) fail(409, 'A cancellation request is already awaiting review.');
  const id = `CAN-${randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()}`;
  const now = new Date().toISOString();
  await database.run(
    'INSERT INTO order_cancellation_requests (id, order_id, user_id, reason, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id,
    order.id,
    req.user!.id,
    reason,
    'pending',
    now,
    now
  );
  res.status(201).json({ request: { id, orderId: order.id, reason, status: 'pending', createdAt: now } });
}));

const attachOrderRefundsAndRollbacks = async (orders: Order[], userIdForRollbacks?: string): Promise<Order[]> => {
  if (orders.length === 0) return orders;
  const orderIds = orders.map((order) => order.id);
  const placeholders = orderIds.map(() => '?').join(', ');
  const refundRows = await database.all<{
    id: string;
    order_id: string;
    return_id: string | null;
    status: string;
    method: string;
    amount: number;
    reference_id: string;
    gateway_refund_id: string;
    gateway_status: string;
    notes: string;
    created_at: string;
    updated_at: string;
    completed_at: string | null;
  }>(
    `SELECT id, order_id, return_id, status, method, amount, reference_id, gateway_refund_id, gateway_status, notes, created_at, updated_at, completed_at
     FROM refund_records
     WHERE order_id IN (${placeholders})
     ORDER BY created_at DESC, ${rowidCol()} DESC`,
    ...orderIds
  );

  const refundsByOrder = new Map<string, NonNullable<Order['refunds']>>();
  for (const r of refundRows) {
    const list = refundsByOrder.get(r.order_id) || [];
    list.push({
      id: r.id,
      returnId: r.return_id || undefined,
      status: r.status as RefundStatus,
      method: r.method as RefundMethod,
      amount: Number(r.amount),
      referenceId: r.reference_id || undefined,
      gatewayRefundId: r.gateway_refund_id || undefined,
      gatewayStatus: r.gateway_status || undefined,
      notes: r.notes || undefined,
      createdAt: sqliteTimestampToIso(r.created_at) || r.created_at,
      updatedAt: sqliteTimestampToIso(r.updated_at) || r.updated_at,
      completedAt: sqliteTimestampToIso(r.completed_at)
    });
    refundsByOrder.set(r.order_id, list);
  }

  const paymentOrderIds = Array.from(new Set(orders.map((o) => o.paymentOrderId).filter((v): v is string => Boolean(v))));
  const rollbackByRazorpayOrderId = new Map<string, RollbackRefundRecord[]>();
  if (paymentOrderIds.length > 0 || userIdForRollbacks) {
    const rbPlaceholders = paymentOrderIds.map(() => '?').join(', ');
    const rbRows = paymentOrderIds.length > 0
      ? await database.all<{
          id: string; razorpay_order_id: string; payment_id: string; user_id: string;
          amount_paise: number; status: string; gateway_refund_id: string; last_error: string;
          created_at: string; updated_at: string;
        }>(
          `SELECT id, razorpay_order_id, payment_id, user_id, amount_paise, status, gateway_refund_id, last_error, created_at, updated_at
           FROM payment_rollback_refunds
           WHERE razorpay_order_id IN (${rbPlaceholders})`,
          ...paymentOrderIds
        )
      : [];
    for (const rb of rbRows) {
      const list = rollbackByRazorpayOrderId.get(rb.razorpay_order_id) || [];
      list.push({
        id: rb.id,
        razorpayOrderId: rb.razorpay_order_id,
        paymentId: rb.payment_id,
        userId: rb.user_id,
        amountPaise: Number(rb.amount_paise || 0),
        amount: Math.round(Number(rb.amount_paise || 0)) / 100,
        status: rb.status as RollbackRefundRecord['status'],
        gatewayRefundId: rb.gateway_refund_id || undefined,
        lastError: rb.last_error || undefined,
        createdAt: sqliteTimestampToIso(rb.created_at) || rb.created_at,
        updatedAt: sqliteTimestampToIso(rb.updated_at) || rb.updated_at
      });
      rollbackByRazorpayOrderId.set(rb.razorpay_order_id, list);
    }
  }

  return orders.map((order) => {
    const orderRefunds = refundsByOrder.get(order.id) || [];
    const settled = Math.round(
      orderRefunds
        .filter((r) => r.status === 'successful' || r.status === 'manually_completed')
        .reduce((sum, r) => sum + Number(r.amount || 0), 0) * 100
    ) / 100;
    const pendingOrProcessing = Math.round(
      orderRefunds
        .filter((r) => r.status === 'pending' || r.status === 'processing')
        .reduce((sum, r) => sum + Number(r.amount || 0), 0) * 100
    ) / 100;
    const rollbacks = order.paymentOrderId ? (rollbackByRazorpayOrderId.get(order.paymentOrderId) || []) : [];
    return {
      ...order,
      refundedAmount: settled,
      committedRefundAmount: Math.round((settled + pendingOrProcessing) * 100) / 100,
      remainingRefundable: Math.max(0, Math.round((Number(order.total || 0) - settled - pendingOrProcessing) * 100) / 100),
      refunds: orderRefunds,
      ...(rollbacks.length ? { rollbackRefunds: rollbacks } : {})
    };
  });
};

app.get('/api/orders', ...authenticate(async (req, res) => {
  if (req.user!.role === 'admin') {
    assertStaffPermission(req, 'manage_orders');
    const rows = await database.all<{
      data_json: string; created_at: string;
      user_name: string | null; user_email: string | null; user_phone: string | null;
    }>(
      `SELECT o.data_json, o.created_at, u.name AS user_name, u.email AS user_email, u.phone AS user_phone
       FROM orders o
       LEFT JOIN users u ON u.id = o.user_id
       ORDER BY o.created_at DESC`
    );
    const withShipments = await attachShipmentHistoryToOrders(
      rows.map((row) => hydrateOrder(row.data_json, row.created_at, {
        name: row.user_name,
        email: row.user_email,
        phone: row.user_phone
      }))
    );
    const orders = await attachOrderRefundsAndRollbacks(withShipments);
    return res.json({ orders });
  }
  const rows = await database.all<{ data_json: string; created_at: string }>(
    'SELECT data_json, created_at FROM orders WHERE user_id = ? ORDER BY created_at DESC',
    req.user!.id
  );
  const withShipments = await attachShipmentHistoryToOrders(
    rows.map((row) => hydrateOrder(row.data_json, row.created_at))
  );
  const orders = await attachOrderRefundsAndRollbacks(withShipments, req.user!.id);
  res.json({ orders });
}));

app.get('/api/orders/:orderId', ...authenticate(async (req, res) => {
  if (req.user!.role === 'admin') assertStaffPermission(req, 'manage_orders');
  const row = await database.get<{
    user_id: string; data_json: string; created_at: string;
    user_name: string | null; user_email: string | null; user_phone: string | null;
  }>(
    `SELECT o.user_id, o.data_json, o.created_at, u.name AS user_name, u.email AS user_email, u.phone AS user_phone
     FROM orders o
     LEFT JOIN users u ON u.id = o.user_id
     WHERE o.id = ?`,
    req.params.orderId
  );
  if (!row || (req.user!.role !== 'admin' && row.user_id !== req.user!.id)) {
    return fail(404, 'Order not found');
  }
  const hydrated = hydrateOrder(row.data_json, row.created_at, req.user!.role === 'admin' ? {
    name: row.user_name,
    email: row.user_email,
    phone: row.user_phone
  } : undefined);
  const withShipments = await attachShipmentHistoryToOrders([hydrated]);
  const [order] = await attachOrderRefundsAndRollbacks(withShipments, row.user_id);
  res.json({ order });
}));

app.post('/api/orders', ...authenticate(async (req, res) => {
  requireCustomerOnly(req);
  const explicitWhatsAppOptIn = req.body?.whatsappOptIn === true;
  const idempotencyKey = typeof req.body.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : '';
  if (idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    fail(400, 'A valid checkout request key is required');
  }
  const previousOrder = await database.get<{ data_json: string }>(
    'SELECT data_json FROM orders WHERE user_id = ? AND idempotency_key = ?',
    req.user!.id,
    idempotencyKey
  );
  if (previousOrder) {
    return res.json({ order: JSON.parse(previousOrder.data_json) as Order });
  }
  let paymentIntent: { razorpay_order_id: string; amount_paise: number; data_json: string; is_simulated: number } | undefined;
  let paymentSimulated = false;
  if (req.body.paymentMethod !== 'COD') {
    const razorpayOrderId = typeof req.body.razorpay_order_id === 'string' ? req.body.razorpay_order_id : '';
    const razorpayPaymentId = typeof req.body.razorpay_payment_id === 'string' ? req.body.razorpay_payment_id : '';
    const razorpaySignature = typeof req.body.razorpay_signature === 'string' ? req.body.razorpay_signature : '';
    const { credentials, error } = getRazorpayCredentials();
    if (!credentials) {
      return fail(503, `Online payment verification is unavailable. ${error}${isProductionEnv ? '' : ' Restart the API after updating .env.'}`);
    }
    const intent = await database.get<{
      razorpay_order_id: string; amount_paise: number; data_json: string; is_simulated: number;
    }>(
      `SELECT razorpay_order_id, amount_paise, data_json, COALESCE(is_simulated, 0) AS is_simulated
       FROM payment_intents
       WHERE razorpay_order_id = ? AND user_id = ? AND status = 'pending'`,
      razorpayOrderId,
      req.user!.id
    );
    if (!intent || !razorpayPaymentId || !razorpaySignature) {
      return fail(400, 'A valid pending Razorpay payment is required');
    }
    if (
      ((isProductionEnv && !demoModeEnabled) || razorpayMode === 'live') &&
      (credentials.simulated || intent.is_simulated || razorpayOrderId.startsWith('order_sim_') || razorpayPaymentId.startsWith('pay_sim_'))
    ) {
      return fail(403, 'Simulated Razorpay payments cannot be processed in production or live payment mode.');
    }
    paymentIntent = intent;
    paymentSimulated = Boolean(credentials.simulated || intent.is_simulated);
    const expectedSignature = createHmac('sha256', credentials.keySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest();
    const receivedSignature = Buffer.from(razorpaySignature, 'hex');
    if (receivedSignature.length !== expectedSignature.length ||
        !timingSafeEqual(receivedSignature, expectedSignature)) {
      fail(400, 'Razorpay payment signature verification failed');
    }
    req.body = { ...JSON.parse(intent.data_json), razorpay_payment_id: razorpayPaymentId };
  }

  const address = req.body.address as Address;
  let paymentMethod: Order['paymentMethod'] = req.body.paymentMethod;
  const deliverySpeed = req.body.deliverySpeed;
  const addressFields = ['fullName', 'phone', 'pincode', 'city', 'state', 'street'] as const;
  if (!address || typeof address !== 'object' ||
      addressFields.some((field) => typeof address[field] !== 'string' || !address[field].trim()) ||
      !['Home', 'Work'].includes(address.type)) {
    fail(400, 'A complete delivery address is required');
  }
  if (!/^\d{10,15}$/.test(address.phone.replace(/\D/g, '')) || !/^\d{6}$/.test(address.pincode)) {
    fail(400, 'Enter a valid phone number and 6-digit postal code');
  }
  if (!['UPI', 'Card', 'Netbanking', 'Wallet', 'COD'].includes(paymentMethod)) fail(400, 'Choose a valid payment method');
  if (!['standard', 'express'].includes(deliverySpeed)) fail(400, 'Choose a valid delivery speed');

  const cartRows = await database.all<{
    item_id: string; product_id: string; quantity: number; selected_size: string | null;
    selected_color: string | null; data_json: string; stock: number; is_active: number;
  }>(
    `SELECT c.item_id, c.product_id, c.quantity, c.selected_size, c.selected_color, p.data_json, p.stock, COALESCE(p.is_active, 1) AS is_active
     FROM cart_items c JOIN products p ON p.id = c.product_id WHERE c.user_id = ?`,
    req.user!.id
  );
  if (cartRows.length === 0) fail(400, 'Your cart is empty');
  if (cartRows.some((row) => Number(row.is_active) === 0)) fail(409, 'A product in your bag is no longer available');
  if (cartRows.some((row) => Number(row.quantity) > Number(row.stock))) fail(409, 'A cart item no longer has enough stock');

  const products = cartRows.map((row) => JSON.parse(row.data_json) as Product);
  const cartLines = cartRows.map((row, index) => ({
    category: products[index].category,
    lineTotal: products[index].discountPrice * row.quantity
  }));
  const subtotal = cartLines.reduce((sum, line) => sum + line.lineTotal, 0);
  const discount = cartRows.reduce((sum, row, index) =>
    sum + (products[index].originalPrice - products[index].discountPrice) * row.quantity, 0);
  const couponCode = typeof req.body.couponCode === 'string' ? req.body.couponCode.trim().toUpperCase() : '';
  const couponEvaluation = couponCode
    ? await evaluateCouponForCart(couponCode, cartLines, req.user!.id)
    : null;
  const coupon = couponEvaluation?.coupon;
  const couponDiscount = couponEvaluation?.couponDiscount ?? 0;
  const deliveryFee = deliverySpeed === 'express' ? 149 : subtotal > 999 ? 0 : 99;
  const giftWrap = req.body.giftWrap === true;
  const total = Math.max(0, subtotal - couponDiscount + deliveryFee + (giftWrap ? 99 : 0));
  if (paymentIntent) {
    const verifiedIntent = paymentIntent;
    if (Number(verifiedIntent.amount_paise) !== Math.round(total * 100)) {
      fail(409, 'Your cart changed after payment started. Please contact support before retrying.');
    }
    let payment = await razorpayRequest(`/payments/${encodeURIComponent(String(req.body.razorpay_payment_id))}`, 'GET') as {
      order_id?: string; amount?: number; status?: string; id?: string; method?: string;
    };
    if (payment.order_id !== verifiedIntent.razorpay_order_id ||
        Number(payment.amount) !== Number(verifiedIntent.amount_paise)) {
      fail(400, 'Razorpay payment details do not match this order');
    }
    if (payment.status === 'authorized') {
      payment = await razorpayRequest(`/payments/${encodeURIComponent(String(req.body.razorpay_payment_id))}/capture`, 'POST', {
        amount: verifiedIntent.amount_paise,
        currency: 'INR'
      }) as typeof payment;
    }
    if (payment.status !== 'captured') fail(402, 'Razorpay has not captured this payment. Your order was not placed.');
    let verifiedMethod: Exclude<Order['paymentMethod'], 'COD'>;
    switch (payment.method) {
      case 'upi':
        verifiedMethod = 'UPI';
        break;
      case 'card':
        verifiedMethod = 'Card';
        break;
      case 'netbanking':
        verifiedMethod = 'Netbanking';
        break;
      case 'wallet':
        verifiedMethod = 'Wallet';
        break;
      default:
        return fail(402, 'Razorpay returned an unsupported payment method. Your order was not confirmed.');
    }
    paymentMethod = verifiedMethod;
  }
  const now = new Date();
  const location = findLocationByCityOrState(`${address.city}, ${address.state}`);
  const deliveryDays = location
    ? deliverySpeed === 'express' ? location.expressDays : location.standardDays
    : deliverySpeed === 'express' ? 2 : 4;
  const deliveryDate = new Date(now.getTime() + deliveryDays * 86400000);
  const id = `VYO-${randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase()}`;
  const createdAt = now.toISOString();
  const estimatedDeliveryDate = deliveryDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const order: Order = {
    id,
    date: now.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
    createdAt,
    customerName: req.user!.name || address.fullName,
    customerEmail: req.user!.email || undefined,
    customerPhone: req.user!.phone || address.phone,
    items: cartRows.map((row, index) => ({
      productId: row.product_id,
      name: products[index].name,
      category: products[index].category,
      price: products[index].discountPrice,
      quantity: row.quantity,
      size: row.selected_size || undefined,
      color: row.selected_color || undefined,
      image: products[index].primaryImage
    })),
    subtotal,
    discount,
    couponApplied: coupon?.code,
    couponDiscount,
    ...(coupon?.applicableCategories?.length ? { couponApplicableCategories: coupon.applicableCategories } : {}),
    giftWrap,
    deliveryFee,
    total,
    paymentMethod,
    paymentStatus: paymentIntent ? 'Paid' : 'Pending COD',
    paymentId: paymentIntent ? String(req.body.razorpay_payment_id) : undefined,
    paymentOrderId: paymentIntent?.razorpay_order_id,
    ...(paymentIntent ? {
      isSimulatedPayment: paymentSimulated,
      paymentProviderMode: paymentSimulated ? 'simulated_razorpay_test' : 'razorpay_gateway'
    } : {
      paymentProviderMode: 'cod'
    }),
    shippingAddress: address,
    billingAddress: address,
    status: 'placed',
    statusHistory: [{
      status: 'placed',
      timestamp: createdAt,
      note: paymentIntent
        ? (paymentSimulated
          ? 'Order placed with verified simulated Razorpay test payment'
          : 'Order placed with verified Razorpay payment')
        : 'Order placed (Cash on Delivery)',
      updatedBy: req.user!.name || 'Customer'
    }],
    shipment: {
      shipmentStatus: 'pending',
      estimatedDeliveryDate
    },
    estimatedDeliveryDate,
  };

  let paymentClaimed = false;
  let txOutcome: { duplicateOrder: Order | null };
  try {
    txOutcome = await database.transaction(async (tx) => {
      const duplicateOrder = await tx.get<{ data_json: string }>(
        'SELECT data_json FROM orders WHERE user_id = ? AND idempotency_key = ?',
        req.user!.id,
        idempotencyKey
      );
      if (duplicateOrder) {
        return { duplicateOrder: JSON.parse(duplicateOrder.data_json) as Order };
      }
      if (paymentIntent) {
        const claimedIntent = await tx.run(
          `UPDATE payment_intents SET status = 'processing'
           WHERE razorpay_order_id = ? AND user_id = ? AND status = 'pending'`,
          paymentIntent.razorpay_order_id,
          req.user!.id
        );
        if (Number(claimedIntent.changes) !== 1) fail(409, 'This payment has already been used for an order');
        paymentClaimed = true;
      }
      const activeUserRow = await tx.get<{ is_active: number | null }>(
        'SELECT is_active FROM users WHERE id = ?',
        req.user!.id
      );
      if (!activeUserRow || Number(activeUserRow.is_active ?? 1) === 0) {
        fail(403, 'Your account has been deactivated and cannot place orders.');
      }
      const orderStamp = new Date().toISOString();
      if (coupon) {
        if (coupon.perUserLimit !== null && coupon.perUserLimit !== undefined) {
          const currentUserUsage = await tx.get<{ count: number | string }>(
            `SELECT COUNT(*) AS count FROM coupon_usages WHERE ${eqNoCase('coupon_code')} AND user_id = ?`,
            coupon.code,
            req.user!.id
          );
          if (Number(currentUserUsage?.count || 0) >= coupon.perUserLimit) {
            fail(409, `You have already reached the per-customer usage limit (${coupon.perUserLimit}) for this coupon`);
          }
        }
        const couponClaim = await tx.run(
          `UPDATE coupons
           SET used_count = used_count + 1, updated_at = ?
           WHERE ${eqNoCase('code')}
             AND COALESCE(is_active, 1) = 1
             AND (usage_limit IS NULL OR used_count < usage_limit)`,
          orderStamp,
          coupon.code
        );
        if (Number(couponClaim.changes) !== 1) {
          fail(409, 'This coupon is no longer available or has reached its usage limit');
        }
        const refreshedCouponRow = (await tx.get<CouponDbRow>(
          `SELECT code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at
           FROM coupons WHERE ${eqNoCase('code')}`,
          coupon.code
        ))!;
        const updatedCouponJson = hydrateCouponRow(refreshedCouponRow);
        await tx.run(
          `UPDATE coupons SET data_json = ? WHERE ${eqNoCase('code')}`,
          JSON.stringify(updatedCouponJson),
          coupon.code
        );

        const usageId = `CU-${randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()}`;
        await tx.run(
          `INSERT INTO coupon_usages (id, coupon_code, order_id, user_id, customer_name, customer_email, discount_amount, order_total, used_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          usageId,
          coupon.code,
          order.id,
          req.user!.id,
          req.user!.name || address.fullName,
          req.user!.email || '',
          couponDiscount,
          total,
          orderStamp
        );
      }

      for (const row of cartRows) {
        const stockUpdate = await tx.run(
          'UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ? AND COALESCE(is_active, 1) = 1',
          row.quantity,
          row.product_id,
          row.quantity
        );
        if (Number(stockUpdate.changes) !== 1) fail(409, 'A cart item no longer has enough stock');
        const current = (await tx.get<{ stock: number; sku: string | null; data_json: string }>(
          'SELECT stock, sku, data_json FROM products WHERE id = ?',
          row.product_id
        ))!;
        const currentProduct = JSON.parse(current.data_json) as Product;
        const newStock = Number(current.stock);
        const prevStock = newStock + row.quantity;
        currentProduct.stockQuantity = Math.max(0, newStock);
        currentProduct.inStock = currentProduct.stockQuantity > 0;
        currentProduct.updatedAt = orderStamp;
        await tx.run(
          'UPDATE products SET data_json = ?, updated_at = ? WHERE id = ?',
          JSON.stringify(currentProduct),
          orderStamp,
          row.product_id
        );
        await recordInventoryLog({
          productId: row.product_id,
          sku: current.sku || currentProduct.sku || '',
          productName: currentProduct.name,
          previousQuantity: prevStock,
          adjustedQuantity: -row.quantity,
          newQuantity: currentProduct.stockQuantity,
          reason: 'order_sale',
          note: `Order #${order.id}`,
          adminId: req.user!.id,
          adminName: req.user!.name || 'Customer',
          createdAt: orderStamp
        });
      }
      await tx.run(
        'INSERT INTO orders (id, user_id, status, data_json, idempotency_key) VALUES (?, ?, ?, ?, ?)',
        order.id,
        req.user!.id,
        order.status,
        JSON.stringify(order),
        idempotencyKey
      );
      if (paymentIntent) {
        const completedIntent = await tx.run(
          `UPDATE payment_intents SET status = 'completed', order_id = ?, payment_id = ?
           WHERE razorpay_order_id = ? AND status = 'processing'`,
          order.id,
          String(req.body.razorpay_payment_id),
          paymentIntent.razorpay_order_id
        );
        if (Number(completedIntent.changes) !== 1) fail(409, 'This payment has already been used for an order');
      }
      await tx.run('DELETE FROM cart_items WHERE user_id = ?', req.user!.id);
      await applyOrderLoyaltyPoints({
        userId: req.user!.id,
        delta: Math.round(total / 10),
        reason: 'Order reward points',
        note: `Order #${order.id}`,
        actorId: req.user!.id,
        createdAt: orderStamp
      });
      return { duplicateOrder: null };
    });
  } catch (error) {
    if (paymentIntent && paymentClaimed) {
      const rollbackPaymentId = String(req.body.razorpay_payment_id || '');
      const rollbackIdempotencyKey = `order-rollback-${paymentIntent.razorpay_order_id}`;
      const rollbackNow = new Date().toISOString();
      const existingRollback = await database.get<{ status: string }>(
        'SELECT status FROM payment_rollback_refunds WHERE razorpay_order_id = ?',
        paymentIntent.razorpay_order_id
      );

      if (existingRollback?.status !== 'refunded') {
        await database.run(
          `INSERT INTO payment_rollback_refunds (
            id, razorpay_order_id, payment_id, user_id, amount_paise,
            idempotency_key, status, gateway_refund_id, last_error, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'processing', '', '', ?, ?)
          ON CONFLICT(razorpay_order_id) DO UPDATE SET
            status = CASE WHEN payment_rollback_refunds.status = 'refunded' THEN 'refunded' ELSE 'processing' END,
            updated_at = excluded.updated_at`,
          `RBR-${randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()}`,
          paymentIntent.razorpay_order_id,
          rollbackPaymentId,
          req.user!.id,
          paymentIntent.amount_paise,
          rollbackIdempotencyKey,
          rollbackNow,
          rollbackNow
        );

        try {
          const rollbackResult = await razorpayRequest(
            `/payments/${encodeURIComponent(rollbackPaymentId)}/refund`,
            'POST',
            {
              amount: paymentIntent.amount_paise,
              notes: {
                razorpayOrderId: paymentIntent.razorpay_order_id,
                reason: 'Automatic rollback after order creation failure'
              }
            },
            { 'X-Refund-Idempotency': rollbackIdempotencyKey }
          ) as { id?: unknown };
          const gatewayRefundId = typeof rollbackResult?.id === 'string' ? rollbackResult.id : '';
          const finishedAt = new Date().toISOString();
          await database.run(
            `UPDATE payment_rollback_refunds
             SET status = 'refunded', gateway_refund_id = ?, last_error = '', updated_at = ?
             WHERE razorpay_order_id = ?`,
            gatewayRefundId,
            finishedAt,
            paymentIntent.razorpay_order_id
          );
          await database.run(
            `UPDATE payment_intents SET status = 'refunded', payment_id = ?
             WHERE razorpay_order_id = ?`,
            rollbackPaymentId,
            paymentIntent.razorpay_order_id
          );
        } catch (refundError) {
          const failedAt = new Date().toISOString();
          const redactedError = redactNotificationError(refundError);
          await database.run(
            `UPDATE payment_rollback_refunds
             SET status = 'failed', last_error = ?, updated_at = ?
             WHERE razorpay_order_id = ?`,
            redactedError,
            failedAt,
            paymentIntent.razorpay_order_id
          );
          await database.run(
            `UPDATE payment_intents SET status = 'refund_failed', payment_id = ?
             WHERE razorpay_order_id = ?`,
            rollbackPaymentId,
            paymentIntent.razorpay_order_id
          );
          await database.run(
            `INSERT INTO admin_notifications (id, event_key, type, severity, title, message, target_tab, entity_id, created_at)
             VALUES (?, ?, 'refund_failed', 'critical', 'Automatic rollback refund failed', ?, 'refunds', ?, ?)
             ON CONFLICT (event_key) DO NOTHING`,
            randomUUID(),
            `rollback-refund-failed:${paymentIntent.razorpay_order_id}`,
            `Order creation failed after payment ${rollbackPaymentId}; automatic rollback refund requires manual reconciliation.`,
            paymentIntent.razorpay_order_id,
            failedAt
          );
          console.error('Could not automatically refund a captured payment after order creation failed:', redactedError);
        }
      }
    }
    throw error;
  }
  if (txOutcome.duplicateOrder) {
    return res.json({ order: txOutcome.duplicateOrder });
  }
  if (explicitWhatsAppOptIn) {
    const consentNow = new Date().toISOString();
    await database.run(
      'UPDATE users SET whatsapp_opt_in = 1, whatsapp_opt_in_at = ?, whatsapp_opt_out_at = NULL, updated_at = ? WHERE id = ?',
      consentNow,
      consentNow,
      req.user!.id
    );
  }
  try {
    await insertAdminNotification(`order:${order.id}`, 'new_order', 'info', 'New order received', `Order ${order.id} was placed.`, 'orders', order.id, order.createdAt || new Date().toISOString());
    await enqueueNotificationEvent(`order_confirmed:${order.id}`, 'order_confirmed', 'order', order.id, order.id, '', order.total);
    await enqueueNotificationEvent(`admin_new_order:${order.id}`, 'admin_new_order', 'order', order.id, order.id, '', order.total);
  } catch (notifyError) {
    console.warn('[notifications] Could not queue new order notifications:', redactNotificationError(notifyError));
  }
  res.status(201).json({ order });
}));

const orderStatuses: OrderStatus[] = [
  'placed', 'confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'
];

const allowedOrderTransitions: Record<OrderStatus, OrderStatus[]> = {
  placed: ['confirmed', 'processing', 'packed', 'cancelled'],
  confirmed: ['processing', 'packed', 'cancelled'],
  processing: ['packed', 'shipped', 'cancelled'],
  packed: ['shipped', 'out_for_delivery', 'cancelled'],
  shipped: ['out_for_delivery', 'delivered'],
  out_for_delivery: ['delivered'],
  delivered: [],
  cancelled: []
};

app.get('/api/admin/cancellation-requests', ...authenticate(async (req, res) => {
  assertStaffPermission(req, 'manage_orders');
  const requests = await database.all(`SELECT cr.*, u.name AS customer_name, u.email AS customer_email
    FROM order_cancellation_requests cr LEFT JOIN users u ON u.id = cr.user_id
    ORDER BY CASE cr.status WHEN 'pending' THEN 0 ELSE 1 END, cr.created_at DESC`);
  res.json({ requests });
}));

app.patch('/api/admin/cancellation-requests/:requestId', ...authenticate(async (req, res) => {
  assertStaffPermission(req, 'manage_orders');
  const decision = req.body.decision === 'approve' ? 'approved' : req.body.decision === 'reject' ? 'rejected' : '';
  const note = typeof req.body.note === 'string' ? req.body.note.trim().slice(0, 300) : '';
  if (!decision) fail(400, 'Choose approve or reject.');
  if (decision === 'rejected' && note.length < 3) fail(400, 'A reason is required when rejecting a cancellation.');
  const now = new Date().toISOString();
  const result = await database.transaction(async (): Promise<{ requestId: string; order: Order | null }> => {
    const request = await database.get<{ id: string; order_id: string; reason: string }>(
      "SELECT * FROM order_cancellation_requests WHERE id = ? AND status = 'pending'",
      req.params.requestId
    );
    if (!request) return fail(404, 'Pending cancellation request not found.');
    let updatedOrder: Order | null = null;
    if (decision === 'approved') {
      const orderRow = await database.get<{ user_id: string; data_json: string; created_at: string }>(
        'SELECT user_id, data_json, created_at FROM orders WHERE id = ?',
        request.order_id
      );
      if (!orderRow) return fail(404, 'Order no longer exists.');
      const order = hydrateOrder(orderRow.data_json, orderRow.created_at);
      if (!(allowedOrderTransitions[order.status] || []).includes('cancelled')) fail(409, 'Order has moved beyond the cancellation window.');
      const shouldReversePoints = !order.stockRestored;
      if (!order.stockRestored) {
        for (const item of order.items) {
          const productRow = await database.get<{ data_json: string; stock: number; sku: string | null }>(
            'SELECT data_json, stock, sku FROM products WHERE id = ?',
            item.productId
          );
          if (!productRow) continue;
          const product = JSON.parse(productRow.data_json) as Product;
          const nextStock = Number(productRow.stock) + item.quantity;
          product.stockQuantity = nextStock; product.inStock = nextStock > 0; product.updatedAt = now;
          await database.run(
            'UPDATE products SET data_json = ?, stock = ?, updated_at = ? WHERE id = ?',
            JSON.stringify(product), nextStock, now, item.productId
          );
          await recordInventoryLog({ productId: item.productId, sku: productRow.sku || product.sku || '', productName: product.name, previousQuantity: Number(productRow.stock), adjustedQuantity: item.quantity, newQuantity: nextStock, reason: 'order_cancel_restock', note: `Order #${order.id} cancellation approved`, adminId: req.user!.id, adminName: req.user!.name || req.user!.email || 'Administrator', createdAt: now });
        }
        order.stockRestored = true;
      }
      if (shouldReversePoints) {
        await applyOrderLoyaltyPoints({
          userId: orderRow.user_id,
          delta: -Math.round(Number(order.total || 0) / 10),
          reason: 'Order cancellation points reversal',
          note: `Order #${order.id} cancelled`,
          actorId: req.user!.id,
          createdAt: now
        });
      }
      order.status = 'cancelled'; order.cancelledAt = now; order.cancellationReason = request.reason;
      order.shipment = { ...order.shipment, shipmentStatus: 'cancelled' };
      order.statusHistory = [...(order.statusHistory || []), { status: 'cancelled', timestamp: now, note: `Customer cancellation approved: ${request.reason}`, updatedBy: req.user!.name || req.user!.email || 'Administrator' }];
      await database.run('UPDATE orders SET status = ?, data_json = ? WHERE id = ?', order.status, JSON.stringify(order), request.order_id);
      updatedOrder = order;
    }
    await database.run('UPDATE order_cancellation_requests SET status = ?, admin_note = ?, updated_at = ? WHERE id = ?', decision, note, now, request.id);
    return { requestId: request.id, order: updatedOrder };
  });
  await recordAdminActivity(req, `order_cancellation.${decision}`, 'order', result.requestId, { note });
  if (decision === 'approved' && result.order) {
    try {
      await enqueueNotificationEvent(`order_status_updated:${result.order.id}:cancelled`, 'order_status_updated', 'order', result.order.id, result.order.id, '', result.order.total);
    } catch (notifyError) {
      console.warn('[notifications] Could not queue cancellation notification:', redactNotificationError(notifyError));
    }
  }
  res.json({ ...result, status: decision });
}));

app.get('/api/admin/reviews', ...authenticate(async (req, res) => {
  assertStaffPermission(req, 'manage_reviews');
  const rows = await database.all<ReviewDbRow>(`
    SELECT r.*, p.name AS product_name
    FROM product_reviews r
    LEFT JOIN products p ON p.id = r.product_id
    ORDER BY CASE r.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 WHEN 'hidden' THEN 2 ELSE 3 END, r.created_at DESC
    LIMIT 300
  `);
  const reviews = rows.map(hydrateReviewRow);
  const totalReviews = reviews.length;
  const pendingReviews = reviews.filter((r) => r.status === 'pending').length;
  const approvedReviews = reviews.filter((r) => r.status === 'approved').length;
  const rejectedReviews = reviews.filter((r) => r.status === 'rejected').length;
  const hiddenReviews = reviews.filter((r) => r.status === 'hidden').length;
  const averageRating = totalReviews > 0
    ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews).toFixed(1))
    : 0;

  const byProduct = new Map<string, { productId: string; productName: string; approvedCount: number; pendingCount: number; ratings: number[] }>();
  for (const rev of reviews) {
    const pid = rev.productId || 'unknown';
    const existing = byProduct.get(pid) || {
      productId: pid,
      productName: rev.productName || pid,
      approvedCount: 0,
      pendingCount: 0,
      ratings: []
    };
    if (rev.status === 'approved') existing.approvedCount += 1;
    if (rev.status === 'pending') existing.pendingCount += 1;
    existing.ratings.push(rev.rating);
    byProduct.set(pid, existing);
  }
  const productSummaries = [...byProduct.values()].map((entry) => ({
    productId: entry.productId,
    productName: entry.productName,
    approvedCount: entry.approvedCount,
    pendingCount: entry.pendingCount,
    averageRating: entry.ratings.length > 0
      ? Number((entry.ratings.reduce((s, v) => s + v, 0) / entry.ratings.length).toFixed(1))
      : 0
  }));

  res.json({
    reviews,
    stats: {
      totalReviews,
      pendingReviews,
      approvedReviews,
      rejectedReviews,
      hiddenReviews,
      averageRating
    },
    productSummaries
  });
}));

app.patch('/api/admin/reviews/:reviewId', ...authenticate(async (req, res) => {
  assertStaffPermission(req, 'manage_reviews');
  const reviewId = String(req.params.reviewId || '').trim();
  const status = typeof req.body.status === 'string' ? req.body.status.trim() : '';
  const adminNote = typeof req.body.adminNote === 'string' ? req.body.adminNote.trim().slice(0, 300) : '';
  if (!['pending', 'approved', 'rejected', 'hidden'].includes(status)) {
    fail(400, 'Select a valid moderation status (pending, approved, rejected, or hidden).');
  }
  const existing = await database.get<{ id: string; product_id: string }>(
    'SELECT id, product_id FROM product_reviews WHERE id = ?',
    reviewId
  );
  if (!existing) return fail(404, 'Review record not found.');

  const now = new Date().toISOString();
  await database.run(
    'UPDATE product_reviews SET status = ?, admin_note = ?, updated_at = ? WHERE id = ?',
    status, adminNote, now, reviewId
  );

  await syncProductReviewAggregates(existing.product_id);
  await recordAdminActivity(req, 'review.moderated', 'product_review', reviewId, { status, adminNote });

  const updated = (await database.get<ReviewDbRow>(
    'SELECT r.*, p.name AS product_name FROM product_reviews r LEFT JOIN products p ON p.id = r.product_id WHERE r.id = ?',
    reviewId
  ))!;
  res.json({ review: hydrateReviewRow(updated) });
}));

app.delete('/api/admin/reviews/:reviewId', ...authenticate(async (req, res) => {
  assertStaffPermission(req, 'manage_reviews');
  const reviewId = String(req.params.reviewId || '').trim();
  const existing = await database.get<{ id: string; product_id: string; user_name: string; rating: number; status: string }>(
    'SELECT id, product_id, user_name, rating, status FROM product_reviews WHERE id = ?',
    reviewId
  );
  if (!existing) return fail(404, 'Review record not found.');

  await database.run('DELETE FROM product_reviews WHERE id = ?', reviewId);
  await syncProductReviewAggregates(existing.product_id);
  await recordAdminActivity(req, 'review.deleted', 'product_review', reviewId, {
    productId: existing.product_id,
    reviewer: existing.user_name,
    previousStatus: existing.status,
    rating: existing.rating
  });

  res.json({ success: true, reviewId });
}));

const humanizeOrderStatus = (status: string) =>
  status.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

const DEFAULT_CATEGORY_LABELS: Record<string, string> = {
  fashion: 'Couture & Fashion',
  jewellery: 'Fine Jewellery',
  beauty: 'Ayurveda & Beauty',
  electronics: 'Electronics & Audio',
  home: 'Living & Decor',
  footwear: 'Artisan Footwear',
  bags: 'Bags & Luggage',
  toys: 'Toys & Games',
  stationery: 'Books & Stationery',
  fitness: 'Sports & Fitness',
  essentials: 'Gourmet Pantry',
  gifting: 'Gifts & Hampers'
};

const resolveCategoryLabel = (id: string, storedLabel?: string | null) =>
  resolveCanonicalCategoryLabel(id, storedLabel);

app.patch('/api/orders/:orderId/status', ...authenticate(async (req, res) => {
  assertStaffPermission(req, 'manage_orders');
  const nextStatus = req.body.status as OrderStatus;
  const note = typeof req.body.note === 'string' ? req.body.note.trim().slice(0, 300) : '';
  if (!orderStatuses.includes(nextStatus)) fail(400, 'Invalid order status');

  const nowIso = new Date().toISOString();
  let previousStatusForAudit: OrderStatus | null = null;

  const txOutcome = await database.transaction(async (): Promise<{ noopOrder?: Order; updatedOrder?: Order }> => {
    const row = await database.get<{
      user_id: string; data_json: string; created_at: string;
      user_name: string | null; user_email: string | null; user_phone: string | null;
    }>(`
      SELECT o.user_id, o.data_json, o.created_at, u.name AS user_name, u.email AS user_email, u.phone AS user_phone
      FROM orders o
      LEFT JOIN users u ON u.id = o.user_id
      WHERE o.id = ?
    `, req.params.orderId);
    if (row === undefined) return fail(404, 'Order not found');

    const order = hydrateOrder(row.data_json, row.created_at, {
      name: row.user_name,
      email: row.user_email,
      phone: row.user_phone
    });

    if (order.status === nextStatus) {
      return { noopOrder: order };
    }

    const allowed = allowedOrderTransitions[order.status] || [];
    if (!allowed.includes(nextStatus)) {
      fail(400, `Cannot change order from ${humanizeOrderStatus(order.status)} to ${humanizeOrderStatus(nextStatus)}.`);
    }

    const previousStatus = order.status;
    previousStatusForAudit = previousStatus;
    if (nextStatus === 'cancelled') {
      const shouldReversePoints = !order.stockRestored;
      if (!order.stockRestored) {
        for (const item of order.items) {
          const prodRow = await database.get<{ data_json: string; stock: number; sku: string | null }>(
            'SELECT data_json, stock, sku FROM products WHERE id = ?',
            item.productId
          );
          if (prodRow) {
            const prevStock = Number(prodRow.stock);
            await database.run('UPDATE products SET stock = stock + ? WHERE id = ?', item.quantity, item.productId);
            const product = JSON.parse(prodRow.data_json) as Product;
            product.stockQuantity = Math.max(0, prevStock + item.quantity);
            product.inStock = product.stockQuantity > 0;
            product.updatedAt = nowIso;
            await database.run(
              'UPDATE products SET data_json = ?, stock = ?, updated_at = ? WHERE id = ?',
              JSON.stringify(product), product.stockQuantity, nowIso, item.productId
            );
            await recordInventoryLog({
              productId: item.productId,
              sku: prodRow.sku || product.sku || '',
              productName: product.name,
              previousQuantity: prevStock,
              adjustedQuantity: item.quantity,
              newQuantity: product.stockQuantity,
              reason: 'order_cancel_restock',
              note: `Order #${order.id} cancelled`,
              adminId: req.user!.id,
              adminName: req.user!.name || req.user!.email || 'Administrator',
              createdAt: nowIso
            });
          }
        }
        order.stockRestored = true;
      }
      if (shouldReversePoints) {
        await applyOrderLoyaltyPoints({
          userId: row.user_id,
          delta: -Math.round(Number(order.total || 0) / 10),
          reason: 'Order cancellation points reversal',
          note: `Order #${order.id} cancelled`,
          actorId: req.user!.id,
          createdAt: nowIso
        });
      }
      order.cancelledAt = nowIso;
      order.cancellationReason = note || 'Cancelled by store administrator';
      order.shipment = {
        ...order.shipment,
        shipmentStatus: 'cancelled'
      };
      if (order.paymentStatus === 'Paid' || order.paymentStatus === 'Partially Refunded') {
        await database.run(
          `INSERT INTO admin_notifications (id, event_key, type, severity, title, message, target_tab, entity_id, created_at)
           VALUES (?, ?, 'refund_status', 'warning', 'Cancelled paid order awaits refund', ?, 'refunds', ?, ?)
           ON CONFLICT (event_key) DO NOTHING`,
          randomUUID(),
          `order-cancelled-refund-due:${order.id}`,
          `Paid order #${order.id} (₹${Number(order.total || 0).toLocaleString('en-IN')}) was cancelled and requires refund processing.`,
          order.id,
          nowIso
        );
      }
    } else if (nextStatus === 'packed') {
      order.shipment = {
        ...order.shipment,
        shipmentStatus: 'packed'
      };
    } else if (nextStatus === 'shipped') {
      order.shipment = {
        ...order.shipment,
        shipmentStatus: 'dispatched',
        dispatchDate: order.shipment?.dispatchDate || nowIso.slice(0, 10)
      };
    } else if (nextStatus === 'out_for_delivery') {
      order.shipment = {
        ...order.shipment,
        shipmentStatus: 'out_for_delivery'
      };
    } else if (nextStatus === 'delivered') {
      const actualDate = order.shipment?.actualDeliveryDate || order.shipment?.deliveredDate || nowIso.slice(0, 10);
      order.shipment = {
        ...order.shipment,
        shipmentStatus: 'delivered',
        deliveredDate: actualDate,
        actualDeliveryDate: actualDate
      };
      if (order.paymentMethod === 'COD' && order.paymentStatus === 'Pending COD') {
        order.paymentStatus = 'Paid';
      }
    }

    order.status = nextStatus;
    order.statusHistory = [
      ...(order.statusHistory || []),
      {
        status: nextStatus,
        timestamp: nowIso,
        note: note || (nextStatus === 'cancelled'
          ? 'Order cancelled and eligible inventory restored'
          : nextStatus === 'delivered' && order.paymentMethod === 'COD'
            ? 'Order delivered and COD cash collected'
            : `Status updated to ${humanizeOrderStatus(nextStatus)}`),
        updatedBy: req.user!.name || req.user!.email || 'Administrator'
      }
    ];

    const result = await database.run(
      'UPDATE orders SET status = ?, data_json = ? WHERE id = ? AND status = ?',
      nextStatus, JSON.stringify(order), req.params.orderId, previousStatus
    );
    if (Number(result.changes) !== 1) {
      fail(409, 'Order status was updated concurrently. Please refresh and try again.');
    }
    if (['packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'].includes(nextStatus) && order.shipment?.shipmentStatus) {
      await recordShipmentHistory({
        orderId: order.id,
        shipmentStatus: order.shipment.shipmentStatus,
        courierName: order.shipment.courierName || order.courierName,
        trackingNumber: order.shipment.trackingNumber || order.trackingNumber,
        dispatchDate: order.shipment.dispatchDate,
        estimatedDeliveryDate: order.shipment.estimatedDeliveryDate || order.estimatedDeliveryDate,
        actualDeliveryDate: order.shipment.actualDeliveryDate || order.shipment.deliveredDate,
        notes: note || `Order status updated to ${humanizeOrderStatus(nextStatus)}`,
        updatedBy: req.user!.name || req.user!.email || 'Administrator',
        createdAt: nowIso
      });
    }
    const [enriched] = await attachShipmentHistoryToOrders([order]);
    return { updatedOrder: enriched };
  });

  if (txOutcome.noopOrder) {
    return res.json({ order: txOutcome.noopOrder });
  }
  const updatedOrder = txOutcome.updatedOrder!;
  await recordAdminActivity(req, 'order.status_updated', 'order', req.params.orderId, { previousStatus: previousStatusForAudit, status: nextStatus });
  await recordAdminActivity(req, 'shipment.updated', 'order', req.params.orderId, { status: updatedOrder?.shipment?.shipmentStatus || '' });
  try {
    await enqueueNotificationEvent(
      `order_status_updated:${updatedOrder.id}:${nextStatus}`,
      'order_status_updated',
      'order',
      updatedOrder.id,
      updatedOrder.id,
      '',
      updatedOrder.total
    );
  } catch (notifyError) {
    console.warn('[notifications] Could not queue order status notification:', redactNotificationError(notifyError));
  }
  res.json({ order: updatedOrder });
}));

app.post('/api/orders/:orderId/payment/simulate', ...authenticate(async (req, res) => {
  requireCustomerOnly(req);
  const { credentials } = getRazorpayCredentials();
  if ((isProductionEnv && !demoModeEnabled) || razorpayMode === 'live' || !credentials?.simulated) {
    fail(403, 'Simulated payment completion is disabled in production and live payment mode.');
  }
  const outcome = req.body.outcome === 'success' ? 'success' : req.body.outcome === 'failure' ? 'failure' : '';
  if (!outcome) fail(400, 'Choose success or failure');

  const nowIso = new Date().toISOString();
  const updatedOrder = await database.transaction(async (): Promise<Order> => {
    const row = await database.get<{
      user_id: string; data_json: string; created_at: string;
      user_name: string | null; user_email: string | null; user_phone: string | null;
    }>(`
      SELECT o.user_id, o.data_json, o.created_at, u.name AS user_name, u.email AS user_email, u.phone AS user_phone
      FROM orders o LEFT JOIN users u ON u.id = o.user_id WHERE o.id = ?
    `, req.params.orderId);
    if (!row) return fail(404, 'Order not found');
    if (row.user_id !== req.user!.id && req.user!.role !== 'admin') {
      return fail(403, 'You do not have permission to update this order payment');
    }

    const order = hydrateOrder(row.data_json, row.created_at, {
      name: row.user_name,
      email: row.user_email,
      phone: row.user_phone
    });
    if (!order.isSimulatedPayment || order.paymentStatus !== 'Pending' || order.status === 'cancelled') {
      fail(409, 'Only active orders with a pending simulated payment can be settled here.');
    }

    if (outcome === 'success') {
      const settledPaymentId = `pay_sim_${randomUUID().replaceAll('-', '').slice(0, 14).toUpperCase()}`;
      order.paymentStatus = 'Paid';
      order.paymentId = settledPaymentId;
      order.statusHistory = [
        ...(order.statusHistory || []),
        {
          status: order.status,
          timestamp: nowIso,
          note: `Simulated Razorpay payment confirmed (${settledPaymentId})`,
          updatedBy: req.user!.name || 'Customer'
        }
      ];
      await database.run('UPDATE orders SET data_json = ? WHERE id = ?', JSON.stringify(order), order.id);
      if (order.paymentOrderId) {
        await database.run(`
          UPDATE payment_intents SET status = 'completed', payment_id = ?, updated_at = ?
          WHERE razorpay_order_id = ?
        `, settledPaymentId, nowIso, order.paymentOrderId);
      }
    } else {
      if (!order.stockRestored) {
        for (const item of order.items) {
          const prodRow = await database.get<{ data_json: string; stock: number; sku: string | null }>(
            'SELECT data_json, stock, sku FROM products WHERE id = ?',
            item.productId
          );
          if (!prodRow) continue;
          const prevStock = Number(prodRow.stock);
          const product = JSON.parse(prodRow.data_json) as Product;
          product.stockQuantity = Math.max(0, prevStock + item.quantity);
          product.inStock = product.stockQuantity > 0;
          product.updatedAt = nowIso;
          await database.run(
            'UPDATE products SET data_json = ?, stock = ?, updated_at = ? WHERE id = ?',
            JSON.stringify(product), product.stockQuantity, nowIso, item.productId
          );
          await recordInventoryLog({
            productId: item.productId,
            sku: prodRow.sku || product.sku || '',
            productName: product.name,
            previousQuantity: prevStock,
            adjustedQuantity: item.quantity,
            newQuantity: product.stockQuantity,
            reason: 'order_cancel_restock',
            note: `Order #${order.id} cancelled due to simulated payment failure`,
            adminId: req.user!.id,
            adminName: req.user!.name || 'Customer',
            createdAt: nowIso
          });
        }
        order.stockRestored = true;
        await applyOrderLoyaltyPoints({
          userId: row.user_id,
          delta: -Math.round(Number(order.total || 0) / 10),
          reason: 'Order cancellation points reversal',
          note: `Order #${order.id} simulated payment failed`,
          actorId: req.user!.id,
          createdAt: nowIso
        });
      }
      order.status = 'cancelled';
      order.cancelledAt = nowIso;
      order.cancellationReason = 'Simulated online payment failed before capture';
      order.shipment = { ...order.shipment, shipmentStatus: 'cancelled' };
      order.statusHistory = [
        ...(order.statusHistory || []),
        {
          status: 'cancelled',
          timestamp: nowIso,
          note: 'Simulated payment failed; order cancelled and stock restored',
          updatedBy: req.user!.name || 'Customer'
        }
      ];
      await database.run('UPDATE orders SET status = ?, data_json = ? WHERE id = ?', 'cancelled', JSON.stringify(order), order.id);
      if (order.paymentOrderId) {
        await database.run(`
          UPDATE payment_intents SET status = 'failed', failure_reason = ?, updated_at = ?
          WHERE razorpay_order_id = ?
        `, 'Simulated payment failed while pending', nowIso, order.paymentOrderId);
      }
    }

    const [enriched] = await attachShipmentHistoryToOrders([order]);
    return enriched;
  });

  res.json({ order: updatedOrder });
}));

app.patch('/api/orders/:orderId/payment-status', ...authenticate(async (req, res) => {
  assertStaffPermission(req, 'manage_orders');
  const nextPaymentStatus = req.body.paymentStatus as Order['paymentStatus'];
  const note = typeof req.body.note === 'string' ? req.body.note.trim().slice(0, 300) : '';
  if (!['Paid', 'Pending COD', 'Pending'].includes(nextPaymentStatus)) {
    fail(400, 'Choose a valid payment status (Paid, Pending COD, or Pending)');
  }

  const nowIso = new Date().toISOString();
  let previousPaymentStatus = '';
  const updatedOrder = await database.transaction(async (): Promise<Order> => {
    const row = await database.get<{
      data_json: string; created_at: string;
      user_name: string | null; user_email: string | null; user_phone: string | null;
    }>(`
      SELECT o.data_json, o.created_at, u.name AS user_name, u.email AS user_email, u.phone AS user_phone
      FROM orders o LEFT JOIN users u ON u.id = o.user_id WHERE o.id = ?
    `, req.params.orderId);
    if (!row) return fail(404, 'Order not found');

    const order = hydrateOrder(row.data_json, row.created_at, {
      name: row.user_name,
      email: row.user_email,
      phone: row.user_phone
    });
    if (order.status === 'cancelled' && nextPaymentStatus === 'Paid') {
      fail(409, 'Cannot mark a cancelled order as Paid');
    }
    if (((isProductionEnv && !demoModeEnabled) || razorpayMode === 'live') && order.isSimulatedPayment && nextPaymentStatus === 'Paid') {
      fail(409, 'Simulated test-mode orders cannot be marked Paid in production or live payment mode.');
    }

    previousPaymentStatus = order.paymentStatus;
    if (order.paymentStatus !== nextPaymentStatus) {
      order.paymentStatus = nextPaymentStatus;
      if (nextPaymentStatus === 'Paid' && order.isSimulatedPayment && (!order.paymentId || order.paymentId.startsWith('pay_sim_pend_'))) {
        order.paymentId = `pay_sim_${randomUUID().replaceAll('-', '').slice(0, 14).toUpperCase()}`;
      }
      order.statusHistory = [
        ...(order.statusHistory || []),
        {
          status: order.status,
          timestamp: nowIso,
          note: note || `Payment status updated from ${previousPaymentStatus} to ${nextPaymentStatus}`,
          updatedBy: req.user!.name || req.user!.email || 'Administrator'
        }
      ];
      await database.run('UPDATE orders SET data_json = ? WHERE id = ?', JSON.stringify(order), order.id);
      if (order.paymentOrderId && nextPaymentStatus === 'Paid') {
        await database.run(`
          UPDATE payment_intents SET status = 'completed', payment_id = COALESCE(NULLIF(?, ''), payment_id), updated_at = ?
          WHERE razorpay_order_id = ?
        `, order.paymentId || '', nowIso, order.paymentOrderId);
      }
    }

    const [enriched] = await attachShipmentHistoryToOrders([order]);
    return enriched;
  });

  await recordAdminActivity(req, 'order.payment_status_updated', 'order', req.params.orderId, {
    previousPaymentStatus,
    paymentStatus: nextPaymentStatus
  });
  res.json({ order: updatedOrder });
}));

const allowedShipmentStatuses: ShipmentStatus[] = [
  'pending', 'packed', 'dispatched', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'failed', 'cancelled'
];

const allowedShipmentTransitions: Record<ShipmentStatus, ShipmentStatus[]> = {
  pending: ['packed', 'dispatched', 'shipped', 'in_transit', 'cancelled'],
  packed: ['dispatched', 'shipped', 'in_transit', 'out_for_delivery', 'cancelled'],
  dispatched: ['shipped', 'in_transit', 'out_for_delivery', 'delivered', 'failed'],
  shipped: ['in_transit', 'out_for_delivery', 'delivered', 'failed'],
  in_transit: ['out_for_delivery', 'delivered', 'failed'],
  out_for_delivery: ['delivered', 'failed'],
  failed: ['packed', 'dispatched', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'cancelled'],
  delivered: [],
  cancelled: []
};

app.patch('/api/orders/:orderId/shipment', ...authenticate(async (req, res) => {
  assertStaffPermission(req, 'manage_shipping');
  const body = req.body as OrderShipmentInfo;
  const nowIso = new Date().toISOString();

  const updatedOrder = await database.transaction(async (): Promise<Order> => {
    const row = await database.get<{
      data_json: string; created_at: string;
      user_name: string | null; user_email: string | null; user_phone: string | null;
    }>(`
      SELECT o.data_json, o.created_at, u.name AS user_name, u.email AS user_email, u.phone AS user_phone
      FROM orders o
      LEFT JOIN users u ON u.id = o.user_id
      WHERE o.id = ?
    `, req.params.orderId);
    if (row === undefined) return fail(404, 'Order not found');

    const order = hydrateOrder(row.data_json, row.created_at, {
      name: row.user_name,
      email: row.user_email,
      phone: row.user_phone
    });
    if (order.status === 'cancelled') {
      fail(400, 'Cannot update shipment details on a cancelled order');
    }

    const currentShipmentStatus: ShipmentStatus = order.shipment?.shipmentStatus || 'pending';
    let nextShipmentStatus = currentShipmentStatus;
    if (body.shipmentStatus !== undefined) {
      if (!allowedShipmentStatuses.includes(body.shipmentStatus)) {
        fail(400, 'Invalid shipment status');
      }
      if (body.shipmentStatus !== currentShipmentStatus) {
        const allowedNext = allowedShipmentTransitions[currentShipmentStatus] || [];
        if (!allowedNext.includes(body.shipmentStatus)) {
          fail(
            400,
            `Cannot change shipment from ${humanizeOrderStatus(currentShipmentStatus)} to ${humanizeOrderStatus(body.shipmentStatus)}.`
          );
        }
        nextShipmentStatus = body.shipmentStatus;
      }
    }

    const validateShipmentDateInput = (rawValue: unknown, label: string, allowDisplayDate = false): string | undefined => {
      if (rawValue === undefined || rawValue === null) return undefined;
      if (typeof rawValue !== 'string') return fail(400, `${label} must be a valid date string`);
      const trimmed = rawValue.trim().slice(0, 60);
      if (!trimmed) return undefined;
      if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        const parsed = Date.parse(`${trimmed}T00:00:00.000Z`);
        if (Number.isNaN(parsed) || new Date(parsed).toISOString().slice(0, 10) !== trimmed) {
          return fail(400, `${label} is not a valid calendar date.`);
        }
        return trimmed;
      }
      if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
        const parsed = Date.parse(trimmed);
        if (Number.isNaN(parsed)) return fail(400, `${label} is not a valid ISO timestamp.`);
        return new Date(parsed).toISOString();
      }
      if (allowDisplayDate) {
        const parsed = Date.parse(trimmed);
        if (!Number.isNaN(parsed)) return trimmed;
      }
      return fail(400, `${label} must be a valid YYYY-MM-DD date or ISO timestamp.`);
    };

    const courierName = typeof body.courierName === 'string' ? body.courierName.trim().slice(0, 120) : order.shipment?.courierName;
    const trackingNumber = typeof body.trackingNumber === 'string' ? body.trackingNumber.trim().slice(0, 120) : order.shipment?.trackingNumber;
    const validatedBodyDispatch = body.dispatchDate !== undefined
      ? validateShipmentDateInput(body.dispatchDate, 'Dispatch date')
      : undefined;
    const rawDispatchDate = body.dispatchDate !== undefined
      ? validatedBodyDispatch
      : order.shipment?.dispatchDate;
    const dispatchDate = rawDispatchDate ||
      (['dispatched', 'shipped', 'in_transit'].includes(nextShipmentStatus) ? nowIso.slice(0, 10) : undefined);

    const validatedActualDelivery = body.actualDeliveryDate !== undefined
      ? validateShipmentDateInput(body.actualDeliveryDate, 'Actual delivery date')
      : body.deliveredDate !== undefined
        ? validateShipmentDateInput(body.deliveredDate, 'Delivered date')
        : undefined;
    const rawActualDeliveryDate = (body.actualDeliveryDate !== undefined || body.deliveredDate !== undefined)
      ? validatedActualDelivery
      : (order.shipment?.actualDeliveryDate || order.shipment?.deliveredDate);
    const actualDeliveryDate = nextShipmentStatus === 'delivered'
      ? (rawActualDeliveryDate || nowIso.slice(0, 10))
      : rawActualDeliveryDate;

    const estimatedDeliveryDate = body.estimatedDeliveryDate !== undefined && typeof body.estimatedDeliveryDate === 'string' && body.estimatedDeliveryDate.trim()
      ? (validateShipmentDateInput(body.estimatedDeliveryDate, 'Estimated delivery date', true) || order.estimatedDeliveryDate)
      : order.estimatedDeliveryDate;
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) : order.shipment?.notes;
    const packageWeightGrams = body.packageWeightGrams !== undefined ? body.packageWeightGrams : order.shipment?.packageWeightGrams;
    const packageLengthCm = body.packageLengthCm !== undefined ? body.packageLengthCm : order.shipment?.packageLengthCm;
    const packageWidthCm = body.packageWidthCm !== undefined ? body.packageWidthCm : order.shipment?.packageWidthCm;
    const packageHeightCm = body.packageHeightCm !== undefined ? body.packageHeightCm : order.shipment?.packageHeightCm;

    for (const [label, value] of [
      ['Packed weight', packageWeightGrams],
      ['Package length', packageLengthCm],
      ['Package width', packageWidthCm],
      ['Package height', packageHeightCm]
    ] as const) {
      if (value !== undefined && (!Number.isFinite(value) || value <= 0)) {
        fail(400, `${label} must be a positive number`);
      }
    }

    const previousShipment = order.shipment;
    const shouldRecordShipmentHistory =
      nextShipmentStatus !== currentShipmentStatus ||
      courierName !== previousShipment?.courierName ||
      trackingNumber !== previousShipment?.trackingNumber ||
      dispatchDate !== previousShipment?.dispatchDate ||
      estimatedDeliveryDate !== (previousShipment?.estimatedDeliveryDate || order.estimatedDeliveryDate) ||
      actualDeliveryDate !== (previousShipment?.actualDeliveryDate || previousShipment?.deliveredDate) ||
      notes !== previousShipment?.notes;
    const adminActor = req.user!.name || req.user!.email || 'Administrator';
    order.courierName = courierName || undefined;
    order.trackingNumber = trackingNumber || undefined;
    order.estimatedDeliveryDate = estimatedDeliveryDate;
    order.shipment = {
      ...order.shipment,
      courierName: courierName || undefined,
      trackingNumber: trackingNumber || undefined,
      shipmentStatus: nextShipmentStatus,
      dispatchDate: dispatchDate || undefined,
      estimatedDeliveryDate,
      deliveredDate: actualDeliveryDate || undefined,
      actualDeliveryDate: actualDeliveryDate || undefined,
      notes: notes || undefined,
      packageWeightGrams,
      packageLengthCm,
      packageWidthCm,
      packageHeightCm
    };

    // Safely synchronize Order status forward when shipment status advances
    let syncedOrderStatus: OrderStatus | null = null;
    if (nextShipmentStatus === 'packed' && ['placed', 'confirmed', 'processing'].includes(order.status)) {
      syncedOrderStatus = 'packed';
    } else if (
      ['dispatched', 'shipped', 'in_transit'].includes(nextShipmentStatus) &&
      ['placed', 'confirmed', 'processing', 'packed'].includes(order.status)
    ) {
      syncedOrderStatus = 'shipped';
    } else if (
      nextShipmentStatus === 'out_for_delivery' &&
      ['placed', 'confirmed', 'processing', 'packed', 'shipped'].includes(order.status)
    ) {
      syncedOrderStatus = 'out_for_delivery';
    } else if (
      nextShipmentStatus === 'delivered' &&
      order.status !== 'delivered' &&
      order.status !== 'cancelled'
    ) {
      syncedOrderStatus = 'delivered';
    }

    if ((syncedOrderStatus === 'delivered' || nextShipmentStatus === 'delivered') && order.paymentMethod === 'COD' && order.paymentStatus === 'Pending COD') {
      order.paymentStatus = 'Paid';
    }

    if (syncedOrderStatus && syncedOrderStatus !== order.status) {
      order.status = syncedOrderStatus;
      order.statusHistory = [
        ...(order.statusHistory || []),
        {
          status: syncedOrderStatus,
          timestamp: nowIso,
          note: notes || (syncedOrderStatus === 'delivered' && order.paymentMethod === 'COD'
            ? `Shipment delivered and COD cash collected${courierName ? ` via ${courierName}` : ''}`
            : `Shipment updated to ${humanizeOrderStatus(nextShipmentStatus)}${courierName ? ` via ${courierName}` : ''}`),
          updatedBy: adminActor
        }
      ];
    }

    await database.run(
      'UPDATE orders SET status = ?, data_json = ? WHERE id = ?',
      order.status, JSON.stringify(order), req.params.orderId
    );

    if (shouldRecordShipmentHistory) {
      await recordShipmentHistory({
        orderId: order.id,
        shipmentStatus: nextShipmentStatus,
        courierName: courierName || undefined,
        trackingNumber: trackingNumber || undefined,
        dispatchDate: dispatchDate || undefined,
        estimatedDeliveryDate,
        actualDeliveryDate: actualDeliveryDate || undefined,
        notes: notes || `Shipment ${humanizeOrderStatus(nextShipmentStatus)}${courierName ? ` · ${courierName}` : ''}${trackingNumber ? ` (${trackingNumber})` : ''}`,
        updatedBy: adminActor,
        createdAt: nowIso
      });
    }

    const [enriched] = await attachShipmentHistoryToOrders([order]);
    return enriched;
  });

  try {
    await enqueueNotificationEvent(
      `shipment_updated:${updatedOrder.id}:${updatedOrder.shipment?.shipmentStatus || 'updated'}:${updatedOrder.shipment?.trackingNumber || 'none'}`,
      'shipment_updated',
      'shipment',
      updatedOrder.id,
      updatedOrder.id,
      '',
      updatedOrder.total
    );
  } catch (notifyError) {
    console.warn('[notifications] Could not queue shipment update notification:', redactNotificationError(notifyError));
  }
  res.json({ order: updatedOrder });
}));

const parseOrderTimeMs = (order: Order): number => {
  if (order.createdAt) {
    const ms = Date.parse(order.createdAt);
    if (!Number.isNaN(ms)) return ms;
  }
  const fallback = Date.parse(order.date);
  return Number.isNaN(fallback) ? 0 : fallback;
};

const getIsoWeekKey = (date: Date) => {
  const copy = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = copy.getUTCDay() || 7;
  copy.setUTCDate(copy.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(copy.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((copy.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return {
    key: `${copy.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`,
    label: `W${weekNo} ${copy.getUTCFullYear()}`
  };
};

app.get('/api/admin/summary', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'view_overview');
  const [{ genuineOrders, demoOrders, genuineCustomers, demoCustomers }, productRows, adminSettings] = await Promise.all([
    loadClassifiedFinancialEntities(),
    database.all<ProductDbRow>(
      'SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products'
    ),
    readAdminSettings()
  ]);
  const products = productRows.map(hydrateProductRow);
  const productById = new Map(products.map((product) => [product.id, product]));
  const defaultLowStockThreshold = adminSettings.lowStockThreshold;
  const canManageOrders = effectiveStaffPermissions(req.user!).includes('manage_orders');
  const genuineOrderModels = genuineOrders.map((entry) => enrichOrderItemImages(entry.order, productById));
  const demoOrderModels = demoOrders.map((entry) => enrichOrderItemImages(entry.order, productById));
  const allOrderModels = sortOrderModelsNewestFirst([...genuineOrderModels, ...demoOrderModels]);
  const allCustomers = sortCustomersNewestFirst([...genuineCustomers, ...demoCustomers]);
  const recordedRevenue = roundCurrency(
    allOrderModels.reduce((total, order) => total + Number(order.total || 0), 0)
  );
  const genuineRecordedRevenue = roundCurrency(
    genuineOrderModels.reduce((total, order) => total + Number(order.total || 0), 0)
  );
  const demoRecordedRevenue = roundCurrency(
    demoOrderModels.reduce((total, order) => total + Number(order.total || 0), 0)
  );
  const demoActiveRevenue = roundCurrency(
    demoOrderModels.reduce(
      (total, order) => total + (order.status !== 'cancelled' ? Number(order.total || 0) : 0),
      0
    )
  );

  let simulatedOrders = 0;
  let simulatedRevenue = 0;
  let liveOrders = 0;
  let liveRevenue = 0;
  for (const order of allOrderModels) {
    if (order.status === 'cancelled') continue;
    const isSimulated = isSimulatedOrderPayment(order);
    const amt = Number(order.total || 0);
    if (isSimulated) {
      simulatedOrders += 1;
      simulatedRevenue = roundCurrency(simulatedRevenue + amt);
    } else {
      liveOrders += 1;
      liveRevenue = roundCurrency(liveRevenue + amt);
    }
  }

  res.json({
    customers: allCustomers.length,
    products: products.length,
    orders: allOrderModels.length,
    revenue: recordedRevenue,
    recentOrders: canManageOrders ? allOrderModels.slice(0, 6) : [],
    lowStock: products
      .filter((product) => {
        const threshold = Number.isInteger(product.lowStockThreshold)
          ? Number(product.lowStockThreshold)
          : defaultLowStockThreshold;
        return product.stockQuantity <= threshold;
      })
      .sort((a, b) => a.stockQuantity - b.stockQuantity)
      .slice(0, 8),
    dataScope: 'all_records',
    paymentSummary: {
      simulatedOrders,
      simulatedRevenue,
      liveOrders,
      liveRevenue
    },
    genuineMetrics: {
      customers: genuineCustomers.length,
      orders: genuineOrderModels.length,
      revenue: genuineRecordedRevenue
    },
    demoMetrics: {
      customers: demoCustomers.length,
      orders: demoOrderModels.length,
      revenue: demoRecordedRevenue,
      activeRevenue: demoActiveRevenue,
      recentOrders: canManageOrders ? demoOrderModels.slice(0, 6) : []
    }
  });
}));

const computeAnalyticsPartition = (input: {
  allOrders: ClassifiedOrderEntry[];
  customerRows: ClassifiedCustomerRow[];
  completedRefundRows: CompletedRefundDbRow[];
  products: Product[];
  productById: Map<string, Product>;
  categoryLabelMap: Map<string, string>;
  range: AnalyticsRange;
  granularity: AnalyticsGranularity;
  startMs: number | null;
  endMs: number;
  now: Date;
  lowStockList: Product[];
  outOfStockCount: number;
}) => {
  const {
    allOrders,
    customerRows,
    completedRefundRows,
    products,
    productById,
    categoryLabelMap,
    range,
    granularity,
    startMs,
    endMs,
    now,
    lowStockList,
    outOfStockCount
  } = input;

  const inRange = (ms: number) => (startMs === null ? true : ms >= startMs && ms <= endMs);

  const periodOrders = allOrders.filter(({ order }) => inRange(parseOrderTimeMs(order)));
  const activeOrders = periodOrders.filter(({ order }) => order.status !== 'cancelled');
  const cancelledInPeriod = periodOrders.filter(({ order }) => order.status === 'cancelled');

  const recordedRevenue = roundCurrency(
    periodOrders.reduce((sum, { order }) => sum + Number(order.total || 0), 0)
  );
  const totalRevenue = roundCurrency(
    activeOrders.reduce((sum, { order }) => sum + Number(order.total || 0), 0)
  );
  const orderRevenue = totalRevenue;
  const collectedRevenue = roundCurrency(
    activeOrders
      .filter(({ order }) => ['Paid', 'Partially Refunded', 'Refunded'].includes(order.paymentStatus))
      .reduce((sum, { order }) => sum + Number(order.total || 0), 0)
  );
  const pendingPayments = roundCurrency(
    activeOrders
      .filter(({ order }) => order.paymentStatus === 'Pending COD' || order.paymentStatus === 'Pending')
      .reduce((sum, { order }) => sum + Number(order.total || 0), 0)
  );

  const completedRefunds = roundCurrency(
    completedRefundRows.reduce((sum, refund) => {
      const iso = sqliteTimestampToIso(refund.completed_at);
      const refundTime = iso ? Date.parse(iso) : Number.NaN;
      return Number.isFinite(refundTime) && inRange(refundTime)
        ? sum + Number(refund.amount || 0)
        : sum;
    }, 0)
  );

  const netCollectedRevenue = roundCurrency(collectedRevenue - completedRefunds);

  const grossRevenue = roundCurrency(
    activeOrders.reduce((sum, { order }) => sum + Number(order.subtotal || 0) + Number(order.discount || 0), 0)
  );
  const cancelledRevenue = roundCurrency(
    cancelledInPeriod.reduce((sum, { order }) => sum + Number(order.total || 0), 0)
  );
  const totalDiscounts = roundCurrency(
    activeOrders.reduce((sum, { order }) => sum + Number(order.discount || 0) + Number(order.couponDiscount || 0), 0)
  );

  const pendingOrders = periodOrders.filter(({ order }) => ['placed', 'confirmed'].includes(order.status)).length;
  const processingOrders = periodOrders.filter(({ order }) => ['processing', 'packed'].includes(order.status)).length;
  const shippedOrders = periodOrders.filter(({ order }) => ['shipped', 'out_for_delivery'].includes(order.status)).length;
  const deliveredOrders = periodOrders.filter(({ order }) => order.status === 'delivered').length;
  const cancelledOrders = cancelledInPeriod.length;

  let previousRevenue = 0;
  let previousRecordedRevenue = 0;
  let previousOrdersCount = 0;
  let previousCustomersCount = 0;
  let revenueChangePercent: number | null = null;
  let recordedRevenueChangePercent: number | null = null;
  let ordersChangePercent: number | null = null;
  let customersChangePercent: number | null = null;

  if (startMs !== null && endMs > startMs) {
    const duration = endMs - startMs;
    let prevStart = startMs - duration;
    let prevEnd = startMs - 1;
    if (range === 'today' || range === 'yesterday') {
      prevStart = startMs - 86400000;
      prevEnd = endMs - 86400000;
    } else if (range === 'thisMonth') {
      prevStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1);
      const previousMonthEnd = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 1;
      prevEnd = Math.min(prevStart + duration, previousMonthEnd);
    } else if (range === 'previousMonth') {
      prevStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1);
      prevEnd = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1) - 1;
    } else if (range === 'thisYear') {
      prevStart = Date.UTC(now.getUTCFullYear() - 1, 0, 1);
      const endDate = new Date(endMs);
      const previousMonthLastDay = new Date(Date.UTC(now.getUTCFullYear() - 1, endDate.getUTCMonth() + 1, 0)).getUTCDate();
      prevEnd = Date.UTC(
        now.getUTCFullYear() - 1,
        endDate.getUTCMonth(),
        Math.min(endDate.getUTCDate(), previousMonthLastDay),
        endDate.getUTCHours(), endDate.getUTCMinutes(), endDate.getUTCSeconds(), endDate.getUTCMilliseconds()
      );
    }
    const prevPeriodOrders = allOrders.filter(({ order }) => {
      const ms = parseOrderTimeMs(order);
      return ms >= prevStart && ms <= prevEnd;
    });
    const previousActiveOrders = prevPeriodOrders.filter(({ order }) => order.status !== 'cancelled');
    previousRevenue = roundCurrency(
      previousActiveOrders.reduce((sum, { order }) => sum + Number(order.total || 0), 0)
    );
    previousRecordedRevenue = roundCurrency(
      prevPeriodOrders.reduce((sum, { order }) => sum + Number(order.total || 0), 0)
    );
    previousOrdersCount = prevPeriodOrders.length;
    previousCustomersCount = customerRows.filter((customer) => {
      const iso = sqliteTimestampToIso(customer.created_at);
      const ms = iso ? Date.parse(iso) : 0;
      return ms >= prevStart && ms <= prevEnd;
    }).length;
    const currentCustomersInRange = customerRows.filter((customer) => {
      const iso = sqliteTimestampToIso(customer.created_at);
      const ms = iso ? Date.parse(iso) : 0;
      return ms >= startMs! && ms <= endMs;
    }).length;

    revenueChangePercent = previousRevenue > 0
      ? Math.round(((totalRevenue - previousRevenue) / previousRevenue) * 1000) / 10
      : null;
    recordedRevenueChangePercent = previousRecordedRevenue > 0
      ? Math.round(((recordedRevenue - previousRecordedRevenue) / previousRecordedRevenue) * 1000) / 10
      : null;
    ordersChangePercent = previousOrdersCount > 0
      ? Math.round(((periodOrders.length - previousOrdersCount) / previousOrdersCount) * 1000) / 10
      : null;
    customersChangePercent = previousCustomersCount > 0
      ? Math.round(((currentCustomersInRange - previousCustomersCount) / previousCustomersCount) * 1000) / 10
      : null;
  }

  const buckets = new Map<string, {
    key: string;
    label: string;
    revenue: number;
    orderRevenue: number;
    collectedRevenue: number;
    pendingPayments: number;
    cancelledRevenue: number;
    orders: number;
    cancelled: number;
  }>();

  const makeBucketInfo = (date: Date) => {
    if (granularity === 'daily') {
      const key = date.toISOString().slice(0, 10);
      const label = date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      return { key, label };
    }
    if (granularity === 'weekly') {
      return getIsoWeekKey(date);
    }
    if (granularity === 'monthly') {
      const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
      const label = date.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
      return { key, label };
    }
    const key = String(date.getUTCFullYear());
    return { key, label: key };
  };

  if (granularity === 'daily') {
    const days = range === 'today' || range === 'yesterday' ? 1
      : range === '7d' ? 7
        : range === '30d' ? 30
          : range === '90d' ? 90
            : range === 'thisMonth' ? now.getUTCDate()
              : range === 'previousMonth' ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)).getUTCDate()
                : 14;
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(endMs - i * 86400000);
      const info = makeBucketInfo(d);
      if (!buckets.has(info.key)) {
        buckets.set(info.key, { ...info, revenue: 0, orderRevenue: 0, collectedRevenue: 0, pendingPayments: 0, cancelledRevenue: 0, orders: 0, cancelled: 0 });
      }
    }
  } else if (granularity === 'monthly') {
    const months = range === '1y' || range === 'all' ? 12 : 6;
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const info = makeBucketInfo(d);
      if (!buckets.has(info.key)) {
        buckets.set(info.key, { ...info, revenue: 0, orderRevenue: 0, collectedRevenue: 0, pendingPayments: 0, cancelledRevenue: 0, orders: 0, cancelled: 0 });
      }
    }
  }

  for (const { order } of periodOrders) {
    const ms = parseOrderTimeMs(order);
    if (!ms) continue;
    const info = makeBucketInfo(new Date(ms));
    const entry = buckets.get(info.key) || { ...info, revenue: 0, orderRevenue: 0, collectedRevenue: 0, pendingPayments: 0, cancelledRevenue: 0, orders: 0, cancelled: 0 };
    entry.orders += 1;
    if (order.status === 'cancelled') {
      entry.cancelled += 1;
      entry.cancelledRevenue = roundCurrency(entry.cancelledRevenue + Number(order.total || 0));
    } else {
      const amount = Number(order.total || 0);
      entry.revenue = roundCurrency(entry.revenue + amount);
      entry.orderRevenue = roundCurrency(entry.orderRevenue + amount);

      if (['Paid', 'Partially Refunded', 'Refunded'].includes(order.paymentStatus)) {
        entry.collectedRevenue = roundCurrency(entry.collectedRevenue + amount);
      } else if (order.paymentStatus === 'Pending COD' || order.paymentStatus === 'Pending') {
        entry.pendingPayments = roundCurrency(entry.pendingPayments + amount);
      }
    }
    buckets.set(info.key, entry);
  }

  const revenueSeries = Array.from(buckets.values()).sort((a, b) => a.key.localeCompare(b.key));
  const customerBuckets = new Map<string, { key: string; label: string; customers: number }>();
  for (const customer of customerRows) {
    const iso = sqliteTimestampToIso(customer.created_at);
    const createdAt = iso ? Date.parse(iso) : Number.NaN;
    if (!Number.isFinite(createdAt) || !inRange(createdAt)) continue;
    const bucket = makeBucketInfo(new Date(createdAt));
    const item = customerBuckets.get(bucket.key) || { ...bucket, customers: 0 };
    item.customers += 1;
    customerBuckets.set(bucket.key, item);
  }
  const customerSeries = Array.from(customerBuckets.values()).sort((a, b) => a.key.localeCompare(b.key));

  const categoryStats = new Map<string, { categoryId: string; label: string; unitsSold: number; revenue: number; orderIds: Set<string> }>();
  const productStats = new Map<string, { productId: string; name: string; category: string; image: string; unitsSold: number; revenue: number; currentStock: number }>();

  for (const { order } of activeOrders) {
    for (const item of order.items) {
      const product = productById.get(item.productId);
      const categoryId = product?.category || item.category || 'other';
      const categoryLabel = categoryLabelMap.get(categoryId) || humanizeOrderStatus(categoryId);
      const lineRevenue = Number(item.price || 0) * Number(item.quantity || 0);

      const catEntry = categoryStats.get(categoryId) || {
        categoryId,
        label: categoryLabel,
        unitsSold: 0,
        revenue: 0,
        orderIds: new Set<string>()
      };
      catEntry.unitsSold += item.quantity;
      catEntry.revenue = roundCurrency(catEntry.revenue + lineRevenue);
      catEntry.orderIds.add(order.id);
      categoryStats.set(categoryId, catEntry);

      const prodEntry = productStats.get(item.productId) || {
        productId: item.productId,
        name: item.name,
        category: categoryLabel,
        image: product?.primaryImage || resolveOrderItemImage(item, productById) || '',
        unitsSold: 0,
        revenue: 0,
        currentStock: product?.stockQuantity ?? 0
      };
      prodEntry.unitsSold += item.quantity;
      prodEntry.revenue = roundCurrency(prodEntry.revenue + lineRevenue);
      productStats.set(item.productId, prodEntry);
    }
  }

  const categorySales = Array.from(categoryStats.values())
    .map(({ orderIds, ...rest }) => ({ ...rest, ordersCount: orderIds.size }))
    .sort((a, b) => b.revenue - a.revenue);

  const bestSellers = Array.from(productStats.values())
    .sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue)
    .slice(0, 8);

  const settledRefundsByOrder = new Map<string, number>();
  for (const r of completedRefundRows) {
    settledRefundsByOrder.set(r.order_id, roundCurrency((settledRefundsByOrder.get(r.order_id) || 0) + Number(r.amount || 0)));
  }
  const customerSpendMap = new Map<string, { count: number; spent: number }>();
  for (const { userId, order } of allOrders) {
    const prev = customerSpendMap.get(userId) || { count: 0, spent: 0 };
    prev.count += 1;
    if (order.status !== 'cancelled') {
      const refunded = Math.min(Number(order.total || 0), settledRefundsByOrder.get(order.id) || 0);
      prev.spent = roundCurrency(prev.spent + Math.max(0, Number(order.total || 0) - refunded));
    }
    customerSpendMap.set(userId, prev);
  }

  const recentCustomers = customerRows.slice(0, 8).map((customer) => {
    const spend = customerSpendMap.get(customer.id) || { count: 0, spent: 0 };
    return {
      id: customer.id,
      name: customer.name,
      email: customer.email.endsWith('@phone.vyora.invalid') ? '' : customer.email,
      phone: customer.phone || '',
      clubTier: (customer.club_tier === 'Platinum' || customer.club_tier === 'Gold'
        ? customer.club_tier
        : 'Silver') as 'Silver' | 'Gold' | 'Platinum',
      createdAt: sqliteTimestampToIso(customer.created_at) || customer.created_at,
      orderCount: spend.count,
      totalSpent: spend.spent
    };
  });

  return {
    kpis: {
      recordedRevenue,
      totalRevenue,
      orderRevenue,
      collectedRevenue,
      pendingPayments,
      completedRefunds,
      netCollectedRevenue,
      grossRevenue,
      cancelledRevenue,
      totalDiscounts,
      totalOrders: periodOrders.length,
      totalCustomers: customerRows.length,
      totalProducts: products.length,
      pendingOrders,
      processingOrders,
      shippedOrders,
      deliveredOrders,
      cancelledOrders,
      lowStockProducts: lowStockList.length,
      outOfStockProducts: outOfStockCount,
      avgOrderValue: activeOrders.length > 0 ? Math.round(totalRevenue / activeOrders.length) : 0
    },
    comparison: {
      revenueChangePercent,
      recordedRevenueChangePercent,
      ordersChangePercent,
      customersChangePercent,
      previousRevenue,
      previousOrders: previousOrdersCount,
      previousCustomers: previousCustomersCount
    },
    revenueSeries,
    customerSeries,
    categorySales,
    bestSellers,
    recentOrders: periodOrders.slice(0, 6).map(({ order }) => order),
    recentCustomers
  };
};

app.get('/api/admin/analytics', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'view_reports');

  const rawRange = String(req.query.range || '30d');
  const range: AnalyticsRange = ['today', 'yesterday', '7d', '30d', '90d', 'thisMonth', 'previousMonth', 'thisYear', '1y', 'all', 'custom'].includes(rawRange)
    ? (rawRange as AnalyticsRange)
    : '30d';
  const rawGranularity = String(req.query.granularity || 'daily');
  const granularity: AnalyticsGranularity = ['daily', 'weekly', 'monthly', 'yearly'].includes(rawGranularity)
    ? (rawGranularity as AnalyticsGranularity)
    : 'daily';

  const now = new Date();
  let startMs: number | null = null;
  let endMs: number = now.getTime();
  const queryStart = typeof req.query.startDate === 'string' ? req.query.startDate.trim() : '';
  const queryEnd = typeof req.query.endDate === 'string' ? req.query.endDate.trim() : '';

  if (range === 'custom') {
    const parseDateOnly = (value: string) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
      const parsed = Date.parse(`${value}T00:00:00.000Z`);
      return Number.isNaN(parsed) || new Date(parsed).toISOString().slice(0, 10) !== value ? null : parsed;
    };
    const parsedStart = parseDateOnly(queryStart) ?? fail(400, 'A valid custom start date is required');
    startMs = parsedStart;
    if (queryEnd) {
      const parsedEnd = parseDateOnly(queryEnd) ?? fail(400, 'Custom end date must be valid');
      if (parsedEnd < parsedStart) fail(400, 'Custom end date must not precede the start date');
      endMs = parsedEnd + 86400000 - 1;
    }
  } else if (range === 'today') {
    startMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  } else if (range === 'yesterday') {
    startMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1);
    endMs = startMs + 86400000 - 1;
  } else if (range === 'thisMonth') {
    startMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  } else if (range === 'previousMonth') {
    startMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1);
    endMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 1;
  } else if (range === 'thisYear') {
    startMs = Date.UTC(now.getUTCFullYear(), 0, 1);
  } else if (range === '7d') {
    startMs = now.getTime() - 7 * 86400000;
  } else if (range === '30d') {
    startMs = now.getTime() - 30 * 86400000;
  } else if (range === '90d') {
    startMs = now.getTime() - 90 * 86400000;
  } else if (range === '1y') {
    startMs = now.getTime() - 365 * 86400000;
  }

  const [classified, productRows, categoryRows, adminSettings] = await Promise.all([
    loadClassifiedFinancialEntities(),
    database.all<ProductDbRow>(
      'SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products'
    ),
    database.all<{ id: string; label: string }>('SELECT id, label FROM categories'),
    readAdminSettings()
  ]);

  const { genuineRefunds, demoRefunds } = await loadClassifiedCompletedRefunds({
    demoOrderIds: classified.demoOrderIds,
    demoUserIds: classified.demoUserIds
  });

  const products = productRows.map(hydrateProductRow);
  const productById = new Map(products.map((product) => [product.id, product]));
  const categoryLabelMap = new Map(categoryRows.map((row) => [row.id, resolveCategoryLabel(row.id, row.label)]));

  const defaultLowStockThreshold = adminSettings.lowStockThreshold;
  const lowStockList = products
    .filter((product) => {
      const threshold = Number.isInteger(product.lowStockThreshold)
        ? Number(product.lowStockThreshold)
        : defaultLowStockThreshold;
      return product.stockQuantity > 0 && product.stockQuantity <= threshold;
    })
    .sort((a, b) => a.stockQuantity - b.stockQuantity);
  const outOfStockCount = products.filter((product) => product.stockQuantity === 0).length;

  const canManageOrders = effectiveStaffPermissions(req.user!).includes('manage_orders');
  const canManageCustomers = effectiveStaffPermissions(req.user!).includes('manage_customers');

  const allOrders = sortClassifiedOrdersNewestFirst([
    ...classified.genuineOrders.map((entry) => ({
      ...entry,
      order: enrichOrderItemImages(entry.order, productById)
    })),
    ...classified.demoOrders.map((entry) => ({
      ...entry,
      order: enrichOrderItemImages(entry.order, productById)
    }))
  ]);
  const allCustomers = sortCustomersNewestFirst([
    ...classified.genuineCustomers,
    ...classified.demoCustomers
  ]);
  const allCompletedRefunds = [...genuineRefunds, ...demoRefunds];

  const allPartition = computeAnalyticsPartition({
    allOrders,
    customerRows: allCustomers,
    completedRefundRows: allCompletedRefunds,
    products,
    productById,
    categoryLabelMap,
    range,
    granularity,
    startMs,
    endMs,
    now,
    lowStockList,
    outOfStockCount
  });

  const genuinePartition = computeAnalyticsPartition({
    allOrders: classified.genuineOrders,
    customerRows: classified.genuineCustomers,
    completedRefundRows: genuineRefunds,
    products,
    productById,
    categoryLabelMap,
    range,
    granularity,
    startMs,
    endMs,
    now,
    lowStockList,
    outOfStockCount
  });

  const demoPartition = computeAnalyticsPartition({
    allOrders: classified.demoOrders,
    customerRows: classified.demoCustomers,
    completedRefundRows: demoRefunds,
    products,
    productById,
    categoryLabelMap,
    range,
    granularity,
    startMs,
    endMs,
    now,
    lowStockList,
    outOfStockCount
  });

  if (!canManageOrders) {
    allPartition.recentOrders = [];
    genuinePartition.recentOrders = [];
    demoPartition.recentOrders = [];
  }
  if (!canManageCustomers) {
    allPartition.recentCustomers = [];
    genuinePartition.recentCustomers = [];
    demoPartition.recentCustomers = [];
  }

  const inRange = (ms: number) => (startMs === null ? true : ms >= startMs && ms <= endMs);
  let simulatedOrders = 0;
  let simulatedRevenue = 0;
  let liveOrders = 0;
  let liveRevenue = 0;
  for (const { order } of allOrders) {
    if (!inRange(parseOrderTimeMs(order)) || order.status === 'cancelled') continue;
    const isSimulated = isSimulatedOrderPayment(order);
    const amt = Number(order.total || 0);
    if (isSimulated) {
      simulatedOrders += 1;
      simulatedRevenue = roundCurrency(simulatedRevenue + amt);
    } else {
      liveOrders += 1;
      liveRevenue = roundCurrency(liveRevenue + amt);
    }
  }

  const payload: AdminAnalyticsData = {
    range,
    granularity,
    startDate: queryStart || undefined,
    endDate: queryEnd || undefined,
    ...allPartition,
    lowStock: products
      .filter((product) => {
        const threshold = Number.isInteger(product.lowStockThreshold)
          ? Number(product.lowStockThreshold)
          : defaultLowStockThreshold;
        return product.stockQuantity <= threshold;
      })
      .sort((a, b) => a.stockQuantity - b.stockQuantity)
      .slice(0, 10),
    dataScope: 'all_records',
    paymentSummary: {
      simulatedOrders,
      simulatedRevenue,
      liveOrders,
      liveRevenue
    },
    genuineMetrics: genuinePartition,
    demoMetrics: demoPartition
  };

  res.json(payload);
}));

const computeOverviewPartition = (input: {
  orders: ClassifiedOrderEntry[];
  customerRows: ClassifiedCustomerRow[];
  refundRows: CompletedRefundDbRow[];
  now: Date;
}) => {
  const { orders, customerRows, refundRows, now } = input;
  const refundsByOrder = new Map<string, number>();
  for (const r of refundRows) {
    refundsByOrder.set(r.order_id, roundCurrency((refundsByOrder.get(r.order_id) || 0) + Number(r.amount || 0)));
  }

  const customerSpend = new Map<string, { orders: number; spend: number; lastOrder: string | null }>();
  for (const { userId, order } of orders) {
    if (!userId) continue;
    const current = customerSpend.get(userId) || { orders: 0, spend: 0, lastOrder: null };
    current.orders += 1;
    if (order.status !== 'cancelled') {
      const refunded = Math.min(Number(order.total || 0), refundsByOrder.get(order.id) || 0);
      current.spend = roundCurrency(current.spend + Math.max(0, Number(order.total || 0) - refunded));
    }
    const time = parseOrderTimeMs(order);
    if (!current.lastOrder || time > Date.parse(current.lastOrder)) current.lastOrder = order.createdAt || order.date;
    customerSpend.set(userId, current);
  }

  const monthMap = new Map<string, { month: string; orders: number; revenue: number }>();
  for (let offset = 5; offset >= 0; offset -= 1) {
    const monthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    const key = `${monthDate.getUTCFullYear()}-${String(monthDate.getUTCMonth() + 1).padStart(2, '0')}`;
    monthMap.set(key, {
      month: monthDate.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' }) + ` ${monthDate.getUTCFullYear()}`,
      orders: 0,
      revenue: 0
    });
  }
  for (const { order } of orders) {
    const timestamp = parseOrderTimeMs(order);
    if (!timestamp) continue;
    const date = new Date(timestamp);
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    const month = monthMap.get(key);
    if (month) {
      month.orders += 1;
      if (order.status !== 'cancelled') {
        month.revenue = roundCurrency(month.revenue + Number(order.total || 0));
      }
    }
  }

  const pending = orders.filter(({ order }) => ['placed', 'confirmed'].includes(order.status)).length;
  const revenue = roundCurrency(
    orders.reduce(
      (sum, { order }) => sum + (order.status !== 'cancelled' ? Number(order.total || 0) : 0),
      0
    )
  );

  return {
    stats: {
      revenue,
      orders: orders.length,
      customers: customerRows.length,
      pending
    },
    monthlySales: Array.from(monthMap.values()),
    customers: customerRows.map((customer) => {
      const activity = customerSpend.get(customer.id) || { orders: 0, spend: 0, lastOrder: null };
      return {
        id: customer.id,
        name: customer.name,
        email: customer.email.endsWith('@phone.vyora.invalid') ? '' : customer.email,
        phone: customer.phone || '',
        tier: (['Silver', 'Gold', 'Platinum'].includes(customer.club_tier) ? customer.club_tier : 'Silver') as 'Silver' | 'Gold' | 'Platinum',
        joined: sqliteTimestampToIso(customer.created_at) || customer.created_at,
        orders: activity.orders,
        spend: activity.spend,
        lastOrder: activity.lastOrder
      };
    })
  };
};

// Consumes existing recorded orders and customer records for the admin overview while preserving underlying classification telemetry.
app.get('/api/admin/overview', ...authenticate(async (req, res) => {
  assertStaffPermission(req, 'view_overview');
  const [classified, productRows, categories, adminSettings] = await Promise.all([
    loadClassifiedFinancialEntities(),
    database.all<ProductDbRow>(
      'SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products'
    ),
    database.all<{ id: string; label: string }>(
      `SELECT id, label FROM categories ORDER BY ${orderNoCase('label')}`
    ),
    readAdminSettings()
  ]);

  const { genuineRefunds, demoRefunds } = await loadClassifiedCompletedRefunds({
    demoOrderIds: classified.demoOrderIds,
    demoUserIds: classified.demoUserIds
  });

  const products = productRows.map(hydrateProductRow);
  const categoryCounts = new Map<string, number>();
  for (const product of products) categoryCounts.set(product.category, (categoryCounts.get(product.category) || 0) + 1);

  const now = new Date();
  const defaultLowStockThreshold = adminSettings.lowStockThreshold;
  const lowStockCount = products.filter((product) => {
    const threshold = Number.isInteger(product.lowStockThreshold)
      ? Number(product.lowStockThreshold)
      : defaultLowStockThreshold;
    return product.stockQuantity > 0 && product.stockQuantity <= threshold;
  }).length;

  const allOverview = computeOverviewPartition({
    orders: sortClassifiedOrdersNewestFirst([...classified.genuineOrders, ...classified.demoOrders]),
    customerRows: sortCustomersNewestFirst([...classified.genuineCustomers, ...classified.demoCustomers]),
    refundRows: [...genuineRefunds, ...demoRefunds],
    now
  });
  const genuineOverview = computeOverviewPartition({
    orders: classified.genuineOrders,
    customerRows: classified.genuineCustomers,
    refundRows: genuineRefunds,
    now
  });
  const demoOverview = computeOverviewPartition({
    orders: classified.demoOrders,
    customerRows: classified.demoCustomers,
    refundRows: demoRefunds,
    now
  });

  res.json({
    stats: {
      ...allOverview.stats,
      products: products.length,
      lowStock: lowStockCount
    },
    monthlySales: allOverview.monthlySales,
    categories: categories.map((category) => ({
      id: category.id,
      label: resolveCategoryLabel(category.id, category.label),
      products: categoryCounts.get(category.id) || 0
    })),
    customers: allOverview.customers,
    dataScope: 'all_records',
    genuineMetrics: genuineOverview,
    demoMetrics: demoOverview
  });
}));

const normalizeAndValidateSku = async (rawSku: unknown, category: string, excludeProductId?: string): Promise<string> => {
  const cleaned = typeof rawSku === 'string' ? rawSku.trim().toUpperCase() : '';
  const sku = cleaned || await generateUniqueSku(category);
  if (!/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(sku)) {
    fail(400, 'SKU must be 2–40 characters using letters, numbers, hyphens, or underscores.');
  }
  const conflict = excludeProductId
    ? await database.get(`SELECT id FROM products WHERE ${eqNoCase('sku')} AND id <> ?`, sku, excludeProductId)
    : await database.get(`SELECT id FROM products WHERE ${eqNoCase('sku')}`, sku);
  if (conflict) {
    fail(409, `SKU "${sku}" is already assigned to another product.`);
  }
  return sku;
};

const saveProduct = async (product: Product, isNew: boolean) => {
  const isActiveInt = product.isActive === false ? 0 : 1;
  const threshold = Number.isInteger(product.lowStockThreshold) ? Number(product.lowStockThreshold) : 10;
  const updatedAt = product.updatedAt || new Date().toISOString();
  const payload: Product = {
    ...product,
    isActive: isActiveInt === 1,
    lowStockThreshold: threshold,
    updatedAt
  };
  if (isNew) {
    await database.run(`
      INSERT INTO products (id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      payload.id,
      payload.category,
      payload.name,
      payload.discountPrice,
      payload.stockQuantity,
      payload.sku || '',
      isActiveInt,
      threshold,
      updatedAt,
      JSON.stringify(payload)
    );
  } else {
    await database.run(`
      UPDATE products
      SET category = ?, name = ?, price = ?, stock = ?, sku = ?, is_active = ?, low_stock_threshold = ?, updated_at = ?, data_json = ?
      WHERE id = ?
    `,
      payload.category,
      payload.name,
      payload.discountPrice,
      payload.stockQuantity,
      payload.sku || '',
      isActiveInt,
      threshold,
      updatedAt,
      JSON.stringify(payload),
      payload.id
    );
  }
};

app.get('/api/admin/products', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'manage_products');
  const rows = await database.all<ProductDbRow>(
    `SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products ORDER BY updated_at DESC, ${rowidCol()} ASC`
  );
  res.json({ products: rows.map(hydrateProductRow) });
}));

app.post('/api/admin/products', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'manage_products');
  const product = req.body as Product;
  const categoryExists = typeof product?.category === 'string'
    ? await database.get<{ id: string }>(`SELECT id FROM categories WHERE ${eqNoCase('id')}`, product.category)
    : undefined;
  if (!product || typeof product.name !== 'string' || !product.name.trim() ||
      product.name.length > 200 || typeof product.category !== 'string' ||
      !categoryExists ||
      !Number.isFinite(product.originalPrice) || product.originalPrice < 0 ||
      !Number.isFinite(product.discountPrice) || product.discountPrice < 0 ||
      product.discountPrice > product.originalPrice ||
      !Number.isInteger(product.stockQuantity) || product.stockQuantity < 0 ||
      !Array.isArray(product.images) || product.images.some((image) =>
        typeof image !== 'string' || image.length > 500_000
      )) {
    fail(400, 'Product name, price, and stock are required');
  }
  const threshold = product.lowStockThreshold === undefined ? 10 : Number(product.lowStockThreshold);
  if (!Number.isInteger(threshold) || threshold < 0 || threshold > 10_000) {
    fail(400, 'Low stock threshold must be a whole number between 0 and 10,000');
  }

  const nowIso = new Date().toISOString();
  const canonicalCategory = categoryExists?.id || product.category;
  const sku = await normalizeAndValidateSku(product.sku, canonicalCategory);
  const saved: Product = {
    ...product,
    category: canonicalCategory as Product['category'],
    id: `vyo-${randomUUID()}`,
    sku,
    isActive: product.isActive !== false,
    lowStockThreshold: threshold,
    inStock: product.stockQuantity > 0,
    updatedAt: nowIso
  };

  await database.transaction(async () => {
    await saveProduct(saved, true);
    if (saved.stockQuantity > 0) {
      await recordInventoryLog({
        productId: saved.id,
        sku,
        productName: saved.name,
        previousQuantity: 0,
        adjustedQuantity: saved.stockQuantity,
        newQuantity: saved.stockQuantity,
        reason: 'restock',
        note: 'Initial product creation stock',
        adminId: req.user!.id,
        adminName: req.user!.name || req.user!.email || 'Administrator',
        createdAt: nowIso
      });
    }
  });
  await recordAdminActivity(req, 'product.created', 'product', saved.id, { productName: saved.name, category: saved.category, sku: saved.sku });
  res.status(201).json({ product: saved });
}));

app.put('/api/admin/products/:productId', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'manage_products');
  const product = req.body as Product;
  const categoryExists = typeof product?.category === 'string'
    ? await database.get<{ id: string }>(`SELECT id FROM categories WHERE ${eqNoCase('id')}`, product.category)
    : undefined;
  if (!product || product.id !== req.params.productId || typeof product.name !== 'string' ||
      !product.name.trim() || product.name.length > 200 ||
      typeof product.category !== 'string' ||
      !categoryExists ||
      !Number.isFinite(product.originalPrice) || product.originalPrice < 0 ||
      !Number.isFinite(product.discountPrice) || product.discountPrice < 0 ||
      product.discountPrice > product.originalPrice ||
      !Number.isInteger(product.stockQuantity) || product.stockQuantity < 0 ||
      !Array.isArray(product.images) || product.images.some((image) =>
        typeof image !== 'string' || image.length > 500_000
      )) {
    fail(400, 'Product update is invalid');
  }
  const existingRow = await database.get<{
    id: string; stock: number; sku: string | null; is_active: number; low_stock_threshold: number;
  }>(
    'SELECT id, stock, sku, is_active, low_stock_threshold FROM products WHERE id = ?',
    product.id
  );
  if (!existingRow) return fail(404, 'Product not found');

  const threshold = product.lowStockThreshold === undefined
    ? Number(existingRow.low_stock_threshold ?? 10)
    : Number(product.lowStockThreshold);
  if (!Number.isInteger(threshold) || threshold < 0 || threshold > 10_000) {
    fail(400, 'Low stock threshold must be a whole number between 0 and 10,000');
  }

  const nowIso = new Date().toISOString();
  const canonicalCategory = categoryExists?.id || product.category;
  const sku = await normalizeAndValidateSku(product.sku ?? existingRow.sku, canonicalCategory, product.id);
  const updated: Product = {
    ...product,
    category: canonicalCategory as Product['category'],
    sku,
    isActive: product.isActive === undefined ? existingRow.is_active !== 0 : product.isActive !== false,
    lowStockThreshold: threshold,
    inStock: product.stockQuantity > 0,
    updatedAt: nowIso
  };

  await database.transaction(async () => {
    await saveProduct(updated, false);
    await recordAdminActivity(
      req,
      'product.updated',
      'product',
      updated.id,
      {
        productName: updated.name,
        category: updated.category
      }
    );
    const delta = updated.stockQuantity - Number(existingRow.stock);
    if (delta !== 0) {
      await recordInventoryLog({
        productId: updated.id,
        sku,
        productName: updated.name,
        previousQuantity: Number(existingRow.stock),
        adjustedQuantity: delta,
        newQuantity: updated.stockQuantity,
        reason: 'manual',
        note: 'Updated via product catalog editor',
        adminId: req.user!.id,
        adminName: req.user!.name || req.user!.email || 'Administrator',
        createdAt: nowIso
      });
    }
  });
  res.json({ product: updated });
}));

app.patch('/api/admin/products/:productId/visibility', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'manage_products');
  if (typeof req.body.isActive !== 'boolean') fail(400, 'Specify whether the product is active');
  const row = await database.get<ProductDbRow>(
    'SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products WHERE id = ?',
    req.params.productId
  );
  if (!row) return fail(404, 'Product not found');

  const nowIso = new Date().toISOString();
  const product = hydrateProductRow(row);
  product.isActive = req.body.isActive;
  product.updatedAt = nowIso;
  await database.run(
    'UPDATE products SET is_active = ?, updated_at = ?, data_json = ? WHERE id = ?',
    req.body.isActive ? 1 : 0, nowIso, JSON.stringify(product), req.params.productId
  );
  await recordAdminActivity(req, 'product.visibility_changed', 'product', product.id, {
    productName: product.name,
    isActive: product.isActive
  });
  res.json({ product });
}));

app.patch('/api/admin/products/:productId/sku', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'manage_products');
  const rawSku = typeof req.body.sku === 'string' ? req.body.sku.trim().toUpperCase() : '';
  if (!rawSku) fail(400, 'Enter a valid SKU');
  const row = await database.get<ProductDbRow>(
    'SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products WHERE id = ?',
    req.params.productId
  );
  if (!row) return fail(404, 'Product not found');

  const product = hydrateProductRow(row);
  const sku = await normalizeAndValidateSku(rawSku, product.category, product.id);
  const nowIso = new Date().toISOString();
  product.sku = sku;
  product.updatedAt = nowIso;
  await database.run(
    'UPDATE products SET sku = ?, updated_at = ?, data_json = ? WHERE id = ?',
    sku, nowIso, JSON.stringify(product), req.params.productId
  );
  res.json({ product });
}));

app.patch('/api/admin/products/:productId/threshold', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const perms = effectiveStaffPermissions(req.user!);
  if (!perms.includes('manage_products') && !perms.includes('manage_inventory')) {
    fail(403, 'Your staff role does not allow this action');
  }
  const threshold = Number(req.body.lowStockThreshold);
  if (!Number.isInteger(threshold) || threshold < 0 || threshold > 10_000) {
    fail(400, 'Low stock threshold must be a whole number between 0 and 10,000');
  }
  const row = await database.get<ProductDbRow>(
    'SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products WHERE id = ?',
    req.params.productId
  );
  if (!row) return fail(404, 'Product not found');

  const nowIso = new Date().toISOString();
  const product = hydrateProductRow(row);
  product.lowStockThreshold = threshold;
  product.updatedAt = nowIso;
  await database.run(
    'UPDATE products SET low_stock_threshold = ?, updated_at = ?, data_json = ? WHERE id = ?',
    threshold, nowIso, JSON.stringify(product), req.params.productId
  );
  res.json({ product });
}));

app.delete('/api/admin/products/:productId', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const product = await database.get<{ name: string; sku: string | null }>(
    'SELECT name,sku FROM products WHERE id=?',
    req.params.productId
  );
  await database.run('DELETE FROM cart_items WHERE product_id = ?', req.params.productId);
  await database.run('DELETE FROM wishlists WHERE product_id = ?', req.params.productId);
  const result = await database.run('DELETE FROM products WHERE id = ?', req.params.productId);
  if (Number(result.changes) === 0) fail(404, 'Product not found');
  await recordAdminActivity(req, 'product.deleted', 'product', req.params.productId, { productName: product?.name || '', sku: product?.sku || '' });
  res.json({ success: true });
}));

const mapInventoryLogRow = (row: {
  id: string;
  product_id: string;
  sku: string;
  product_name: string;
  previous_quantity: number;
  adjusted_quantity: number;
  new_quantity: number;
  reason: string;
  note: string;
  admin_id: string;
  admin_name: string;
  created_at: string;
}): InventoryLog => ({
  id: row.id,
  productId: row.product_id,
  sku: row.sku,
  productName: row.product_name,
  previousQuantity: Number(row.previous_quantity),
  adjustedQuantity: Number(row.adjusted_quantity),
  newQuantity: Number(row.new_quantity),
  reason: row.reason as InventoryAdjustmentReason,
  note: row.note || undefined,
  adminId: row.admin_id || undefined,
  adminName: row.admin_name || undefined,
  createdAt: sqliteTimestampToIso(row.created_at) || row.created_at
});

app.get('/api/admin/inventory', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const rows = await database.all<ProductDbRow>(
    'SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products ORDER BY stock ASC, name ASC'
  );
  const products = rows.map(hydrateProductRow);
  const logRows = await database.all<Parameters<typeof mapInventoryLogRow>[0]>(
    `SELECT * FROM inventory_logs ORDER BY created_at DESC, ${rowidCol()} DESC LIMIT 100`
  );

  const totalUnits = products.reduce((sum, item) => sum + item.stockQuantity, 0);
  const activeSkus = products.filter((item) => item.isActive !== false).length;
  const defaultLowStockThreshold = (await readAdminSettings()).lowStockThreshold;
  const lowStockCount = products.filter(
    (item) =>
      item.stockQuantity > 0 &&
      item.stockQuantity <= (Number.isInteger(item.lowStockThreshold) ? Number(item.lowStockThreshold) : defaultLowStockThreshold)
  ).length;
  const outOfStockCount = products.filter((item) => item.stockQuantity === 0).length;

  res.json({
    summary: {
      totalSkus: products.length,
      activeSkus,
      totalUnits,
      lowStockCount,
      outOfStockCount
    },
    products,
    logs: logRows.map(mapInventoryLogRow)
  });
}));

const adminAdjustmentReasons = new Set<InventoryAdjustmentReason>([
  'restock',
  'damaged',
  'returned',
  'correction',
  'manual'
]);

app.post('/api/admin/inventory/adjust', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const productId = typeof req.body.productId === 'string' ? req.body.productId.trim() : '';
  const adjustment = Number(req.body.adjustment);
  const reason = req.body.reason as InventoryAdjustmentReason;
  const note = typeof req.body.note === 'string' ? req.body.note.trim().slice(0, 300) : '';

  if (!productId) fail(400, 'Select a product to adjust');
  if (!Number.isInteger(adjustment) || adjustment === 0 || Math.abs(adjustment) > 100_000) {
    fail(400, 'Enter a valid non-zero whole number adjustment');
  }
  if (!adminAdjustmentReasons.has(reason)) {
    fail(400, 'Choose a valid inventory adjustment reason');
  }

  const nowIso = new Date().toISOString();

  const { updatedProduct, logEntry } = await database.transaction(async (): Promise<{ updatedProduct: Product; logEntry: InventoryLog }> => {
    const row = await database.get<ProductDbRow>(
      'SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products WHERE id = ?',
      productId
    );
    if (!row) return fail(404, 'Product not found');

    const previousQuantity = Number(row.stock);
    const newQuantity = previousQuantity + adjustment;
    if (newQuantity < 0) {
      fail(400, `Cannot reduce stock below 0. Available stock is ${previousQuantity}.`);
    }

    const product = hydrateProductRow(row);
    product.stockQuantity = newQuantity;
    product.inStock = newQuantity > 0;
    product.updatedAt = nowIso;

    await database.run(
      'UPDATE products SET stock = ?, updated_at = ?, data_json = ? WHERE id = ?',
      newQuantity, nowIso, JSON.stringify(product), productId
    );

    const createdLog = await recordInventoryLog({
      productId,
      sku: product.sku || '',
      productName: product.name,
      previousQuantity,
      adjustedQuantity: adjustment,
      newQuantity,
      reason,
      note,
      adminId: req.user!.id,
      adminName: req.user!.name || req.user!.email || 'Administrator',
      createdAt: nowIso
    });
    return { updatedProduct: product, logEntry: createdLog };
  });
  await recordAdminActivity(req, 'inventory.adjusted', 'product', productId, { productName: logEntry?.productName, adjustment, reason, newQuantity: logEntry?.newQuantity });

  res.json({ product: updatedProduct, log: logEntry });
}));

app.get('/api/admin/inventory/logs', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const productId = typeof req.query.productId === 'string' ? req.query.productId.trim() : '';
  const reason = typeof req.query.reason === 'string' ? req.query.reason.trim() : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const rawLimit = Number(req.query.limit || 200);
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 500) : 200;

  let rows = await database.all<Parameters<typeof mapInventoryLogRow>[0]>(
    `SELECT * FROM inventory_logs ORDER BY created_at DESC, ${rowidCol()} DESC LIMIT ?`,
    limit
  );

  if (productId) rows = rows.filter((r) => r.product_id === productId);
  if (reason && reason !== 'all') rows = rows.filter((r) => r.reason === reason);
  if (search) {
    rows = rows.filter((r) =>
      [r.product_name, r.sku, r.note, r.admin_name, r.reason].some((val) =>
        (val || '').toLowerCase().includes(search)
      )
    );
  }

  res.json({ logs: rows.map(mapInventoryLogRow) });
}));

app.get('/api/admin/settings', ...authenticate(async (req, res) => {
  assertStaffPermission(req, 'manage_settings');
  res.json(await readAdminSettings());
}));

app.put('/api/admin/settings', ...authenticate(async (req, res) => {
  assertStaffPermission(req, 'manage_settings');
  const threshold = Number(req.body?.lowStockThreshold);
  if (!Number.isInteger(threshold) || threshold < 1 || threshold > 500) fail(400, 'Low-stock threshold must be a whole number from 1 to 500');
  const storeName = typeof req.body?.storeName === 'string' ? req.body.storeName.trim() : defaultAdminSettings.storeName;
  const supportEmail = typeof req.body?.supportEmail === 'string' ? req.body.supportEmail.trim().toLowerCase() : defaultAdminSettings.supportEmail;
  const supportPhone = typeof req.body?.supportPhone === 'string' ? req.body.supportPhone.trim() : defaultAdminSettings.supportPhone;
  const city = typeof req.body?.city === 'string' ? req.body.city.trim() : defaultAdminSettings.city;
  const state = typeof req.body?.state === 'string' ? req.body.state.trim() : defaultAdminSettings.state;
  const timezone = typeof req.body?.timezone === 'string' ? req.body.timezone.trim() : defaultAdminSettings.timezone;
  if (storeName.length < 2 || storeName.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail) || supportEmail.length > 254 || supportPhone.length > 30 || city.length > 100 || state.length > 100 || timezone.length > 80) fail(400, 'Check the store name and contact details');
  const updatedAt = new Date().toISOString();
  const settings = { lowStockThreshold: threshold, storeName, supportEmail, supportPhone, city, state, timezone, currency: 'INR' as const, updatedAt };
  await writeCmsSettings('admin_settings', JSON.stringify(settings));
  await recordAdminActivity(req, 'settings.updated', 'admin_settings', 'low_stock_threshold', { lowStockThreshold: threshold });
  res.json(settings);
}));

const isAllowedCategoryImageUrl = (value: string, existingValue = ''): boolean => {
  if (!value) return true;
  if (existingValue && value === existingValue && value.startsWith('/assets/')) return true;
  if (value.startsWith('/api/media/')) {
    return value.length > '/api/media/'.length && !/\s/.test(value) && !value.includes('..');
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

app.post('/api/admin/categories', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const id = typeof req.body.id === 'string' ? req.body.id.trim().toLowerCase() : '';
  const label = typeof req.body.label === 'string' ? req.body.label.trim() : '';
  const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
  const image = typeof req.body.image === 'string' ? req.body.image.trim() : '';
  if (!/^[a-z0-9][a-z0-9_-]{1,39}$/.test(id) || id === 'all' ||
      label.length < 2 || label.length > 100 || description.length > 1000 || image.length > 2000) {
    fail(400, 'Category name, identifier, or description is invalid');
  }
  if (!isAllowedCategoryImageUrl(image)) {
    fail(400, 'Category image must be a valid http://, https://, or /api/media/ URL');
  }
  try {
    await database.run(
      'INSERT INTO categories (id, label, description, image) VALUES (?, ?, ?, ?)',
      id, label, description, image
    );
  } catch (error) {
    if (isUniqueViolationError(error)) fail(409, 'A category with that identifier already exists');
    throw error;
  }
  await recordAdminActivity(req, 'category.created', 'category', id, { label });
  res.status(201).json({ category: { id, label, description, image } });
}));

app.put('/api/admin/categories/:categoryId', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const label = typeof req.body.label === 'string' ? req.body.label.trim() : '';
  const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
  const image = typeof req.body.image === 'string' ? req.body.image.trim() : '';
  if (label.length < 2 || label.length > 100 || description.length > 1000 || image.length > 2000) {
    fail(400, 'Category name, description, or image is invalid');
  }
  const existingRow = await database.get<{ image: string }>(
    `SELECT image FROM categories WHERE ${eqNoCase('id')}`,
    req.params.categoryId
  );
  if (!existingRow) return fail(404, 'Category not found');
  if (!isAllowedCategoryImageUrl(image, String(existingRow.image || ''))) {
    return fail(400, 'Category image must be a valid http://, https://, or /api/media/ URL');
  }
  const result = await database.run(
    `UPDATE categories SET label = ?, description = ?, image = ? WHERE ${eqNoCase('id')}`,
    label, description, image, req.params.categoryId
  );
  if (Number(result.changes) === 0) fail(404, 'Category not found');
  await recordAdminActivity(req, 'category.updated', 'category', req.params.categoryId, { label });
  res.json({ category: { id: req.params.categoryId, label, description, image } });
}));

app.delete('/api/admin/categories/:categoryId', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const productCount = await database.get<{ count: number | string }>(
    'SELECT COUNT(*) AS count FROM products WHERE category = ?',
    req.params.categoryId
  );
  if (Number(productCount?.count || 0) > 0) fail(409, 'Move or delete this category’s products before removing it');
  const referencedCoupon = (await database.all<{ code: string; data_json: string }>('SELECT code, data_json FROM coupons')).find((row) => {
    try { const coupon = JSON.parse(row.data_json) as { applicableCategories?: unknown }; return Array.isArray(coupon.applicableCategories) && coupon.applicableCategories.includes(req.params.categoryId); }
    catch { return false; }
  });
  if (referencedCoupon) fail(409, `Remove this category from coupon ${referencedCoupon.code} before deleting it`);
  const referencedBanner = (await database.all<{ id: string; data_json: string }>('SELECT id, data_json FROM home_banners')).find((row) => {
    try { const banner = JSON.parse(row.data_json) as { category?: unknown; secondaryCategory?: unknown }; return banner.category === req.params.categoryId || banner.secondaryCategory === req.params.categoryId; }
    catch { return false; }
  });
  if (referencedBanner) fail(409, `Remove this category from homepage campaign ${referencedBanner.id} before deleting it`);
  const result = await database.run(`DELETE FROM categories WHERE ${eqNoCase('id')}`, req.params.categoryId);
  if (Number(result.changes) === 0) fail(404, 'Category not found');
  await recordAdminActivity(req, 'category.deleted', 'category', req.params.categoryId);
  res.json({ success: true });
}));

// ==========================================
// Phase 4: Admin Customer CRM APIs
// ==========================================
type UserDbSummaryRow = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  club_tier: string;
  club_points: number;
  addresses_json: string;
  is_active: number | null;
  created_at: string;
  updated_at: string | null;
};

const buildAdminCustomer = (
  row: UserDbSummaryRow,
  userOrders: Order[],
  settledRefundsByOrder?: Map<string, number>
): AdminCustomer => {
  const nonCancelled = userOrders.filter((o) => o.status !== 'cancelled');
  const cancelled = userOrders.filter((o) => o.status === 'cancelled');
  const lifetimeSpent = Math.round(nonCancelled.reduce((sum, o) => {
    const refunded = Math.min(
      Number(o.total || 0),
      settledRefundsByOrder?.get(o.id) ?? Number(o.refundedAmount || 0)
    );
    return sum + Math.max(0, Number(o.total || 0) - refunded);
  }, 0) * 100) / 100;
  const avgOrderValue = nonCancelled.length > 0 ? Math.round(lifetimeSpent / nonCancelled.length) : 0;
  const sortedDates = userOrders
    .map((o) => o.createdAt || sqliteTimestampToIso(o.date) || '')
    .filter(Boolean)
    .sort((a, b) => Date.parse(b) - Date.parse(a));
  const addresses = JSON.parse(String(row.addresses_json || '[]')) as Address[];

  return {
    id: row.id,
    name: row.name,
    email: row.email.endsWith('@phone.vyora.invalid') ? '' : row.email,
    phone: row.phone || '',
    role: normalizeUserRole(row.role),
    clubTier: row.club_tier === 'Platinum' || row.club_tier === 'Gold' ? row.club_tier : 'Silver',
    clubPoints: Number(row.club_points || 0),
    isActive: row.is_active === null || row.is_active === undefined ? true : Number(row.is_active) !== 0,
    createdAt: sqliteTimestampToIso(row.created_at) || row.created_at,
    updatedAt: sqliteTimestampToIso(row.updated_at) || undefined,
    totalOrders: userOrders.length,
    completedOrders: userOrders.filter((o) => o.status === 'delivered').length,
    cancelledOrders: cancelled.length,
    lifetimeSpent,
    avgOrderValue,
    lastOrderDate: sortedDates[0] || undefined,
    addressCount: addresses.length
  };
};

app.get('/api/admin/customers', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');

  const userRows = await database.all<UserDbSummaryRow>(`
    SELECT id, name, email, phone, role, club_tier, club_points, addresses_json, is_active, created_at, updated_at
    FROM users
    WHERE NOT ${sqlAdminRolePredicate}
    ORDER BY created_at DESC
  `);

  const orderRows = await database.all<{
    user_id: string;
    data_json: string;
    created_at: string;
  }>('SELECT user_id, data_json, created_at FROM orders ORDER BY created_at DESC');

  const settledRefundRows = await database.all<{ order_id: string; amount: number }>(
    "SELECT order_id, amount FROM refund_records WHERE status IN ('successful', 'manually_completed')"
  );
  const settledRefundsByOrder = new Map<string, number>();
  for (const r of settledRefundRows) {
    settledRefundsByOrder.set(r.order_id, (settledRefundsByOrder.get(r.order_id) || 0) + Number(r.amount || 0));
  }

  const ordersByUser = new Map<string, Order[]>();
  for (const r of orderRows) {
    const list = ordersByUser.get(r.user_id) || [];
    list.push(hydrateOrder(r.data_json, r.created_at));
    ordersByUser.set(r.user_id, list);
  }

  const customers = userRows.map((u) => buildAdminCustomer(u, ordersByUser.get(u.id) || [], settledRefundsByOrder));
  const stats = {
    totalCustomers: customers.length,
    activeCustomers: customers.filter((c) => c.isActive).length,
    inactiveCustomers: customers.filter((c) => !c.isActive).length,
    totalLifetimeValue: Math.round(customers.reduce((sum, c) => sum + c.lifetimeSpent, 0) * 100) / 100
  };

  res.json({ customers, stats });
}));

app.get('/api/admin/customers/:customerId', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');

  const row = await database.get<UserDbSummaryRow>(`
    SELECT id, name, email, phone, role, club_tier, club_points, addresses_json, is_active, created_at, updated_at
    FROM users WHERE id = ?
  `, req.params.customerId);
  if (!row) return fail(404, 'Customer not found');

  const orderRows = await database.all<{ data_json: string; created_at: string }>(
    'SELECT data_json, created_at FROM orders WHERE user_id = ? ORDER BY created_at DESC',
    row.id
  );
  const customerOrders = orderRows.map((o) => hydrateOrder(o.data_json, o.created_at, {
    name: row.name,
    email: row.email,
    phone: row.phone
  }));
  const settledRefundRows = await database.all<{ order_id: string; amount: number }>(
    "SELECT order_id, amount FROM refund_records WHERE user_id = ? AND status IN ('successful', 'manually_completed')",
    row.id
  );
  const settledRefundsByOrder = new Map<string, number>();
  for (const r of settledRefundRows) {
    settledRefundsByOrder.set(r.order_id, (settledRefundsByOrder.get(r.order_id) || 0) + Number(r.amount || 0));
  }

  const categoryRows = await database.all<{ id: string; label: string }>('SELECT id, label FROM categories');
  const categoryLabelMap = new Map(categoryRows.map((c) => [c.id, resolveCategoryLabel(c.id, c.label)]));
  const productRows = await database.all<{ id: string; category: string }>('SELECT id, category FROM products');
  const productCategoryMap = new Map(productRows.map((p) => [p.id, p.category]));

  const catTotals = new Map<string, { categoryId: string; label: string; ordersCount: number; totalSpent: number }>();
  const paymentCounts = new Map<string, number>();
  const couponsSet = new Set<string>();
  let totalCouponSavings = 0;

  for (const ord of customerOrders) {
    paymentCounts.set(ord.paymentMethod, (paymentCounts.get(ord.paymentMethod) || 0) + 1);
    if (ord.couponApplied) couponsSet.add(ord.couponApplied);
    if (ord.status !== 'cancelled') {
      totalCouponSavings += Number(ord.couponDiscount || 0);
      const seenCatsInOrder = new Set<string>();
      for (const item of ord.items) {
        const catId = productCategoryMap.get(item.productId) || 'other';
        const existing = catTotals.get(catId) || {
          categoryId: catId,
          label: categoryLabelMap.get(catId) || humanizeOrderStatus(catId),
          ordersCount: 0,
          totalSpent: 0
        };
        if (!seenCatsInOrder.has(catId)) {
          existing.ordersCount += 1;
          seenCatsInOrder.add(catId);
        }
        existing.totalSpent += item.price * item.quantity;
        catTotals.set(catId, existing);
      }
    }
  }

  const baseCustomer = buildAdminCustomer(row, customerOrders, settledRefundsByOrder);
  const detail: AdminCustomerDetail = {
    customer: {
      ...baseCustomer,
      addresses: JSON.parse(String(row.addresses_json || '[]')) as Address[]
    },
    orders: customerOrders,
    insights: {
      topCategories: Array.from(catTotals.values()).sort((a, b) => b.totalSpent - a.totalSpent).slice(0, 5),
      paymentMethods: Array.from(paymentCounts.entries())
        .map(([method, count]) => ({ method, count }))
        .sort((a, b) => b.count - a.count),
      couponsUsed: Array.from(couponsSet),
      totalCouponSavings
    }
  };

  res.json(detail);
}));

app.patch('/api/admin/customers/:customerId/status', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  if (typeof req.body.isActive !== 'boolean') fail(400, 'Specify whether the customer account is active');

  if (req.params.customerId === req.user!.id && !req.body.isActive) {
    fail(400, 'You cannot deactivate your own administrator account.');
  }

  const row = await database.get<UserDbSummaryRow>(`
    SELECT id, name, email, phone, role, club_tier, club_points, addresses_json, is_active, created_at, updated_at
    FROM users WHERE id = ?
  `, req.params.customerId);
  if (!row) return fail(404, 'Customer not found');
  if (normalizeUserRole(row.role) === 'admin') {
    fail(403, 'Administrator accounts cannot be modified from Customer Management.');
  }

  const nowIso = new Date().toISOString();
  await database.transaction(async () => {
    await database.run(
      'UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?',
      req.body.isActive ? 1 : 0, nowIso, row.id
    );
    if (!req.body.isActive) {
      await database.run('DELETE FROM sessions WHERE user_id = ?', row.id);
    }
  });

  const refreshed = (await database.get<UserDbSummaryRow>(`
    SELECT id, name, email, phone, role, club_tier, club_points, addresses_json, is_active, created_at, updated_at
    FROM users WHERE id = ?
  `, row.id))!;
  const orderRows = await database.all<{ data_json: string; created_at: string }>(
    'SELECT data_json, created_at FROM orders WHERE user_id = ?',
    row.id
  );
  const customerOrders = orderRows.map((o) => hydrateOrder(o.data_json, o.created_at));
  const settledRefundRows = await database.all<{ order_id: string; amount: number }>(
    "SELECT order_id, amount FROM refund_records WHERE user_id = ? AND status IN ('successful', 'manually_completed')",
    row.id
  );
  const settledRefundsByOrder = new Map<string, number>();
  for (const r of settledRefundRows) {
    settledRefundsByOrder.set(r.order_id, (settledRefundsByOrder.get(r.order_id) || 0) + Number(r.amount || 0));
  }
  res.json({ customer: buildAdminCustomer(refreshed, customerOrders, settledRefundsByOrder) });
}));

// ==========================================
// Phase 4: Admin Advanced Coupon Management
// ==========================================
const parseAndValidateCouponBody = async (body: Record<string, unknown>, existingCode?: string): Promise<Coupon> => {
  const code = (existingCode || (typeof body.code === 'string' ? body.code : '')).trim().toUpperCase();
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const discountType = body.discountType === 'fixed' ? 'fixed' : body.discountType === 'percentage' ? 'percentage' : null;
  const discountValue = Number(body.discountValue);
  const minOrderValue = Number(body.minOrderValue ?? 0);
  const maxDiscount = body.maxDiscount === undefined || body.maxDiscount === null || body.maxDiscount === ''
    ? undefined
    : Number(body.maxDiscount);
  const isActive = body.isActive === undefined ? true : Boolean(body.isActive);

  const parseOptionalDate = (val: unknown, label: string): string | null => {
    if (val === undefined || val === null || val === '') return null;
    if (typeof val !== 'string') return fail(400, `${label} is invalid`);
    const ms = Date.parse(val);
    if (Number.isNaN(ms)) return fail(400, `${label} is invalid`);
    return new Date(ms).toISOString();
  };
  const startsAt = parseOptionalDate(body.startsAt, 'Start date');
  const expiresAt = parseOptionalDate(body.expiresAt, 'Expiry date');
  if (startsAt && expiresAt && Date.parse(expiresAt) < Date.parse(startsAt)) {
    fail(400, 'Expiry date cannot be earlier than start date');
  }

  const parseOptionalLimit = (val: unknown, label: string): number | null => {
    if (val === undefined || val === null || val === '') return null;
    const num = Number(val);
    if (!Number.isInteger(num) || num < 1 || num > 1_000_000) {
      fail(400, `${label} must be a positive whole number`);
    }
    return num;
  };
  const usageLimit = parseOptionalLimit(body.usageLimit, 'Total usage limit');
  const perUserLimit = parseOptionalLimit(body.perUserLimit, 'Per-customer usage limit');

  const applicableCategories = Array.isArray(body.applicableCategories)
    ? [...new Set(body.applicableCategories.filter((c): c is string => typeof c === 'string' && c.trim().length > 0))]
    : [];
  for (const catId of applicableCategories) {
    if (!(await database.get(`SELECT id FROM categories WHERE ${eqNoCase('id')}`, catId))) {
      fail(400, `Unknown category restriction: ${catId}`);
    }
  }

  if (
    !/^[A-Z0-9_-]{3,30}$/.test(code) ||
    !description ||
    description.length > 250 ||
    !discountType ||
    !Number.isFinite(discountValue) ||
    discountValue <= 0 ||
    !Number.isFinite(minOrderValue) ||
    minOrderValue < 0 ||
    (discountType === 'percentage' && discountValue > 100) ||
    (maxDiscount !== undefined && (!Number.isFinite(maxDiscount) || maxDiscount <= 0))
  ) {
    return fail(400, 'Coupon code, discount, and threshold details are invalid');
  }

  return {
    code,
    description,
    discountType,
    discountValue,
    minOrderValue,
    ...(maxDiscount !== undefined ? { maxDiscount } : {}),
    isActive,
    startsAt,
    expiresAt,
    usageLimit,
    perUserLimit,
    applicableCategories
  };
};

app.get('/api/admin/coupons', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');

  const couponRows = await database.all<CouponDbRow>(`
    SELECT code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at
    FROM coupons ORDER BY created_at DESC, ${rowidCol()} ASC
  `);
  const coupons = couponRows.map(hydrateCouponRow);

  const usageRows = await database.all<{
    id: string;
    coupon_code: string;
    order_id: string;
    user_id: string;
    customer_name: string;
    customer_email: string;
    discount_amount: number;
    order_total: number;
    used_at: string;
  }>(`
    SELECT id, coupon_code, order_id, user_id, customer_name, customer_email, discount_amount, order_total, used_at
    FROM coupon_usages
    ORDER BY used_at DESC, ${rowidCol()} DESC
    LIMIT 200
  `);

  const usages: CouponUsageRecord[] = usageRows.map((u) => ({
    id: u.id,
    couponCode: u.coupon_code.toUpperCase(),
    orderId: u.order_id,
    userId: u.user_id,
    customerName: u.customer_name || 'Customer',
    customerEmail: u.customer_email || '',
    discountAmount: Number(u.discount_amount || 0),
    orderTotal: Number(u.order_total || 0),
    usedAt: sqliteTimestampToIso(u.used_at) || u.used_at
  }));

  const statsAgg = (await database.get<{ count: number | string; total_discount: number | string }>(
    'SELECT COUNT(*) AS count, COALESCE(SUM(discount_amount), 0) AS total_discount FROM coupon_usages'
  ))!;

  const nowMs = Date.now();
  const payload: AdminCouponSummary = {
    coupons,
    stats: {
      totalCoupons: coupons.length,
      activeCoupons: coupons.filter((c) => isCouponCurrentlyOfferValid(c, nowMs)).length,
      totalRedemptions: Math.max(
        Number(statsAgg.count || 0),
        coupons.reduce((sum, c) => sum + (c.usedCount ?? 0), 0)
      ),
      totalDiscountGiven: Number(statsAgg.total_discount || 0)
    },
    usages
  };

  res.json(payload);
}));

app.post('/api/admin/coupons', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const validated = await parseAndValidateCouponBody(req.body as Record<string, unknown>);
  const nowIso = new Date().toISOString();
  const coupon: Coupon = {
    ...validated,
    usedCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso
  };
  try {
    await database.run(`
      INSERT INTO coupons (code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      coupon.code,
      JSON.stringify(coupon),
      coupon.isActive === false ? 0 : 1,
      coupon.startsAt ?? null,
      coupon.expiresAt ?? null,
      coupon.usageLimit ?? null,
      coupon.perUserLimit ?? null,
      0,
      nowIso,
      nowIso
    );
  } catch (error) {
    if (isUniqueViolationError(error)) {
      fail(409, `Coupon code "${coupon.code}" already exists`);
    }
    throw error;
  }
  await recordAdminActivity(req, 'coupon.created', 'coupon', coupon.code, { isActive: coupon.isActive !== false });
  res.status(201).json({ coupon });
}));

app.put('/api/admin/coupons/:code', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const existing = await database.get<CouponDbRow>(`
    SELECT code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at
    FROM coupons WHERE ${eqNoCase('code')}
  `, req.params.code);
  if (!existing) return fail(404, 'Coupon not found');

  const existingHydrated = hydrateCouponRow(existing);
  const validated = await parseAndValidateCouponBody(req.body as Record<string, unknown>, existing.code);
  const nowIso = new Date().toISOString();
  const updated: Coupon = {
    ...validated,
    usedCount: existingHydrated.usedCount ?? 0,
    createdAt: existingHydrated.createdAt || nowIso,
    updatedAt: nowIso
  };

  await database.run(`
    UPDATE coupons
    SET data_json = ?, is_active = ?, starts_at = ?, expires_at = ?, usage_limit = ?, per_user_limit = ?, updated_at = ?
    WHERE ${eqNoCase('code')}
  `,
    JSON.stringify(updated),
    updated.isActive === false ? 0 : 1,
    updated.startsAt ?? null,
    updated.expiresAt ?? null,
    updated.usageLimit ?? null,
    updated.perUserLimit ?? null,
    nowIso,
    existing.code
  );
  await recordAdminActivity(req, 'coupon.updated', 'coupon', existing.code, { isActive: updated.isActive !== false });
  res.json({ coupon: updated });
}));

app.patch('/api/admin/coupons/:code/status', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  if (typeof req.body.isActive !== 'boolean') fail(400, 'Specify whether the coupon is active');
  const existing = await database.get<CouponDbRow>(`
    SELECT code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at
    FROM coupons WHERE ${eqNoCase('code')}
  `, req.params.code);
  if (!existing) return fail(404, 'Coupon not found');

  const nowIso = new Date().toISOString();
  const hydrated = hydrateCouponRow(existing);
  const updated: Coupon = { ...hydrated, isActive: req.body.isActive, updatedAt: nowIso };
  await database.run(
    `UPDATE coupons SET is_active = ?, updated_at = ?, data_json = ? WHERE ${eqNoCase('code')}`,
    req.body.isActive ? 1 : 0, nowIso, JSON.stringify(updated), existing.code
  );
  await recordAdminActivity(req, 'coupon.status_updated', 'coupon', existing.code, { isActive: req.body.isActive });
  res.json({ coupon: updated });
}));

app.delete('/api/admin/coupons/:code', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const result = await database.run(`DELETE FROM coupons WHERE ${eqNoCase('code')}`, req.params.code);
  if (Number(result.changes) === 0) fail(404, 'Coupon not found');
  await recordAdminActivity(req, 'coupon.deleted', 'coupon', req.params.code);
  res.json({ success: true });
}));

// =========================================================================
// Phase 5: Returns, Refunds & Shipping Management APIs
// =========================================================================

const RETURN_WINDOW_DAYS = 7;
const validReturnReasons: ReturnReason[] = ['damaged', 'defective', 'wrong_item', 'missing_item', 'other'];
const validReturnStatuses: ReturnStatus[] = ['pending', 'approved', 'in_transit', 'rejected', 'received', 'inspected', 'refunded'];
const allowedReturnTransitions: Record<ReturnStatus, ReturnStatus[]> = {
  pending: ['approved', 'rejected'],
  approved: ['in_transit', 'received', 'rejected'],
  in_transit: ['received', 'rejected'],
  received: ['inspected', 'rejected'],
  inspected: ['rejected'],
  rejected: [],
  refunded: []
};

type ReturnRequestDbRow = {
  id: string;
  order_id: string;
  user_id: string;
  status: string;
  reason: string;
  description: string;
  admin_notes: string;
  return_window_days: number;
  delivered_at: string | null;
  eligible_until: string | null;
  estimated_refund_amount: number;
  refunded_amount: number;
  timeline_json: string;
  created_at: string;
  updated_at: string;
  approved_at: string | null;
  rejected_at: string | null;
  received_at: string | null;
  inspected_at: string | null;
  refunded_at: string | null;
  customer_name?: string | null;
  customer_email?: string | null;
  customer_phone?: string | null;
  order_data_json?: string | null;
};

type ReturnItemDbRow = {
  id: string;
  return_id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  sku: string;
  unit_price: number;
  ordered_quantity: number;
  requested_quantity: number;
  received_quantity: number;
  restockable_quantity: number;
  damaged_quantity: number;
  inspection_status: string;
  restocked: number;
  restocked_at: string | null;
  inspected_by: string;
};

type RefundRecordDbRow = {
  id: string;
  order_id: string;
  return_id: string | null;
  user_id: string;
  method: string;
  status: string;
  amount: number;
  currency: string;
  payment_id: string;
  gateway_refund_id: string;
  gateway_status: string;
  reference_id: string;
  idempotency_key: string;
  notes: string;
  processed_by: string;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  customer_name?: string | null;
  customer_email?: string | null;
};

const isExactIsoTimestamp = (value?: string | null): boolean => {
  if (!value) return false;
  const trimmed = value.trim();
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed) && !Number.isNaN(Date.parse(trimmed));
};

const getOrderDeliveredTimestampIso = async (order: Order): Promise<string | undefined> => {
  const exactIsoCandidates: string[] = [];
  const dateOnlyCandidates: string[] = [];

  const collectDateCandidate = (raw?: string | null) => {
    if (!raw) return;
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (isExactIsoTimestamp(trimmed)) {
      exactIsoCandidates.push(new Date(Date.parse(trimmed)).toISOString());
      return;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const parsed = Date.parse(`${trimmed}T12:00:00.000Z`);
      if (!Number.isNaN(parsed) && new Date(parsed).toISOString().slice(0, 10) === trimmed) {
        dateOnlyCandidates.push(trimmed);
      }
      return;
    }
    if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(trimmed)) {
      const iso = sqliteTimestampToIso(trimmed);
      if (iso) exactIsoCandidates.push(iso);
      return;
    }
    const fallbackParsed = Date.parse(trimmed);
    if (!Number.isNaN(fallbackParsed)) {
      dateOnlyCandidates.push(new Date(fallbackParsed).toISOString().slice(0, 10));
    }
  };

  // Prefer explicit exact ISO timestamps over date-only fields
  collectDateCandidate(order.shipment?.actualDeliveryDate);
  collectDateCandidate(order.shipment?.deliveredDate);

  const deliveredStatusEvents = [...(order.statusHistory || [])].reverse().filter((ev) => ev.status === 'delivered');
  for (const ev of deliveredStatusEvents) {
    collectDateCandidate(ev.timestamp);
  }

  const deliveredShipEvents = [...(order.shipment?.shipmentHistory || [])]
    .reverse()
    .filter((ev) => ev.shipmentStatus === 'delivered');
  for (const ev of deliveredShipEvents) {
    if (isExactIsoTimestamp(ev.actualDeliveryDate)) collectDateCandidate(ev.actualDeliveryDate);
    if (isExactIsoTimestamp(ev.createdAt)) collectDateCandidate(ev.createdAt);
  }

  const historyRows = await database.all<{ created_at: string }>(
    "SELECT created_at FROM shipment_history WHERE order_id = ? AND shipment_status = 'delivered' ORDER BY created_at DESC LIMIT 5",
    order.id
  );
  for (const hr of historyRows) {
    const isoCreated = sqliteTimestampToIso(hr.created_at);
    if (isoCreated) collectDateCandidate(isoCreated);
  }

  if (exactIsoCandidates.length > 0) {
    if (dateOnlyCandidates.length > 0) {
      const targetDate = dateOnlyCandidates[0];
      const sameDayIso = exactIsoCandidates.find((iso) => iso.slice(0, 10) === targetDate);
      if (sameDayIso) return sameDayIso;
    }
    return exactIsoCandidates[0];
  }

  if (dateOnlyCandidates.length > 0) {
    return `${dateOnlyCandidates[0]}T12:00:00.000Z`;
  }
  return undefined;
};

const computeOrderNetItemsRatio = (order: Order | null | undefined): number => {
  if (!order || !Array.isArray(order.items) || order.items.length === 0) return 1;
  const orderItemsSubtotal = order.items.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0), 0);
  if (orderItemsSubtotal <= 0) return 1;
  return Math.max(0, orderItemsSubtotal - Number(order.couponDiscount || 0)) / orderItemsSubtotal;
};

type OrderCouponContext = {
  productCategories: Map<string, string>;
  couponApplicableCategories: string[];
};

const loadOrderCouponContext = async (order: Order | null): Promise<OrderCouponContext> => {
  const productCategories = new Map<string, string>();
  let couponApplicableCategories = Array.isArray(order?.couponApplicableCategories)
    ? order!.couponApplicableCategories.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
    : [];

  if (!order) return { productCategories, couponApplicableCategories };

  const missingCatIds = Array.from(
    new Set(order.items.filter((item) => !item.category).map((item) => item.productId))
  );
  for (const item of order.items) {
    if (item.category) productCategories.set(item.productId, item.category);
  }
  if (missingCatIds.length > 0) {
    const ph = missingCatIds.map(() => '?').join(', ');
    const rows = await database.all<{ id: string; category: string }>(
      `SELECT id, category FROM products WHERE id IN (${ph})`,
      ...missingCatIds
    );
    for (const r of rows) productCategories.set(r.id, r.category);
  }

  if (couponApplicableCategories.length === 0 && order.couponApplied) {
    const couponRow = await database.get<CouponDbRow>(
      `SELECT code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at
       FROM coupons WHERE ${eqNoCase('code')}`,
      order.couponApplied
    );
    if (couponRow) {
      const hydrated = hydrateCouponRow(couponRow);
      if (Array.isArray(hydrated.applicableCategories)) {
        couponApplicableCategories = hydrated.applicableCategories;
      }
    }
  }
  return { productCategories, couponApplicableCategories };
};

// Allocates each ordered unit's net paid amount in integer paise deterministically
// using category eligibility + largest-remainder rounding so multi-returns sum cleanly.
const allocateOrderUnitsPaise = (
  order: Order,
  ctx: OrderCouponContext
): Map<string, number[]> => {
  type UnitSlot = {
    productId: string;
    grossPaise: number;
    eligible: boolean;
    discountPaise: number;
    remainder: number;
    seq: number;
  };
  const units: UnitSlot[] = [];
  const restrictedCats = new Set(ctx.couponApplicableCategories);
  let seq = 0;

  for (const item of order.items) {
    const unitGrossPaise = Math.max(0, Math.round(Number(item.price || 0) * 100));
    const cat = item.category || ctx.productCategories.get(item.productId) || '';
    const eligible = restrictedCats.size === 0 || (cat !== '' && restrictedCats.has(cat));
    const qty = Math.max(0, Number(item.quantity || 0));
    for (let q = 0; q < qty; q += 1) {
      units.push({
        productId: item.productId,
        grossPaise: unitGrossPaise,
        eligible,
        discountPaise: 0,
        remainder: 0,
        seq
      });
      seq += 1;
    }
  }

  const couponPaiseTotal = Math.max(0, Math.round(Number(order.couponDiscount || 0) * 100));
  if (couponPaiseTotal > 0 && units.length > 0) {
    let eligibleUnits = units.filter((u) => u.eligible && u.grossPaise > 0);
    if (eligibleUnits.length === 0) {
      eligibleUnits = units.filter((u) => u.grossPaise > 0);
    }
    const eligibleGrossPaise = eligibleUnits.reduce((sum, u) => sum + u.grossPaise, 0);
    const distributablePaise = Math.min(eligibleGrossPaise, couponPaiseTotal);
    if (eligibleGrossPaise > 0 && distributablePaise > 0) {
      let distributed = 0;
      for (const u of eligibleUnits) {
        const exactNumerator = distributablePaise * u.grossPaise;
        u.discountPaise = Math.floor(exactNumerator / eligibleGrossPaise);
        u.remainder = exactNumerator % eligibleGrossPaise;
        distributed += u.discountPaise;
      }
      let leftover = distributablePaise - distributed;
      if (leftover > 0) {
        const sortedForRemainder = [...eligibleUnits].sort((a, b) => b.remainder - a.remainder || a.seq - b.seq);
        for (const u of sortedForRemainder) {
          if (leftover <= 0) break;
          if (u.discountPaise < u.grossPaise) {
            u.discountPaise += 1;
            leftover -= 1;
          }
        }
      }
    }
  }

  const unitsByProduct = new Map<string, number[]>();
  for (const u of units) {
    const list = unitsByProduct.get(u.productId) || [];
    list.push(Math.max(0, u.grossPaise - u.discountPaise));
    unitsByProduct.set(u.productId, list);
  }
  return unitsByProduct;
};

const computeAllocatedLinesRupees = (
  order: Order | null,
  lines: { productId: string; quantity: number; unitPrice?: number }[],
  priorConsumedByProduct: Map<string, number>,
  ctx: OrderCouponContext
): number => {
  if (!order) {
    return Math.round(lines.reduce((s, l) => s + Number(l.unitPrice || 0) * Number(l.quantity || 0), 0) * 100) / 100;
  }
  const unitsByProduct = allocateOrderUnitsPaise(order, ctx);
  let totalPaise = 0;
  for (const line of lines) {
    const startOffset = priorConsumedByProduct.get(line.productId) || 0;
    const productUnits = unitsByProduct.get(line.productId) || [];
    const fallbackUnitPaise = Math.round(Number(line.unitPrice || 0) * 100);
    for (let i = 0; i < line.quantity; i += 1) {
      const idx = startOffset + i;
      totalPaise += idx < productUnits.length ? productUnits[idx] : fallbackUnitPaise;
    }
  }
  return Math.round(totalPaise) / 100;
};

const mapReturnItemRow = (row: ReturnItemDbRow): ReturnItem => ({
  id: row.id,
  returnId: row.return_id,
  orderId: row.order_id,
  productId: row.product_id,
  productName: row.product_name,
  sku: row.sku,
  unitPrice: Number(row.unit_price),
  orderedQuantity: Number(row.ordered_quantity),
  requestedQuantity: Number(row.requested_quantity),
  receivedQuantity: Number(row.received_quantity),
  restockableQuantity: Number(row.restockable_quantity),
  damagedQuantity: Number(row.damaged_quantity),
  inspectionStatus: row.inspection_status as ReturnItemInspectionStatus,
  restocked: Number(row.restocked) !== 0,
  restockedAt: sqliteTimestampToIso(row.restocked_at),
  inspectedBy: row.inspected_by || undefined
});

const hydrateReturnRequests = async (rows: ReturnRequestDbRow[]): Promise<ReturnRequest[]> => {
  if (rows.length === 0) return [];
  const placeholders = rows.map(() => '?').join(', ');
  const returnIds = rows.map((r) => r.id);
  const orderIds = Array.from(new Set(rows.map((r) => r.order_id)));
  const orderPlaceholders = orderIds.map(() => '?').join(', ');

  const itemRows = await database.all<ReturnItemDbRow>(
    `SELECT * FROM return_items WHERE return_id IN (${placeholders}) ORDER BY ${rowidCol()} ASC`,
    ...returnIds
  );
  const allOrderReturnItems = await database.all<{
    return_id: string; order_id: string; product_id: string; requested_quantity: number; status: string; created_at: string;
  }>(
    `SELECT ri.return_id, ri.order_id, ri.product_id, ri.requested_quantity, rr.status, rr.created_at
     FROM return_items ri
     JOIN return_requests rr ON rr.id = ri.return_id
     WHERE rr.order_id IN (${orderPlaceholders}) AND rr.status <> 'rejected'
     ORDER BY rr.created_at ASC, ${rowidCol('rr')} ASC`,
    ...orderIds
  );
  const refundRows = await database.all<{
    id: string; return_id: string; status: string; method: string; amount: number;
    gateway_refund_id: string; gateway_status: string; reference_id: string; notes: string;
    created_at: string; updated_at: string; completed_at: string | null;
  }>(`
    SELECT id, return_id, status, method, amount, gateway_refund_id, gateway_status, reference_id, notes, created_at, updated_at, completed_at
    FROM refund_records
    WHERE return_id IN (${placeholders})
    ORDER BY created_at DESC, ${rowidCol()} DESC
  `, ...returnIds);

  const itemsByReturn = new Map<string, ReturnItem[]>();
  for (const itemRow of itemRows) {
    const list = itemsByReturn.get(itemRow.return_id) || [];
    list.push(mapReturnItemRow(itemRow));
    itemsByReturn.set(itemRow.return_id, list);
  }
  const refundsByReturn = new Map<string, NonNullable<ReturnRequest['refunds']>>();
  for (const refund of refundRows) {
    const list = refundsByReturn.get(refund.return_id) || [];
    list.push({
      id: refund.id,
      status: refund.status as RefundStatus,
      method: refund.method as RefundMethod,
      amount: Number(refund.amount),
      gatewayRefundId: refund.gateway_refund_id || undefined,
      gatewayStatus: refund.gateway_status || undefined,
      referenceId: refund.reference_id || undefined,
      notes: refund.notes || undefined,
      createdAt: sqliteTimestampToIso(refund.created_at) || refund.created_at,
      updatedAt: sqliteTimestampToIso(refund.updated_at) || refund.updated_at,
      completedAt: sqliteTimestampToIso(refund.completed_at)
    });
    refundsByReturn.set(refund.return_id, list);
  }

  // Preload coupon/category context once per unique order
  const orderCache = new Map<string, { order: Order | null; ctx: OrderCouponContext }>();
  for (const row of rows) {
    if (!orderCache.has(row.order_id)) {
      const parsedOrder = row.order_data_json ? hydrateOrder(row.order_data_json, row.created_at) : null;
      orderCache.set(row.order_id, {
        order: parsedOrder,
        ctx: await loadOrderCouponContext(parsedOrder)
      });
    }
  }

  return rows.map((row) => {
    const cachedOrder = orderCache.get(row.order_id);
    const parsedOrder = cachedOrder?.order || null;
    const cleanEmail =
      row.customer_email && !row.customer_email.endsWith('@phone.vyora.invalid')
        ? row.customer_email
        : parsedOrder?.customerEmail || '';
    let timeline: ReturnStatusEvent[] = [];
    try {
      timeline = JSON.parse(row.timeline_json || '[]') as ReturnStatusEvent[];
    } catch {
      timeline = [];
    }
    const itemsList = itemsByReturn.get(row.id) || [];
    const canVerify =
      row.status === 'inspected' ||
      row.status === 'refunded' ||
      (row.status === 'approved' && row.reason === 'missing_item');
    const qtyKey = row.reason === 'missing_item' ? 'requestedQuantity' : 'receivedQuantity';

    let verifiedRefundAmount: number | undefined;
    if (canVerify) {
      const priorConsumed = new Map<string, number>();
      for (const priorItem of allOrderReturnItems) {
        if (priorItem.order_id !== row.order_id) continue;
        if (priorItem.return_id === row.id) break;
        priorConsumed.set(
          priorItem.product_id,
          (priorConsumed.get(priorItem.product_id) || 0) + Number(priorItem.requested_quantity || 0)
        );
      }
      const allocatedVerified = computeAllocatedLinesRupees(
        parsedOrder,
        itemsList.map((it) => ({ productId: it.productId, quantity: Number(it[qtyKey] || 0), unitPrice: it.unitPrice })),
        priorConsumed,
        cachedOrder?.ctx || { productCategories: new Map(), couponApplicableCategories: [] }
      );
      verifiedRefundAmount = Math.max(
        0,
        Math.min(Number(row.estimated_refund_amount || 0), allocatedVerified)
      );
    }

    return {
      id: row.id,
      orderId: row.order_id,
      userId: row.user_id,
      customerName: row.customer_name || parsedOrder?.customerName || parsedOrder?.shippingAddress?.fullName || 'Customer',
      customerEmail: cleanEmail,
      customerPhone: row.customer_phone || parsedOrder?.customerPhone || parsedOrder?.shippingAddress?.phone || '',
      status: row.status as ReturnStatus,
      reason: row.reason as ReturnReason,
      description: row.description || '',
      adminNotes: row.admin_notes || '',
      returnWindowDays: Number(row.return_window_days || RETURN_WINDOW_DAYS),
      deliveredAt: sqliteTimestampToIso(row.delivered_at) || row.delivered_at || undefined,
      eligibleUntil: sqliteTimestampToIso(row.eligible_until) || row.eligible_until || undefined,
      estimatedRefundAmount: Number(row.estimated_refund_amount || 0),
      verifiedRefundAmount,
      refundedAmount: Number(row.refunded_amount || 0),
      orderPaymentMethod: parsedOrder?.paymentMethod,
      orderPaymentStatus: parsedOrder?.paymentStatus,
      orderTotal: parsedOrder?.total,
      items: itemsList,
      timeline,
      refunds: refundsByReturn.get(row.id) || [],
      createdAt: sqliteTimestampToIso(row.created_at) || row.created_at,
      updatedAt: sqliteTimestampToIso(row.updated_at) || row.updated_at,
      approvedAt: sqliteTimestampToIso(row.approved_at),
      rejectedAt: sqliteTimestampToIso(row.rejected_at),
      receivedAt: sqliteTimestampToIso(row.received_at),
      inspectedAt: sqliteTimestampToIso(row.inspected_at),
      refundedAt: sqliteTimestampToIso(row.refunded_at)
    };
  });
};

const loadSingleReturnRequest = async (returnId: string): Promise<ReturnRequest | null> => {
  const row = await database.get<ReturnRequestDbRow>(`
    SELECT rr.*, u.name AS customer_name, u.email AS customer_email, u.phone AS customer_phone, o.data_json AS order_data_json
    FROM return_requests rr
    LEFT JOIN users u ON u.id = rr.user_id
    LEFT JOIN orders o ON o.id = rr.order_id
    WHERE rr.id = ?
  `, returnId);
  if (!row) return null;
  return (await hydrateReturnRequests([row]))[0] || null;
};

const mapRefundRecordRow = (row: RefundRecordDbRow): RefundRecord => ({
  id: row.id,
  orderId: row.order_id,
  returnId: row.return_id || undefined,
  userId: row.user_id,
  customerName: row.customer_name || 'Customer',
  customerEmail:
    row.customer_email && !row.customer_email.endsWith('@phone.vyora.invalid')
      ? row.customer_email
      : '',
  method: row.method as RefundMethod,
  status: row.status as RefundStatus,
  amount: Number(row.amount),
  currency: row.currency || 'INR',
  paymentId: row.payment_id || undefined,
  gatewayRefundId: row.gateway_refund_id || undefined,
  gatewayStatus: row.gateway_status || undefined,
  referenceId: row.reference_id || undefined,
  idempotencyKey: row.idempotency_key,
  notes: row.notes || '',
  processedBy: row.processed_by || undefined,
  createdAt: sqliteTimestampToIso(row.created_at) || row.created_at,
  updatedAt: sqliteTimestampToIso(row.updated_at) || row.updated_at,
  completedAt: sqliteTimestampToIso(row.completed_at)
});

const getCommittedOrderRefundTotals = async (orderId: string) => {
  const rows = await database.all<{ status: string; amount: number }>(
    "SELECT status, amount FROM refund_records WHERE order_id = ? AND status IN ('successful', 'manually_completed', 'processing', 'pending')",
    orderId
  );

  let settled = 0;
  let pendingOrProcessing = 0;
  for (const r of rows) {
    const amt = Number(r.amount || 0);
    if (r.status === 'successful' || r.status === 'manually_completed') {
      settled += amt;
    } else {
      pendingOrProcessing += amt;
    }
  }
  return {
    settled: Math.round(settled * 100) / 100,
    pendingOrProcessing: Math.round(pendingOrProcessing * 100) / 100,
    committed: Math.round((settled + pendingOrProcessing) * 100) / 100
  };
};

// Synchronizes orders.data_json paymentStatus ('Paid' / 'Partially Refunded' / 'Refunded'),
// settled/committed totals, and proportional loyalty reversal inside the current write transaction.
const syncOrderRefundSummary = async (orderId: string, actor: string, nowIso: string): Promise<void> => {
  const orderRow = await database.get<{ id: string; user_id: string; data_json: string; created_at: string }>(
    'SELECT id, user_id, data_json, created_at FROM orders WHERE id = ?',
    orderId
  );
  if (!orderRow) return;
  const order = hydrateOrder(orderRow.data_json, orderRow.created_at);
  const { settled, pendingOrProcessing, committed } = await getCommittedOrderRefundTotals(orderId);
  const total = Number(order.total || 0);

  order.refundedAmount = settled;
  order.committedRefundAmount = committed;
  order.remainingRefundable = Math.max(0, Math.round((total - committed) * 100) / 100);

  if (settled > 0 && total > 0) {
    if (settled >= total - 0.01) {
      order.paymentStatus = 'Refunded';
    } else {
      order.paymentStatus = 'Partially Refunded';
    }
  } else if (order.paymentStatus === 'Partially Refunded' || order.paymentStatus === 'Refunded') {
    order.paymentStatus = 'Paid';
  }

  // Proportional cumulative loyalty points reversal (only if cancellation did not already reverse points)
  if (!order.stockRestored && total > 0 && settled > 0) {
    const totalEarnedPoints = Math.round(total / 10);
    const targetReversed = Math.min(totalEarnedPoints, Math.round((settled / total) * totalEarnedPoints));
    const prevReversed = Number(order.loyaltyPointsReversed || 0);
    if (targetReversed > prevReversed) {
      const deltaPoints = targetReversed - prevReversed;
      await applyOrderLoyaltyPoints({
        userId: orderRow.user_id,
        delta: -deltaPoints,
        reason: 'Refund loyalty points adjustment',
        note: `Order #${order.id} refund settled (₹${settled.toLocaleString('en-IN')})`,
        actorId: actor,
        createdAt: nowIso
      });
      order.loyaltyPointsReversed = targetReversed;
    }
  }

  await database.run(
    'UPDATE orders SET data_json = ? WHERE id = ?',
    JSON.stringify(order),
    orderId
  );
};

// Customer Return Endpoints
app.get('/api/returns', ...authenticate(async (req, res) => {
  requireCustomerOnly(req);
  const rows = await database.all<ReturnRequestDbRow>(`
    SELECT rr.*, u.name AS customer_name, u.email AS customer_email, u.phone AS customer_phone, o.data_json AS order_data_json
    FROM return_requests rr
    LEFT JOIN users u ON u.id = rr.user_id
    LEFT JOIN orders o ON o.id = rr.order_id
    WHERE rr.user_id = ?
    ORDER BY rr.created_at DESC, ${rowidCol('rr')} DESC
  `, req.user!.id);
  const rbRows = await database.all<{
    id: string; razorpay_order_id: string; payment_id: string; user_id: string;
    amount_paise: number; status: string; gateway_refund_id: string; last_error: string;
    created_at: string; updated_at: string;
  }>(
    'SELECT id, razorpay_order_id, payment_id, user_id, amount_paise, status, gateway_refund_id, last_error, created_at, updated_at FROM payment_rollback_refunds WHERE user_id = ? ORDER BY created_at DESC',
    req.user!.id
  );
  const rollbackRefunds: RollbackRefundRecord[] = rbRows.map((rb) => ({
    id: rb.id,
    razorpayOrderId: rb.razorpay_order_id,
    paymentId: rb.payment_id,
    userId: rb.user_id,
    amountPaise: Number(rb.amount_paise || 0),
    amount: Math.round(Number(rb.amount_paise || 0)) / 100,
    status: rb.status as RollbackRefundRecord['status'],
    gatewayRefundId: rb.gateway_refund_id || undefined,
    lastError: rb.last_error || undefined,
    createdAt: sqliteTimestampToIso(rb.created_at) || rb.created_at,
    updatedAt: sqliteTimestampToIso(rb.updated_at) || rb.updated_at
  }));
  res.json({ returns: await hydrateReturnRequests(rows), rollbackRefunds });
}));

app.get('/api/returns/:returnId', ...authenticate(async (req, res) => {
  if (req.user!.role === 'admin') assertStaffPermission(req, 'manage_returns');
  const rr = await loadSingleReturnRequest(req.params.returnId);
  if (!rr || (req.user!.role !== 'admin' && rr.userId !== req.user!.id)) {
    return fail(404, 'Return request not found');
  }
  res.json({ returnRequest: rr });
}));

app.post('/api/returns', requireAuth, returnRequestRateLimit, ...authenticate(async (req, res) => {
  requireCustomerOnly(req);
  const orderId = typeof req.body.orderId === 'string' ? req.body.orderId.trim() : '';
  const reason = req.body.reason as ReturnReason;
  const description = typeof req.body.description === 'string' ? req.body.description.trim().slice(0, 600) : '';
  const submittedItems = Array.isArray(req.body.items) ? req.body.items as { productId?: unknown; quantity?: unknown }[] : [];

  if (!orderId) fail(400, 'Select an order for your return request');
  if (!validReturnReasons.includes(reason)) {
    fail(400, 'Select a valid return reason (damaged, defective, wrong item, missing item, or other)');
  }
  if (submittedItems.length === 0) {
    fail(400, 'Select at least one item and quantity to return');
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const returnId = `RET-${randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()}`;

  await database.transaction(async () => {
    const orderRow = await database.get<{ id: string; user_id: string; status: string; data_json: string; created_at: string }>(
      'SELECT id, user_id, status, data_json, created_at FROM orders WHERE id = ?',
      orderId
    );
    if (!orderRow || orderRow.user_id !== req.user!.id) {
      return fail(404, 'Order not found');
    }

    const order = hydrateOrder(orderRow.data_json, orderRow.created_at);
    if (order.status !== 'delivered') {
      fail(400, 'Return requests can only be submitted for delivered orders.');
    }
    if (order.paymentStatus === 'Pending' || order.paymentStatus === 'Pending COD') {
      fail(400, 'Return and refund requests require confirmed payment or COD cash collection first.');
    }

    const deliveredIso = await getOrderDeliveredTimestampIso(order);
    if (!deliveredIso) {
      return fail(400, 'We cannot verify the delivery date for this order. Please contact support before requesting a return.');
    }
    const deliveredMs = Date.parse(deliveredIso);
    const eligibleUntilMs = deliveredMs + RETURN_WINDOW_DAYS * 86400000;
    const eligibleUntilIso = new Date(eligibleUntilMs).toISOString();
    if (now.getTime() > eligibleUntilMs) {
      fail(400, `The ${RETURN_WINDOW_DAYS}-day return window for order #${order.id} has closed.`);
    }

    // Aggregate quantities already requested for this order across non-rejected returns
    const existingItemRows = await database.all<{
      return_id: string; product_id: string; requested_quantity: number; estimated_refund_amount: number; return_status: string;
    }>(`
      SELECT ri.return_id, ri.product_id, ri.requested_quantity, rr.estimated_refund_amount, rr.status AS return_status
      FROM return_items ri
      JOIN return_requests rr ON rr.id = ri.return_id
      WHERE rr.order_id = ? AND rr.status <> 'rejected'
      ORDER BY rr.created_at ASC, ${rowidCol('rr')} ASC
    `, order.id);
    const alreadyRequestedMap = new Map<string, number>();
    for (const r of existingItemRows) {
      alreadyRequestedMap.set(r.product_id, (alreadyRequestedMap.get(r.product_id) || 0) + Number(r.requested_quantity));
    }

    // Aggregate ordered quantities per productId on order
    const orderItemByProduct = new Map<string, { name: string; price: number; orderedQty: number }>();
    for (const item of order.items) {
      const existing = orderItemByProduct.get(item.productId);
      if (existing) {
        existing.orderedQty += item.quantity;
      } else {
        orderItemByProduct.set(item.productId, {
          name: item.name,
          price: item.price,
          orderedQty: item.quantity
        });
      }
    }

    const seenProducts = new Set<string>();
    const validatedLines: {
      productId: string;
      productName: string;
      sku: string;
      unitPrice: number;
      orderedQuantity: number;
      requestedQuantity: number;
    }[] = [];

    for (const line of submittedItems) {
      const productId = typeof line?.productId === 'string' ? line.productId.trim() : '';
      const quantity = Number(line?.quantity);
      if (!productId || !Number.isInteger(quantity) || quantity < 1) {
        fail(400, 'Return quantities must be whole numbers of 1 or more');
      }
      if (seenProducts.has(productId)) {
        fail(400, 'Duplicate product lines are not allowed in a single return request');
      }
      seenProducts.add(productId);

      const orderedInfo = orderItemByProduct.get(productId);
      if (!orderedInfo) {
        return fail(400, `Product ${productId} is not part of order #${order.id}`);
      }
      const alreadyRequested = alreadyRequestedMap.get(productId) || 0;
      const remainingReturnable = Math.max(0, orderedInfo.orderedQty - alreadyRequested);
      if (remainingReturnable <= 0) {
        fail(409, `A return request has already been submitted for all quantities of "${orderedInfo.name}".`);
      }
      if (quantity > remainingReturnable) {
        fail(
          409,
          `Only ${remainingReturnable} unit${remainingReturnable === 1 ? '' : 's'} of "${orderedInfo.name}" remain eligible for return.`
        );
      }

      const prodRow = await database.get<{ sku: string | null }>(
        'SELECT sku FROM products WHERE id = ?',
        productId
      );

      validatedLines.push({
        productId,
        productName: orderedInfo.name,
        sku: prodRow?.sku || '',
        unitPrice: orderedInfo.price,
        orderedQuantity: orderedInfo.orderedQty,
        requestedQuantity: quantity
      });
    }

    // Compute remaining refundable cap after committed refunds AND active non-refunded return obligations
    const { committed } = await getCommittedOrderRefundTotals(order.id);
    const activeReturns = await database.all<{ id: string; estimated_refund_amount: number }>(
      "SELECT id, estimated_refund_amount FROM return_requests WHERE order_id = ? AND status NOT IN ('rejected', 'refunded')",
      order.id
    );
    let uncommittedReturnObligation = 0;
    for (const ar of activeReturns) {
      const retCommittedRow = await database.get<{ total: number | string }>(
        "SELECT COALESCE(SUM(amount), 0) AS total FROM refund_records WHERE return_id = ? AND status <> 'failed'",
        ar.id
      );
      const retCommitted = Number(retCommittedRow?.total || 0);
      uncommittedReturnObligation += Math.max(0, Number(ar.estimated_refund_amount || 0) - retCommitted);
    }

    const remainingOrderRefundCap = Math.max(
      0,
      Math.round((order.total - committed - uncommittedReturnObligation) * 100) / 100
    );
    if (remainingOrderRefundCap <= 0) {
      fail(409, `No refundable balance remains on order #${order.id}.`);
    }

    // Category-aware coupon proration with cumulative paise allocation across multi-returns
    const couponContext = await loadOrderCouponContext(order);
    const allocatedEstimate = computeAllocatedLinesRupees(
      order,
      validatedLines.map((l) => ({ productId: l.productId, quantity: l.requestedQuantity, unitPrice: l.unitPrice })),
      alreadyRequestedMap,
      couponContext
    );
    const estimatedRefundAmount = Math.min(remainingOrderRefundCap, allocatedEstimate);
    if (estimatedRefundAmount <= 0) {
      fail(400, 'Calculated refundable amount for the selected items is ₹0.');
    }

    const timeline: ReturnStatusEvent[] = [{
      status: 'pending',
      timestamp: nowIso,
      note: `Return requested by customer (${reason.replace(/_/g, ' ')})`,
      updatedBy: req.user!.name || req.user!.email || 'Customer'
    }];

    await database.run(`
      INSERT INTO return_requests (
        id, order_id, user_id, status, reason, description, admin_notes,
        return_window_days, delivered_at, eligible_until, estimated_refund_amount,
        refunded_amount, timeline_json, created_at, updated_at
      ) VALUES (?, ?, ?, 'pending', ?, ?, '', ?, ?, ?, ?, 0, ?, ?, ?)
    `,
      returnId,
      order.id,
      req.user!.id,
      reason,
      description,
      RETURN_WINDOW_DAYS,
      deliveredIso,
      eligibleUntilIso,
      estimatedRefundAmount,
      JSON.stringify(timeline),
      nowIso,
      nowIso
    );

    const insertReturnItemSql = `
      INSERT INTO return_items (
        id, return_id, order_id, product_id, product_name, sku, unit_price,
        ordered_quantity, requested_quantity, received_quantity, restockable_quantity,
        damaged_quantity, inspection_status, restocked, inspected_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 'pending_inspection', 0, '')
    `;
    for (const line of validatedLines) {
      const itemRowId = `RI-${randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()}`;
      await database.run(
        insertReturnItemSql,
        itemRowId,
        returnId,
        order.id,
        line.productId,
        line.productName,
        line.sku,
        line.unitPrice,
        line.orderedQuantity,
        line.requestedQuantity
      );
    }
  });

  const returnRequest = await loadSingleReturnRequest(returnId);
  await enqueueNotificationEvent(`return:${returnId}:requested`, 'return_requested', 'return', returnId, orderId, returnId, null);
  await enqueueNotificationEvent(`return:${returnId}:admin-new`, 'admin_new_return', 'return', returnId, orderId, returnId, null);
  res.status(201).json({ returnRequest });
}));

// Admin Return Management & Inspection Endpoints
app.get('/api/admin/returns', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const rows = await database.all<ReturnRequestDbRow>(`
    SELECT rr.*, u.name AS customer_name, u.email AS customer_email, u.phone AS customer_phone, o.data_json AS order_data_json
    FROM return_requests rr
    LEFT JOIN users u ON u.id = rr.user_id
    LEFT JOIN orders o ON o.id = rr.order_id
    ORDER BY rr.created_at DESC, ${rowidCol('rr')} DESC
  `);

  const returns = await hydrateReturnRequests(rows);
  const stats = {
    totalReturns: returns.length,
    pendingReturns: returns.filter((r) => r.status === 'pending').length,
    approvedReturns: returns.filter((r) => r.status === 'approved').length,
    inTransitReturns: returns.filter((r) => r.status === 'in_transit').length,
    receivedReturns: returns.filter((r) => r.status === 'received').length,
    inspectedReturns: returns.filter((r) => r.status === 'inspected').length,
    refundedReturns: returns.filter((r) => r.status === 'refunded').length,
    rejectedReturns: returns.filter((r) => r.status === 'rejected').length,
    pendingInspectionItems: returns.reduce(
      (sum, r) =>
        ['approved', 'in_transit', 'received'].includes(r.status) && r.reason !== 'missing_item'
          ? sum + r.items.filter((it) => it.inspectionStatus !== 'inspected').length
          : sum,
      0
    )
  };
  res.json({ returns, stats });
}));

app.patch('/api/admin/returns/:returnId/status', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const nextStatus = req.body.status as ReturnStatus;
  const adminNotes = typeof req.body.adminNotes === 'string' ? req.body.adminNotes.trim().slice(0, 500) : '';
  if (!validReturnStatuses.includes(nextStatus)) {
    fail(400, 'Invalid return status');
  }

  const nowIso = new Date().toISOString();
  const actor = req.user!.name || req.user!.email || 'Administrator';

  await database.transaction(async () => {
    const row = await database.get<ReturnRequestDbRow>(
      'SELECT * FROM return_requests WHERE id = ?',
      req.params.returnId
    );
    if (!row) return fail(404, 'Return request not found');

    const currentStatus = row.status as ReturnStatus;
    if (currentStatus === nextStatus) {
      fail(409, `Return request is already marked as ${humanizeOrderStatus(currentStatus)}.`);
    }
    const allowed = allowedReturnTransitions[currentStatus] || [];
    if (!allowed.includes(nextStatus)) {
      fail(400, `Cannot change return request from ${humanizeOrderStatus(currentStatus)} to ${humanizeOrderStatus(nextStatus)}.`);
    }

    if (nextStatus === 'rejected' && !adminNotes) {
      fail(400, 'Provide an explanation note when rejecting a return request.');
    }

    if (currentStatus === 'inspected' && nextStatus === 'rejected') {
      const settledOrActiveRefunds = await database.get<{ count: number | string }>(
        "SELECT COUNT(*) AS count FROM refund_records WHERE return_id = ? AND status IN ('successful', 'manually_completed', 'pending', 'processing')",
        row.id
      );
      if (Number(settledOrActiveRefunds?.count || 0) > 0) {
        fail(409, 'Cannot reject an inspected return once a refund is active or settled.');
      }
      const restockedItems = await database.get<{ count: number | string }>(
        'SELECT COUNT(*) AS count FROM return_items WHERE return_id = ? AND restocked <> 0',
        row.id
      );
      if (Number(restockedItems?.count || 0) > 0) {
        fail(409, 'Cannot reject an inspected return after stock has already been restored.');
      }
    }

    let timeline: ReturnStatusEvent[] = [];
    try {
      timeline = JSON.parse(row.timeline_json || '[]') as ReturnStatusEvent[];
    } catch {
      timeline = [];
    }
    timeline.push({
      status: nextStatus,
      timestamp: nowIso,
      note: adminNotes || `Return ${humanizeOrderStatus(nextStatus)}`,
      updatedBy: actor
    });

    const updated = await database.run(`
      UPDATE return_requests
      SET status = ?,
          admin_notes = COALESCE(NULLIF(?, ''), admin_notes),
          timeline_json = ?,
          updated_at = ?,
          approved_at = CASE WHEN ? = 'approved' THEN COALESCE(approved_at, ?) ELSE approved_at END,
          rejected_at = CASE WHEN ? = 'rejected' THEN COALESCE(rejected_at, ?) ELSE rejected_at END,
          received_at = CASE WHEN ? = 'received' THEN COALESCE(received_at, ?) ELSE received_at END,
          inspected_at = CASE WHEN ? = 'inspected' THEN COALESCE(inspected_at, ?) ELSE inspected_at END
      WHERE id = ? AND status = ?
    `,
      nextStatus,
      adminNotes,
      JSON.stringify(timeline),
      nowIso,
      nextStatus, nowIso,
      nextStatus, nowIso,
      nextStatus, nowIso,
      nextStatus, nowIso,
      req.params.returnId,
      currentStatus
    );
    if (Number(updated.changes) !== 1) {
      fail(409, 'Return request status changed concurrently. Refresh and try again.');
    }
  });

  if (nextStatus === 'approved' || nextStatus === 'rejected' || nextStatus === 'received') {
    const eventType: NotificationEvent = nextStatus === 'approved' ? 'return_approved' : nextStatus === 'rejected' ? 'return_rejected' : 'return_received';
    const eventRow = (await database.get<{ order_id: string }>('SELECT order_id FROM return_requests WHERE id=?', req.params.returnId))!;
    await enqueueNotificationEvent(`return:${req.params.returnId}:${nextStatus}`, eventType, 'return', req.params.returnId, eventRow.order_id, req.params.returnId, null);
  }
  await recordAdminActivity(req, 'return.status_updated', 'return_request', req.params.returnId, { status: nextStatus });
  res.json({ returnRequest: await loadSingleReturnRequest(req.params.returnId) });
}));

app.post('/api/admin/returns/:returnId/inspect', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const submittedItems = Array.isArray(req.body.items)
    ? req.body.items as {
        productId?: unknown;
        receivedQuantity?: unknown;
        restockableQuantity?: unknown;
        damagedQuantity?: unknown;
      }[]
    : [];
  const adminNotes = typeof req.body.adminNotes === 'string' ? req.body.adminNotes.trim().slice(0, 500) : '';
  if (submittedItems.length === 0) {
    fail(400, 'Provide inspection quantities for returned items');
  }

  const nowIso = new Date().toISOString();
  const actor = req.user!.name || req.user!.email || 'Administrator';

  await database.transaction(async () => {
    const rrRow = await database.get<ReturnRequestDbRow>(
      'SELECT * FROM return_requests WHERE id = ?',
      req.params.returnId
    );
    if (!rrRow) return fail(404, 'Return request not found');

    if (!['approved', 'in_transit', 'received', 'inspected'].includes(rrRow.status)) {
      fail(400, `Cannot inspect items while return request is in ${humanizeOrderStatus(rrRow.status)} state.`);
    }

    const dbItems = await database.all<ReturnItemDbRow>(
      'SELECT * FROM return_items WHERE return_id = ?',
      req.params.returnId
    );
    const itemByProduct = new Map<string, ReturnItemDbRow>(dbItems.map((it) => [it.product_id, it]));

    // An inspection is a whole-return operation. Requiring an exact, unique line
    // for every stored item prevents duplicate lines from restocking the same
    // product twice and prevents omitted lines from being marked inspected.
    const submittedProductIds = submittedItems.map((input) =>
      typeof input?.productId === 'string' ? input.productId.trim() : ''
    );
    if (
      submittedItems.length !== dbItems.length ||
      new Set(submittedProductIds).size !== submittedProductIds.length ||
      submittedProductIds.some((productId) => !itemByProduct.has(productId)) ||
      dbItems.some((item) => !submittedProductIds.includes(item.product_id))
    ) {
      fail(400, 'Inspection must include each return item exactly once. Refresh the return and try again.');
    }

    let totalRestockedThisPass = 0;
    let totalDamagedThisPass = 0;

    for (const input of submittedItems) {
      const productId = typeof input?.productId === 'string' ? input.productId.trim() : '';
      const receivedQty = Number(input?.receivedQuantity);
      const restockableQty = Number(input?.restockableQuantity);
      const damagedQty = Number(input?.damagedQuantity);

      const existingItem = itemByProduct.get(productId);
      if (!existingItem) return fail(400, `Product ${productId} does not belong to return #${rrRow.id}`);

      if (
        !Number.isInteger(receivedQty) || receivedQty < 0 ||
        !Number.isInteger(restockableQty) || restockableQty < 0 ||
        !Number.isInteger(damagedQty) || damagedQty < 0
      ) {
        fail(400, 'Inspection quantities must be non-negative whole numbers');
      }
      if (receivedQty > existingItem.requested_quantity) {
        fail(400, `Received quantity for "${existingItem.product_name}" cannot exceed requested return quantity (${existingItem.requested_quantity}).`);
      }
      if (restockableQty + damagedQty > receivedQty) {
        fail(400, `Restockable + damaged quantity for "${existingItem.product_name}" cannot exceed received quantity (${receivedQty}).`);
      }
      if (existingItem.inspection_status === 'inspected' || existingItem.restocked !== 0) {
        fail(409, `Inspection was already completed for "${existingItem.product_name}". Duplicate inspection or stock restoration is blocked.`);
      }

      if (restockableQty > 0) {
        const prodRow = await database.get<ProductDbRow>(
          'SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products WHERE id = ?',
          productId
        );
        if (!prodRow) return fail(404, `Catalog product "${existingItem.product_name}" no longer exists`);

        const prevStock = Number(prodRow.stock);
        const newStock = prevStock + restockableQty;
        const product = hydrateProductRow(prodRow);
        product.stockQuantity = newStock;
        product.inStock = newStock > 0;
        product.updatedAt = nowIso;

        await database.run(
          'UPDATE products SET stock = ?, updated_at = ?, data_json = ? WHERE id = ?',
          newStock,
          nowIso,
          JSON.stringify(product),
          productId
        );

        await recordInventoryLog({
          productId,
          sku: product.sku || existingItem.sku || '',
          productName: product.name,
          previousQuantity: prevStock,
          adjustedQuantity: restockableQty,
          newQuantity: newStock,
          reason: 'return_restock',
          note: `Return #${rrRow.id} inspection restock (Order #${rrRow.order_id})`,
          adminId: req.user!.id,
          adminName: actor,
          createdAt: nowIso
        });
      }

      await database.run(`
        UPDATE return_items
        SET received_quantity = ?,
            restockable_quantity = ?,
            damaged_quantity = ?,
            inspection_status = 'inspected',
            restocked = CASE WHEN ? > 0 THEN 1 ELSE restocked END,
            restocked_at = CASE WHEN ? > 0 THEN ? ELSE restocked_at END,
            inspected_by = ?
        WHERE id = ?
      `,
        receivedQty,
        restockableQty,
        damagedQty,
        restockableQty,
        restockableQty,
        nowIso,
        actor,
        existingItem.id
      );

      totalRestockedThisPass += restockableQty;
      totalDamagedThisPass += damagedQty;
    }

    let timeline: ReturnStatusEvent[] = [];
    try {
      timeline = JSON.parse(rrRow.timeline_json || '[]') as ReturnStatusEvent[];
    } catch {
      timeline = [];
    }
    timeline.push({
      status: 'inspected',
      timestamp: nowIso,
      note: adminNotes || `Inspection complete · ${totalRestockedThisPass} restockable, ${totalDamagedThisPass} damaged`,
      updatedBy: actor
    });

    await database.run(`
      UPDATE return_requests
      SET status = CASE WHEN status = 'refunded' THEN status ELSE 'inspected' END,
          admin_notes = COALESCE(NULLIF(?, ''), admin_notes),
          timeline_json = ?,
          received_at = COALESCE(received_at, ?),
          inspected_at = COALESCE(inspected_at, ?),
          updated_at = ?
      WHERE id = ?
    `, adminNotes, JSON.stringify(timeline), nowIso, nowIso, nowIso, req.params.returnId);
  });

  await recordAdminActivity(req, 'return.inspected', 'return_request', req.params.returnId, { itemCount: submittedItems.length });
  const inspectedRow = (await database.get<{ order_id: string }>('SELECT order_id FROM return_requests WHERE id=?', req.params.returnId))!;
  await enqueueNotificationEvent(`return:${req.params.returnId}:inspected`, 'return_inspected', 'return', req.params.returnId, inspectedRow.order_id, req.params.returnId, null);
  await enqueueNotificationEvent(`return:${req.params.returnId}:admin-inspected`, 'admin_inspection_completed', 'return', req.params.returnId, inspectedRow.order_id, req.params.returnId, null);
  res.json({ returnRequest: await loadSingleReturnRequest(req.params.returnId) });
}));

// Admin Refund Management Endpoints
app.get('/api/admin/refunds', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');

  const refundRows = await database.all<RefundRecordDbRow>(`
    SELECT rr.*, u.name AS customer_name, u.email AS customer_email
    FROM refund_records rr
    LEFT JOIN users u ON u.id = rr.user_id
    ORDER BY rr.created_at DESC, ${rowidCol('rr')} DESC
  `);
  const refunds = refundRows.map(mapRefundRecordRow);

  const orderRows = await database.all<{
    data_json: string; created_at: string;
    user_name: string | null; user_email: string | null; user_phone: string | null;
  }>(`
    SELECT o.data_json, o.created_at, u.name AS user_name, u.email AS user_email, u.phone AS user_phone
    FROM orders o
    LEFT JOIN users u ON u.id = o.user_id
    ORDER BY o.created_at DESC
  `);

  const rollbackRows = await database.all<{
    id: string; razorpay_order_id: string; payment_id: string; user_id: string;
    amount_paise: number; status: string; gateway_refund_id: string; last_error: string;
    created_at: string; updated_at: string;
    user_name: string | null; user_email: string | null;
  }>(`
    SELECT r.*, u.name AS user_name, u.email AS user_email
    FROM payment_rollback_refunds r
    LEFT JOIN users u ON u.id = r.user_id
    ORDER BY r.created_at DESC
  `);
  const rollbackRefunds: RollbackRefundRecord[] = rollbackRows.map((rb) => ({
    id: rb.id,
    razorpayOrderId: rb.razorpay_order_id,
    paymentId: rb.payment_id,
    userId: rb.user_id,
    customerName: rb.user_name || 'Customer',
    customerEmail: rb.user_email && !rb.user_email.endsWith('@phone.vyora.invalid') ? rb.user_email : '',
    amountPaise: Number(rb.amount_paise || 0),
    amount: Math.round(Number(rb.amount_paise || 0)) / 100,
    status: rb.status as RollbackRefundRecord['status'],
    gatewayRefundId: rb.gateway_refund_id || undefined,
    lastError: rb.last_error || undefined,
    createdAt: sqliteTimestampToIso(rb.created_at) || rb.created_at,
    updatedAt: sqliteTimestampToIso(rb.updated_at) || rb.updated_at
  }));

  const unmatchedGatewayRefunds = await readUnmatchedGatewayRefunds();

  const refundedByOrder = new Map<string, { settled: number; pending: number }>();
  for (const r of refunds) {
    if (r.status === 'failed') continue;
    const entry = refundedByOrder.get(r.orderId) || { settled: 0, pending: 0 };
    if (r.status === 'successful' || r.status === 'manually_completed') {
      entry.settled += r.amount;
    } else {
      entry.pending += r.amount;
    }
    refundedByOrder.set(r.orderId, entry);
  }

  const refundableOrders: RefundableOrderSummary[] = orderRows
    .map((row) => hydrateOrder(row.data_json, row.created_at, {
      name: row.user_name,
      email: row.user_email,
      phone: row.user_phone
    }))
    .filter((order) => ['Paid', 'Partially Refunded', 'Refunded'].includes(order.paymentStatus) || order.status === 'delivered')
    .map((order) => {
      const counts = refundedByOrder.get(order.id) || { settled: 0, pending: 0 };
      const remaining = Math.max(0, Math.round((order.total - counts.settled - counts.pending) * 100) / 100);
      return {
        orderId: order.id,
        customerName: order.customerName || order.shippingAddress.fullName,
        customerEmail: order.customerEmail || '',
        orderStatus: order.status,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        paymentId: order.paymentId,
        orderTotal: order.total,
        alreadyRefunded: Math.round(counts.settled * 100) / 100,
        pendingOrProcessing: Math.round(counts.pending * 100) / 100,
        remainingRefundable: remaining,
        createdAt: order.createdAt
      };
    });

  const completedStatuses: RefundStatus[] = ['successful', 'manually_completed'];
  const stats = {
    totalRefunds: refunds.length,
    totalRefundedAmount: Math.round(
      refunds
        .filter((r) => completedStatuses.includes(r.status))
        .reduce((sum, r) => sum + r.amount, 0) * 100
    ) / 100,
    pendingRefunds: refunds.filter((r) => r.status === 'pending').length,
    processingRefunds: refunds.filter((r) => r.status === 'processing').length,
    successfulRefunds: refunds.filter((r) => r.status === 'successful').length,
    manualCompletedRefunds: refunds.filter((r) => r.status === 'manually_completed').length,
    failedRefunds: refunds.filter((r) => r.status === 'failed').length
  };

  res.json({
    refunds,
    rollbackRefunds,
    unmatchedGatewayRefunds,
    refundableOrders,
    razorpayConfigured: Boolean(getRazorpayCredentials().credentials),
    stats
  });
}));

const computeReturnVerifiedAmountCap = async (
  returnRow: Pick<ReturnRequestDbRow, 'id' | 'order_id' | 'reason' | 'estimated_refund_amount'>,
  order: Order | null
): Promise<number> => {
  const itemRows = await database.all<{ product_id: string; unit_price: number; requested_quantity: number; received_quantity: number }>(
    'SELECT product_id, unit_price, requested_quantity, received_quantity FROM return_items WHERE return_id = ?',
    returnRow.id
  );
  const allOrderReturnItems = await database.all<{
    return_id: string; product_id: string; requested_quantity: number;
  }>(
    `SELECT ri.return_id, ri.product_id, ri.requested_quantity
     FROM return_items ri
     JOIN return_requests rr ON rr.id = ri.return_id
     WHERE rr.order_id = ? AND rr.status <> 'rejected'
     ORDER BY rr.created_at ASC, ${rowidCol('rr')} ASC`,
    returnRow.order_id
  );
  const priorConsumed = new Map<string, number>();
  for (const priorItem of allOrderReturnItems) {
    if (priorItem.return_id === returnRow.id) break;
    priorConsumed.set(
      priorItem.product_id,
      (priorConsumed.get(priorItem.product_id) || 0) + Number(priorItem.requested_quantity || 0)
    );
  }
  const quantityKey = returnRow.reason === 'missing_item' ? 'requested_quantity' : 'received_quantity';
  const couponContext = await loadOrderCouponContext(order);
  const netVerifiedCap = computeAllocatedLinesRupees(
    order,
    itemRows.map((it) => ({
      productId: it.product_id,
      quantity: Number(it[quantityKey] || 0),
      unitPrice: Number(it.unit_price || 0)
    })),
    priorConsumed,
    couponContext
  );
  return Math.max(0, Math.min(Number(returnRow.estimated_refund_amount || 0), netVerifiedCap));
};

const syncReturnRefundCompletion = async (
  returnId: string | null | undefined,
  lastSettledAmount: number,
  refundId: string,
  actor: string,
  nowIso: string
) => {
  if (!returnId) return;
  const rrRow = await database.get<ReturnRequestDbRow>(
    'SELECT * FROM return_requests WHERE id = ?',
    returnId
  );
  if (!rrRow) return;

  const orderRow = await database.get<{ data_json: string; created_at: string }>(
    'SELECT data_json, created_at FROM orders WHERE id = ?',
    rrRow.order_id
  );
  const order = orderRow ? hydrateOrder(orderRow.data_json, orderRow.created_at) : null;
  const verifiedReturnAmount = await computeReturnVerifiedAmountCap(rrRow, order);

  const settledRow = await database.get<{ total: number | string }>(
    "SELECT COALESCE(SUM(amount), 0) AS total FROM refund_records WHERE return_id = ? AND status IN ('successful', 'manually_completed')",
    returnId
  );
  const authoritativeSettled = Math.min(
    verifiedReturnAmount,
    Math.round(Number(settledRow?.total || 0) * 100) / 100
  );
  const fullyRefunded = verifiedReturnAmount > 0 && authoritativeSettled >= verifiedReturnAmount - 0.01;
  const nextStatus: ReturnStatus = fullyRefunded ? 'refunded' : (rrRow.status as ReturnStatus);
  let timeline: ReturnStatusEvent[] = [];
  try {
    timeline = JSON.parse(rrRow.timeline_json || '[]') as ReturnStatusEvent[];
  } catch {
    timeline = [];
  }
  timeline.push({
    status: nextStatus,
    timestamp: nowIso,
    note: `${fullyRefunded ? 'Refund completed' : 'Partial refund completed'} · #${refundId} (₹${lastSettledAmount.toLocaleString('en-IN')}; ₹${authoritativeSettled.toLocaleString('en-IN')} of ₹${verifiedReturnAmount.toLocaleString('en-IN')})`,
    updatedBy: actor
  });

  await database.run(`
    UPDATE return_requests
    SET status = ?,
        refunded_amount = ?,
        refunded_at = CASE WHEN ? = 1 THEN COALESCE(refunded_at, ?) ELSE refunded_at END,
        timeline_json = ?,
        updated_at = ?
    WHERE id = ?
  `, nextStatus, authoritativeSettled, fullyRefunded ? 1 : 0, nowIso, JSON.stringify(timeline), nowIso, returnId);
};

// Call only inside a write transaction. Refunds can be confirmed by the create
// response, a webhook, and a later status poll, so settlement uses conditional SQL
// on the current status rather than stale pre-fetch state.
const applyGatewayRefundStatus = async (
  refundId: string,
  reportedStatus: RefundStatus,
  gatewayStatus: string,
  gatewayRefundId: string,
  actor: string,
  nowIso: string
): Promise<RefundStatus | null> => {
  const current = await database.get<{ status: RefundStatus; order_id: string; return_id: string | null; amount: number }>(
    'SELECT status, order_id, return_id, amount FROM refund_records WHERE id = ?',
    refundId
  );
  if (!current) return null;

  const settled = current.status === 'successful' || current.status === 'manually_completed';
  const preserveFailureAgainstStalePending = current.status === 'failed' && reportedStatus === 'processing';
  const nextStatus = settled || preserveFailureAgainstStalePending ? current.status : reportedStatus;
  if (settled || preserveFailureAgainstStalePending) {
    return current.status;
  }

  const updateRes = await database.run(`
    UPDATE refund_records
    SET status = ?,
        gateway_refund_id = COALESCE(NULLIF(?, ''), gateway_refund_id),
        gateway_status = ?,
        reference_id = COALESCE(NULLIF(reference_id, ''), NULLIF(?, ''), ''),
        updated_at = ?,
        completed_at = CASE WHEN ? = 'successful' THEN COALESCE(completed_at, ?) ELSE completed_at END
    WHERE id = ? AND status = ?
  `,
    nextStatus,
    gatewayRefundId,
    gatewayStatus,
    gatewayRefundId,
    nowIso,
    nextStatus,
    nowIso,
    refundId,
    current.status
  );

  if (Number(updateRes.changes) !== 1) {
    const latest = await database.get<{ status: RefundStatus }>('SELECT status FROM refund_records WHERE id = ?', refundId);
    return latest?.status || current.status;
  }

  const shouldSettleReturn = current.status !== 'successful' && nextStatus === 'successful';
  if (shouldSettleReturn) {
    await syncReturnRefundCompletion(current.return_id, Number(current.amount), refundId, actor, nowIso);
  }
  if (shouldSettleReturn || (nextStatus === 'failed' && current.status !== 'failed')) {
    await syncOrderRefundSummary(current.order_id, actor, nowIso);
  }

  if (nextStatus === 'successful' && current.status !== 'successful') {
    await enqueueNotificationEvent(`refund:${refundId}:successful`, 'refund_successful', 'refund', refundId, current.order_id, current.return_id || '', Number(current.amount));
  } else if (nextStatus === 'failed' && current.status !== 'failed') {
    await enqueueNotificationEvent(`refund:${refundId}:failed`, 'refund_failed', 'refund', refundId, current.order_id, current.return_id || '', Number(current.amount));
    await enqueueNotificationEvent(`refund:${refundId}:admin-failed`, 'admin_refund_failed', 'refund', refundId, current.order_id, current.return_id || '', Number(current.amount));
  }
  if (reportedStatus === 'processing' && gatewayStatus === 'unconfirmed') {
    await enqueueNotificationEvent(`refund:${refundId}:delayed`, 'refund_delayed', 'refund', refundId, current.order_id, current.return_id || '', Number(current.amount));
    await enqueueNotificationEvent(`refund:${refundId}:admin-reconcile`, 'admin_refund_reconciliation', 'refund', refundId, current.order_id, current.return_id || '', Number(current.amount));
  }
  return nextStatus;
};

const validateManualCompletionProof = (method: RefundMethod, referenceId: string, notes: string) => {
  if (method === 'manual_bank') {
    if (referenceId.length < 3) {
      fail(400, 'Provide a valid bank / NEFT / UPI transaction reference ID (at least 3 characters) when completing a bank refund.');
    }
    return;
  }
  const hasRef = referenceId.length >= 3;
  const hasExplicitNote = notes.length >= 5 && !/^Refund for return\s+/i.test(notes);
  if (!hasRef && !hasExplicitNote) {
    fail(400, 'Provide a payout reference ID (at least 3 characters) or an explicit completion note when completing a manual COD refund.');
  }
};

const refundSyncLocks = new Map<string, Promise<unknown>>();
const withRefundSyncLock = async <T>(refundId: string, task: () => Promise<T>): Promise<T> => {
  const prev = refundSyncLocks.get(refundId) || Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const tail = prev.catch(() => {}).then(() => gate);
  refundSyncLocks.set(refundId, tail);
  try {
    await prev.catch(() => {});
    return await task();
  } finally {
    release();
    if (refundSyncLocks.get(refundId) === tail) {
      refundSyncLocks.delete(refundId);
    }
  }
};

app.post('/api/admin/refunds', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const orderId = typeof req.body.orderId === 'string' ? req.body.orderId.trim() : '';
  const returnId = typeof req.body.returnId === 'string' && req.body.returnId.trim() ? req.body.returnId.trim() : null;
  const mode = req.body.mode;
  const method = req.body.method as RefundMethod;
  const amount = Math.round(Number(req.body.amount) * 100) / 100;
  const idempotencyKey = typeof req.body.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : '';
  const referenceId = typeof req.body.referenceId === 'string' ? req.body.referenceId.trim().slice(0, 120) : '';
  const notes = typeof req.body.notes === 'string' ? req.body.notes.trim().slice(0, 500) : '';
  const markCompleted = req.body.markCompleted === true;
  const reconcileCodCollection = req.body.reconcileCodCollection === true;

  if (!orderId) fail(400, 'Select an order for the refund');
  if (mode !== 'razorpay' && mode !== 'manual') fail(400, 'Choose a valid refund processing mode');
  if (idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    fail(400, 'A valid idempotency key is required to prevent duplicate refunds');
  }
  if (mode === 'razorpay' && !/^[A-Za-z0-9_-]{10,128}$/.test(idempotencyKey)) {
    fail(400, 'Razorpay refund keys must be 10–128 letters, numbers, underscores, or hyphens.');
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    fail(400, 'Enter a positive refund amount');
  }
  if (!['razorpay', 'manual_cod', 'manual_bank'].includes(method)) {
    fail(400, 'Choose a valid refund method');
  }
  if (mode === 'razorpay' && method !== 'razorpay') {
    fail(400, 'Razorpay gateway refunds must use method "razorpay"');
  }
  if (mode === 'manual' && method === 'razorpay') {
    fail(400, 'Choose a manual payout channel for manually tracked refunds');
  }
  const idempotencyMatchesRequest = (existing: Pick<RefundRecordDbRow, 'order_id' | 'amount' | 'method' | 'return_id'>) =>
    existing.order_id === orderId &&
    Math.round(Number(existing.amount) * 100) === Math.round(amount * 100) &&
    existing.method === method &&
    (existing.return_id || null) === returnId;
  const rejectMismatchedIdempotencyKey = (existing: Pick<RefundRecordDbRow, 'order_id' | 'amount' | 'method' | 'return_id'>) => {
    if (!idempotencyMatchesRequest(existing)) {
      fail(409, 'This idempotency key was already used for a different refund request. Use a new key for a new refund.');
    }
  };

  const existingIdem = await database.get<RefundRecordDbRow>(`
    SELECT rr.*, u.name AS customer_name, u.email AS customer_email
    FROM refund_records rr
    LEFT JOIN users u ON u.id = rr.user_id
    WHERE rr.idempotency_key = ?
  `, idempotencyKey);
  if (existingIdem) {
    rejectMismatchedIdempotencyKey(existingIdem);
    return res.json({ refund: mapRefundRecordRow(existingIdem), idempotent: true });
  }

  if (mode === 'manual' && markCompleted) {
    validateManualCompletionProof(method, referenceId, notes);
  }

  if (mode === 'razorpay' && !getRazorpayCredentials().credentials) {
    fail(
      503,
      `Razorpay ${razorpayMode === 'live' ? 'Live' : 'Test'} Mode credentials are not configured on this server. Configure RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET or use Manual Refund Tracking.`,
      true
    );
  }

  const nowIso = new Date().toISOString();
  const actor = req.user!.name || req.user!.email || 'Administrator';
  const refundId = `RFD-${randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()}`;

  let reservedOrderPaymentId = '';

  const txOutcome = await database.transaction(async (): Promise<{ duplicateRefund?: RefundRecord }> => {
    const txExisting = await database.get<RefundRecordDbRow>(
      'SELECT * FROM refund_records WHERE idempotency_key = ?',
      idempotencyKey
    );
    if (txExisting) {
      rejectMismatchedIdempotencyKey(txExisting);
      const fullExisting = (await database.get<RefundRecordDbRow>(`
        SELECT rr.*, u.name AS customer_name, u.email AS customer_email
        FROM refund_records rr LEFT JOIN users u ON u.id = rr.user_id WHERE rr.id = ?
      `, txExisting.id))!;
      return { duplicateRefund: mapRefundRecordRow(fullExisting) };
    }

    const orderRow = await database.get<{ id: string; user_id: string; status: string; data_json: string; created_at: string }>(
      'SELECT id, user_id, status, data_json, created_at FROM orders WHERE id = ?',
      orderId
    );
    if (!orderRow) return fail(404, 'Order not found');
    const order = hydrateOrder(orderRow.data_json, orderRow.created_at);

    if (mode === 'razorpay') {
      if (order.paymentMethod === 'COD' || !['Paid', 'Partially Refunded'].includes(order.paymentStatus) || !order.paymentId) {
        return fail(400, 'Automatic Razorpay refund is only eligible for orders paid online with a captured Razorpay payment ID.');
      }
      reservedOrderPaymentId = order.paymentId;
    } else {
      if (order.paymentStatus === 'Pending') {
        fail(400, 'Unpaid online orders are not eligible for a refund.');
      }
      if (order.paymentStatus === 'Pending COD') {
        if (order.status !== 'delivered') {
          fail(400, 'Unpaid COD orders that were never delivered are not eligible for a refund.');
        }
        if (!reconcileCodCollection) {
          fail(400, 'Confirm COD cash collection on this delivered order before issuing a manual refund.');
        }
        order.paymentStatus = 'Paid';
        order.statusHistory = [
          ...(order.statusHistory || []),
          {
            status: order.status,
            timestamp: nowIso,
            note: 'COD cash collection confirmed prior to refund',
            updatedBy: actor
          }
        ];
        await database.run('UPDATE orders SET data_json = ? WHERE id = ?', JSON.stringify(order), order.id);
      }
    }

    if (returnId) {
      const retRow = await database.get<{ id: string; order_id: string; status: string; reason: string; estimated_refund_amount: number }>(
        'SELECT id, order_id, status, reason, estimated_refund_amount FROM return_requests WHERE id = ?',
        returnId
      );
      if (!retRow || retRow.order_id !== order.id) {
        return fail(400, 'Selected return request does not match this order');
      }
      if (retRow.status === 'refunded') {
        fail(409, `Return #${returnId} has already been refunded.`);
      }
      const approvedMissingItem = retRow.status === 'approved' && retRow.reason === 'missing_item';
      if (!approvedMissingItem && retRow.status !== 'inspected') {
        fail(400, `Cannot process refund while return #${returnId} is ${retRow.status}. Approve and complete inspection first.`);
      }
      const returnRefundCap = await computeReturnVerifiedAmountCap(retRow, order);
      const committedRow = await database.get<{ total: number | string }>(
        "SELECT COALESCE(SUM(amount), 0) AS total FROM refund_records WHERE return_id = ? AND status <> 'failed'",
        returnId
      );
      const committedForReturn = Number(committedRow?.total || 0);
      const remainingForReturn = Math.max(0, Math.round((returnRefundCap - committedForReturn) * 100) / 100);
      if (remainingForReturn <= 0 || amount > remainingForReturn) {
        fail(409, `Refund amount exceeds the verified remaining return balance of ₹${remainingForReturn.toLocaleString('en-IN')}.`);
      }
    }

    const { committed } = await getCommittedOrderRefundTotals(order.id);
    const remainingCap = Math.max(0, Math.round((order.total - committed) * 100) / 100);
    if (remainingCap <= 0) {
      fail(409, `Order #${order.id} has already been fully refunded (₹${order.total.toLocaleString('en-IN')}).`);
    }
    if (amount > remainingCap) {
      fail(
        409,
        `Refund amount ₹${amount.toLocaleString('en-IN')} exceeds remaining refundable balance ₹${remainingCap.toLocaleString('en-IN')} on order #${order.id}.`
      );
    }

    const initialStatus: RefundStatus = mode === 'razorpay'
      ? 'processing'
      : markCompleted
        ? 'manually_completed'
        : 'pending';

    await database.run(`
      INSERT INTO refund_records (
        id, order_id, return_id, user_id, method, status, amount, currency,
        payment_id, gateway_refund_id, gateway_status, reference_id,
        idempotency_key, notes, processed_by, created_at, updated_at, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'INR', ?, '', '', ?, ?, ?, ?, ?, ?, ?)
    `,
      refundId,
      order.id,
      returnId,
      orderRow.user_id,
      method,
      initialStatus,
      amount,
      order.paymentId || '',
      mode === 'manual' ? referenceId : '',
      idempotencyKey,
      notes,
      actor,
      nowIso,
      nowIso,
      initialStatus === 'manually_completed' ? nowIso : null
    );

    if (initialStatus === 'manually_completed') {
      await syncReturnRefundCompletion(returnId, amount, refundId, actor, nowIso);
    }
    await syncOrderRefundSummary(order.id, actor, nowIso);

    return {};
  });

  if (txOutcome.duplicateRefund) {
    return res.json({ refund: txOutcome.duplicateRefund, idempotent: true });
  }

  await enqueueNotificationEvent(`refund:${refundId}:initiated`, 'refund_initiated', 'refund', refundId, orderId, returnId || '', amount);
  if (mode === 'manual' && markCompleted) {
    await enqueueNotificationEvent(`refund:${refundId}:successful`, 'refund_successful', 'refund', refundId, orderId, returnId || '', amount);
  }

  if (mode === 'razorpay') {
    try {
      const gatewayRequestBody = {
        amount: Math.round(amount * 100),
        notes: {
          vyoraRefundId: refundId,
          orderId,
          ...(returnId ? { returnId } : {}),
          ...(notes ? { reason: notes.slice(0, 200) } : {})
        }
      };
      const gw = await razorpayRequest(
        `/payments/${encodeURIComponent(reservedOrderPaymentId)}/refund`,
        'POST',
        gatewayRequestBody,
        { 'X-Refund-Idempotency': idempotencyKey }
      ) as { id?: unknown; status?: unknown };

      const gwRefundId = typeof gw.id === 'string' ? gw.id : '';
      if (!gwRefundId) {
        return failWithGateway(502, 'Razorpay did not return a refund ID; status remains unconfirmed until reconciliation.', {
          isDeterministic: false,
          isUncertainOutcome: true
        });
      }
      const gwStatusRaw = typeof gw.status === 'string' ? gw.status.toLowerCase() : '';
      const mappedStatus: RefundStatus = gwStatusRaw === 'processed'
        ? 'successful'
        : gwStatusRaw === 'failed'
          ? 'failed'
          : 'processing';
      const finishIso = new Date().toISOString();

      await database.transaction(async () => {
        await applyGatewayRefundStatus(refundId, mappedStatus, gwStatusRaw || 'unknown', gwRefundId, actor, finishIso);
      });
    } catch (gwError) {
      const failIso = new Date().toISOString();
      const apiErr = gwError as ApiError;
      const errMessage = gwError instanceof Error ? gwError.message : String(gwError);
      const isDeterministicRejection = apiErr.isDeterministic === true;

      if (isDeterministicRejection) {
        console.warn('[refund] Deterministic Razorpay rejection; marking failed and releasing balance.', { refundId, message: errMessage });
        await database.transaction(async () => {
          await applyGatewayRefundStatus(refundId, 'failed', 'gateway_rejected', '', actor, failIso);
        });
      } else {
        console.error('[refund] Razorpay response is unconfirmed; reconciliation is required.', { refundId, message: errMessage });
        await database.run(`
          UPDATE refund_records
          SET status = CASE WHEN status = 'successful' THEN status ELSE 'processing' END,
              gateway_status = CASE WHEN status = 'successful' THEN gateway_status ELSE 'unconfirmed' END,
              updated_at = ?
          WHERE id = ?
        `, failIso, refundId);
        await enqueueNotificationEvent(`refund:${refundId}:delayed`, 'refund_delayed', 'refund', refundId, orderId, returnId || '', amount);
        await enqueueNotificationEvent(`refund:${refundId}:admin-reconcile`, 'admin_refund_reconciliation', 'refund', refundId, orderId, returnId || '', amount);
      }
      throw gwError;
    }
  }

  const savedRow = (await database.get<RefundRecordDbRow>(`
    SELECT rr.*, u.name AS customer_name, u.email AS customer_email
    FROM refund_records rr LEFT JOIN users u ON u.id = rr.user_id WHERE rr.id = ?
  `, refundId))!;

  await recordAdminActivity(req, 'refund.created', 'refund', refundId, { status: savedRow.status, amount, method });
  res.status(201).json({ refund: mapRefundRecordRow(savedRow), idempotent: false });
}));

app.patch('/api/admin/refunds/:refundId', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const nextStatus = req.body.status as Extract<RefundStatus, 'manually_completed' | 'failed'>;
  const referenceId = typeof req.body.referenceId === 'string' ? req.body.referenceId.trim().slice(0, 120) : '';
  const notes = typeof req.body.notes === 'string' ? req.body.notes.trim().slice(0, 500) : '';
  if (!['manually_completed', 'failed'].includes(nextStatus)) {
    fail(400, 'Invalid refund completion update');
  }

  const preRow = await database.get<RefundRecordDbRow>(
    'SELECT * FROM refund_records WHERE id = ?',
    req.params.refundId
  );
  if (!preRow) return fail(404, 'Refund record not found');

  const nowIso = new Date().toISOString();
  const actor = req.user!.name || req.user!.email || 'Administrator';

  if (preRow.method === 'razorpay') {
    if (nextStatus === 'manually_completed') {
      fail(400, 'Razorpay refund status must be confirmed through Razorpay status sync. Manual payout completion is not available for gateway refunds.');
    }
    if (preRow.status !== 'processing' || Boolean(preRow.gateway_refund_id) || preRow.gateway_status !== 'unconfirmed') {
      fail(400, 'Razorpay refunds can only be manually closed as failed when still processing with an unconfirmed gateway state and no gateway refund ID.');
    }
    if (!preRow.payment_id) {
      fail(400, 'Cannot verify absence on Razorpay without a captured payment ID.');
    }
    // Confirm on Razorpay before allowing closure as failed
    const list = await razorpayRequest(`/payments/${encodeURIComponent(preRow.payment_id)}/refunds`, 'GET') as {
      items?: { id?: unknown; amount?: unknown; status?: unknown; notes?: Record<string, unknown> }[];
    };
    const items = Array.isArray(list.items) ? list.items : [];
    const expectedPaise = Math.round(Number(preRow.amount) * 100);
    const linkedIds = new Set(
      (await database.all<{ gateway_refund_id: string }>(
        "SELECT gateway_refund_id FROM refund_records WHERE payment_id = ? AND gateway_refund_id <> ''",
        preRow.payment_id
      )).map((r) => r.gateway_refund_id)
    );
    const matchedOrAmbiguous = items.find((item) => {
      const gwId = typeof item.id === 'string' ? item.id : '';
      if (item.notes?.vyoraRefundId === preRow.id) return true;
      return Boolean(gwId) && !linkedIds.has(gwId) && Number(item.amount || 0) === expectedPaise;
    });
    if (matchedOrAmbiguous) {
      fail(409, 'Razorpay returned a matching or unlinked same-amount refund for this payment. Run "Reconcile Status" instead of closing as failed.');
    }

    await database.transaction(async () => {
      const closed = await database.run(`
        UPDATE refund_records
        SET status = 'failed',
            gateway_status = 'confirmed_absent',
            notes = CASE WHEN ? <> '' THEN ? ELSE notes END,
            processed_by = ?,
            updated_at = ?
        WHERE id = ? AND status = 'processing' AND gateway_refund_id = ''
      `, notes, notes, actor, nowIso, preRow.id);
      if (Number(closed.changes) !== 1) {
        fail(409, 'Refund state changed concurrently. Refresh and try again.');
      }
      await syncOrderRefundSummary(preRow.order_id, actor, nowIso);
    });

    const updatedRow = (await database.get<RefundRecordDbRow>(`
      SELECT rr.*, u.name AS customer_name, u.email AS customer_email
      FROM refund_records rr LEFT JOIN users u ON u.id = rr.user_id WHERE rr.id = ?
    `, preRow.id))!;
    await enqueueNotificationEvent(`refund:${updatedRow.id}:failed`, 'refund_failed', 'refund', updatedRow.id, updatedRow.order_id, updatedRow.return_id || '', Number(updatedRow.amount));
    await enqueueNotificationEvent(`refund:${updatedRow.id}:admin-failed`, 'admin_refund_failed', 'refund', updatedRow.id, updatedRow.order_id, updatedRow.return_id || '', Number(updatedRow.amount));
    await recordAdminActivity(req, 'refund.status_updated', 'refund', req.params.refundId, { status: 'failed', reason: 'confirmed_absent' });
    return res.json({ refund: mapRefundRecordRow(updatedRow) });
  }

  if (nextStatus === 'manually_completed') {
    validateManualCompletionProof(preRow.method as RefundMethod, referenceId || preRow.reference_id || '', notes || preRow.notes || '');
  }

  await database.transaction(async () => {
    const row = await database.get<RefundRecordDbRow>(
      'SELECT * FROM refund_records WHERE id = ?',
      req.params.refundId
    );
    if (!row) return fail(404, 'Refund record not found');
    if (row.status === 'successful' || row.status === 'manually_completed') {
      fail(409, 'This refund has already been completed and cannot be modified');
    }
    if (row.status === 'failed') {
      fail(409, 'Failed refunds cannot be reopened. Create a new refund attempt instead.');
    }

    const resUpdate = await database.run(`
      UPDATE refund_records
      SET status = ?,
          reference_id = COALESCE(NULLIF(?, ''), reference_id),
          notes = COALESCE(NULLIF(?, ''), notes),
          processed_by = ?,
          updated_at = ?,
          completed_at = ?
      WHERE id = ? AND status = ?
    `,
      nextStatus,
      referenceId,
      notes,
      actor,
      nowIso,
      nextStatus === 'manually_completed' ? nowIso : null,
      row.id,
      row.status
    );
    if (Number(resUpdate.changes) !== 1) {
      fail(409, 'This refund was updated concurrently. Refresh and try again.');
    }

    if (nextStatus === 'manually_completed') {
      await syncReturnRefundCompletion(row.return_id, Number(row.amount), row.id, actor, nowIso);
    }
    await syncOrderRefundSummary(row.order_id, actor, nowIso);
  });

  const updatedRow = (await database.get<RefundRecordDbRow>(`
    SELECT rr.*, u.name AS customer_name, u.email AS customer_email
    FROM refund_records rr LEFT JOIN users u ON u.id = rr.user_id WHERE rr.id = ?
  `, req.params.refundId))!;
  if (nextStatus === 'manually_completed' || nextStatus === 'failed') {
    await enqueueNotificationEvent(`refund:${updatedRow.id}:${nextStatus === 'failed' ? 'failed' : 'successful'}`, nextStatus === 'failed' ? 'refund_failed' : 'refund_successful', 'refund', updatedRow.id, updatedRow.order_id, updatedRow.return_id || '', Number(updatedRow.amount));
    if (nextStatus === 'failed') await enqueueNotificationEvent(`refund:${updatedRow.id}:admin-failed`, 'admin_refund_failed', 'refund', updatedRow.id, updatedRow.order_id, updatedRow.return_id || '', Number(updatedRow.amount));
  }
  await recordAdminActivity(req, 'refund.status_updated', 'refund', req.params.refundId, { status: nextStatus });
  res.json({ refund: mapRefundRecordRow(updatedRow) });
}));

app.post('/api/admin/refunds/:refundId/sync', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const refundId = req.params.refundId;
  const verifyOnly = req.query.verifyOnly === 'true' || req.body?.verifyOnly === true || req.body?.allowRetry === false;
  const requestedSimulateAdvance = req.body?.simulateAdvance === 'processed' || req.body?.simulateAdvance === 'failed'
    ? (req.body.simulateAdvance as 'processed' | 'failed')
    : null;

  const outcome = await withRefundSyncLock(refundId, async () => {
    const row = await database.get<RefundRecordDbRow>(
      'SELECT * FROM refund_records WHERE id = ?',
      refundId
    );
    if (!row) return fail(404, 'Refund record not found');
    if (row.method !== 'razorpay' || !row.payment_id) {
      fail(400, 'Only gateway refunds with a payment reference can be synchronized.');
    }

    if (row.status === 'successful' || row.status === 'manually_completed') {
      const fullRow = (await database.get<RefundRecordDbRow>(`
        SELECT rr.*, u.name AS customer_name, u.email AS customer_email
        FROM refund_records rr LEFT JOIN users u ON u.id = rr.user_id WHERE rr.id = ?
      `, refundId))!;
      return { refund: mapRefundRecordRow(fullRow), alreadySettled: true };
    }

    const credentials = getRazorpayCredentials().credentials;
    if (requestedSimulateAdvance && credentials?.simulated && row.gateway_refund_id) {
      const existingSim = simulatedGatewayRefundStates.get(row.gateway_refund_id) || {
        id: row.gateway_refund_id,
        payment_id: row.payment_id,
        amount: Math.round(Number(row.amount) * 100),
        status: 'pending' as const,
        notes: { vyoraRefundId: row.id, orderId: row.order_id },
        simulated: true as const
      };
      existingSim.status = requestedSimulateAdvance;
      simulatedGatewayRefundStates.set(row.gateway_refund_id, existingSim);
    }

    type GatewayRefund = { id?: unknown; amount?: unknown; status?: unknown; notes?: Record<string, unknown> };
    let gw: GatewayRefund | null = null;
    if (row.gateway_refund_id) {
      gw = await razorpayRequest(`/refunds/${encodeURIComponent(row.gateway_refund_id)}`, 'GET') as GatewayRefund;
    } else {
      const list = await razorpayRequest(`/payments/${encodeURIComponent(row.payment_id)}/refunds`, 'GET') as {
        items?: GatewayRefund[];
      };
      const items = Array.isArray(list.items) ? list.items : [];
      gw = items.find((refund) => refund.notes?.vyoraRefundId === row.id) || null;

      if (!gw) {
        const expectedPaise = Math.round(Number(row.amount) * 100);
        const linkedGatewayIds = new Set(
          (await database.all<{ gateway_refund_id: string }>(
            "SELECT gateway_refund_id FROM refund_records WHERE payment_id = ? AND gateway_refund_id <> ''",
            row.payment_id
          )).map((entry) => entry.gateway_refund_id)
        );
        const ambiguousUnlinked = items.find((refund) => {
          const idStr = typeof refund.id === 'string' ? refund.id : '';
          return Boolean(idStr) && !linkedGatewayIds.has(idStr) && Number(refund.amount || 0) === expectedPaise;
        });
        if (ambiguousUnlinked) {
          const gwId = String(ambiguousUnlinked.id);
          const nowAmbig = new Date().toISOString();
          await upsertUnmatchedGatewayRefund({
            id: gwId,
            paymentId: row.payment_id,
            orderId: row.order_id,
            amount: Math.round(Number(ambiguousUnlinked.amount || expectedPaise)) / 100,
            currency: 'INR',
            gatewayStatus: typeof ambiguousUnlinked.status === 'string' ? ambiguousUnlinked.status : 'unknown',
            event: 'reconciliation.ambiguous',
            notes: ambiguousUnlinked.notes as Record<string, string> | undefined,
            createdAt: nowAmbig,
            updatedAt: nowAmbig
          });
          await database.run(
            "UPDATE refund_records SET gateway_status = 'ambiguous_unmatched', updated_at = ? WHERE id = ?",
            nowAmbig,
            row.id
          );
          fail(
            409,
            `Found unlinked Razorpay refund ${gwId} for the exact same amount on payment ${row.payment_id}. Reconcile the unmatched refund instead of retrying to avoid a duplicate refund.`
          );
        }

        if (verifyOnly) {
          const verifiedRow = (await database.get<RefundRecordDbRow>(`
            SELECT rr.*, u.name AS customer_name, u.email AS customer_email
            FROM refund_records rr LEFT JOIN users u ON u.id = rr.user_id WHERE rr.id = ?
          `, row.id))!;
          return { refund: mapRefundRecordRow(verifiedRow), verifiedAbsent: true };
        }

        const savedNotes = row.notes || '';
        try {
          gw = await razorpayRequest(
            `/payments/${encodeURIComponent(row.payment_id)}/refund`,
            'POST',
            {
              amount: expectedPaise,
              notes: {
                vyoraRefundId: row.id,
                orderId: row.order_id,
                ...(row.return_id ? { returnId: row.return_id } : {}),
                ...(savedNotes ? { reason: savedNotes.slice(0, 200) } : {})
              }
            },
            { 'X-Refund-Idempotency': row.idempotency_key }
          ) as GatewayRefund;
        } catch (retryError) {
          const apiErr = retryError as ApiError;
          if (apiErr.isDeterministic === true) {
            const failIso = new Date().toISOString();
            const actorName = req.user!.name || req.user!.email || 'Administrator';
            await database.transaction(async () => {
              await applyGatewayRefundStatus(row.id, 'failed', 'gateway_rejected', '', actorName, failIso);
            });
          }
          throw retryError;
        }
      }
    }

    const gatewayRefundId = typeof gw?.id === 'string' ? gw.id : '';
    if (!gatewayRefundId) {
      fail(502, 'Razorpay did not return a matching refund ID. The refund remains unconfirmed; retry verification later.');
    }
    const gwStatusRaw = typeof gw?.status === 'string' ? gw.status.toLowerCase() : '';
    const mappedStatus: RefundStatus = gwStatusRaw === 'processed'
      ? 'successful'
      : gwStatusRaw === 'failed'
        ? 'failed'
        : 'processing';
    const nowIso = new Date().toISOString();
    const actor = req.user!.name || req.user!.email || 'Administrator';

    await database.transaction(async () => {
      await applyGatewayRefundStatus(row.id, mappedStatus, gwStatusRaw || 'unknown', gatewayRefundId, actor, nowIso);
    });

    const updatedRow = (await database.get<RefundRecordDbRow>(`
      SELECT rr.*, u.name AS customer_name, u.email AS customer_email
      FROM refund_records rr LEFT JOIN users u ON u.id = rr.user_id WHERE rr.id = ?
    `, refundId))!;
    return { refund: mapRefundRecordRow(updatedRow) };
  });

  res.json(outcome);
}));

app.post('/api/admin/refunds/rollbacks/:rollbackId/reconcile', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  const rb = await database.get<{
    id: string; razorpay_order_id: string; payment_id: string; user_id: string;
    amount_paise: number; idempotency_key: string; status: string; gateway_refund_id: string;
    last_error: string; created_at: string; updated_at: string;
  }>(
    'SELECT * FROM payment_rollback_refunds WHERE id = ?',
    req.params.rollbackId
  );
  if (!rb) return fail(404, 'Rollback refund record not found');
  if (rb.status === 'refunded') {
    return res.json({ rollbackRefund: {
      id: rb.id,
      razorpayOrderId: rb.razorpay_order_id,
      paymentId: rb.payment_id,
      userId: rb.user_id,
      amountPaise: Number(rb.amount_paise),
      amount: Math.round(Number(rb.amount_paise)) / 100,
      status: 'refunded',
      gatewayRefundId: rb.gateway_refund_id || undefined,
      lastError: rb.last_error || undefined,
      createdAt: sqliteTimestampToIso(rb.created_at) || rb.created_at,
      updatedAt: sqliteTimestampToIso(rb.updated_at) || rb.updated_at
    } });
  }

  type GwRefundShape = { id?: unknown; status?: unknown; notes?: Record<string, unknown> };
  let gw: GwRefundShape | null = null;
  if (rb.gateway_refund_id) {
    gw = await razorpayRequest(`/refunds/${encodeURIComponent(rb.gateway_refund_id)}`, 'GET') as GwRefundShape;
  } else {
    const list = await razorpayRequest(`/payments/${encodeURIComponent(rb.payment_id)}/refunds`, 'GET') as {
      items?: { id?: unknown; status?: unknown; notes?: Record<string, unknown>; amount?: unknown }[];
    };
    gw = (list.items || []).find(
      (item) => item.notes?.razorpayOrderId === rb.razorpay_order_id || Number(item.amount || 0) === Number(rb.amount_paise)
    ) || null;
    if (!gw) {
      gw = await razorpayRequest(
        `/payments/${encodeURIComponent(rb.payment_id)}/refund`,
        'POST',
        {
          amount: Number(rb.amount_paise),
          notes: {
            razorpayOrderId: rb.razorpay_order_id,
            reason: 'Manual admin reconciliation of rollback refund'
          }
        },
        { 'X-Refund-Idempotency': rb.idempotency_key }
      ) as GwRefundShape;
    }
  }
  const gwId = typeof gw?.id === 'string' ? gw.id : '';
  const gwStatus = typeof gw?.status === 'string' ? gw.status.toLowerCase() : '';
  const nextRollbackStatus: RollbackRefundRecord['status'] =
    gwStatus === 'processed' ? 'refunded' : gwStatus === 'failed' ? 'failed' : 'processing';
  const nowIso = new Date().toISOString();

  await database.run(
    `UPDATE payment_rollback_refunds
     SET status = ?, gateway_refund_id = COALESCE(NULLIF(?, ''), gateway_refund_id), last_error = '', updated_at = ?
     WHERE id = ?`,
    nextRollbackStatus,
    gwId,
    nowIso,
    rb.id
  );
  if (nextRollbackStatus === 'refunded' || nextRollbackStatus === 'failed') {
    await database.run(
      `UPDATE payment_intents SET status = ?, updated_at = ? WHERE razorpay_order_id = ?`,
      nextRollbackStatus === 'refunded' ? 'refunded' : 'refund_failed',
      nowIso,
      rb.razorpay_order_id
    );
  }
  await recordAdminActivity(req, 'refund.rollback_reconciled', 'payment_rollback_refund', rb.id, { status: nextRollbackStatus, gwId });

  const updated = (await database.get<{
    id: string; razorpay_order_id: string; payment_id: string; user_id: string;
    amount_paise: number; status: string; gateway_refund_id: string; last_error: string;
    created_at: string; updated_at: string;
  }>('SELECT * FROM payment_rollback_refunds WHERE id = ?', rb.id))!;

  res.json({
    rollbackRefund: {
      id: updated.id,
      razorpayOrderId: updated.razorpay_order_id,
      paymentId: updated.payment_id,
      userId: updated.user_id,
      amountPaise: Number(updated.amount_paise),
      amount: Math.round(Number(updated.amount_paise)) / 100,
      status: updated.status as RollbackRefundRecord['status'],
      gatewayRefundId: updated.gateway_refund_id || undefined,
      lastError: updated.last_error || undefined,
      createdAt: sqliteTimestampToIso(updated.created_at) || updated.created_at,
      updatedAt: sqliteTimestampToIso(updated.updated_at) || updated.updated_at
    }
  });
}));

app.post('/api/admin/refunds/unmatched/:gatewayRefundId/reconcile', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') return fail(403, 'Administrator access is required');
  const gatewayRefundId = req.params.gatewayRefundId.trim();
  const targetRefundId = typeof req.body?.refundId === 'string' ? req.body.refundId.trim() : '';
  const targetOrderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
  const targetReturnId = typeof req.body?.returnId === 'string' && req.body.returnId.trim() ? req.body.returnId.trim() : null;

  const list = await readUnmatchedGatewayRefunds();
  const unmatched = list.find((u) => u.id === gatewayRefundId);
  if (!unmatched) return fail(404, 'Unmatched gateway refund record not found.');
  if (unmatched.reconciledRefundId) {
    return fail(409, `Gateway refund ${gatewayRefundId} was already reconciled to ${unmatched.reconciledRefundId}.`);
  }

  const nowIso = new Date().toISOString();
  const actor = req.user!.name || req.user!.email || 'Administrator';
  let resolvedRefundId = '';

  await database.transaction(async () => {
    if (targetRefundId) {
      const existing = await database.get<RefundRecordDbRow>('SELECT * FROM refund_records WHERE id = ?', targetRefundId);
      if (!existing) return fail(404, 'Target internal refund record not found.');
      const nextStatus: RefundStatus = unmatched.gatewayStatus === 'failed' ? 'failed' : unmatched.gatewayStatus === 'processed' ? 'successful' : 'processing';
      await applyGatewayRefundStatus(existing.id, nextStatus, unmatched.gatewayStatus, gatewayRefundId, actor, nowIso);
      resolvedRefundId = existing.id;
    } else {
      const resolvedOrderId = targetOrderId || unmatched.orderId || '';
      if (!resolvedOrderId) return fail(400, 'Specify the VYORA Order ID or Refund ID to link this external Razorpay refund.');
      const orderRow = await database.get<{ id: string; user_id: string; data_json: string; created_at: string }>(
        'SELECT id, user_id, data_json, created_at FROM orders WHERE id = ?',
        resolvedOrderId
      );
      if (!orderRow) return fail(404, 'Target order not found.');
      const order = hydrateOrder(orderRow.data_json, orderRow.created_at);
      const { committed } = await getCommittedOrderRefundTotals(order.id);
      const remaining = Math.max(0, Math.round((order.total - committed) * 100) / 100);
      if (unmatched.amount > remaining + 0.01) {
        return fail(409, `Gateway refund ₹${unmatched.amount.toLocaleString('en-IN')} exceeds remaining balance ₹${remaining.toLocaleString('en-IN')} on order #${order.id}.`);
      }

      resolvedRefundId = `RFD-${randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()}`;
      const status: RefundStatus = unmatched.gatewayStatus === 'failed' ? 'failed' : unmatched.gatewayStatus === 'processed' ? 'successful' : 'processing';
      await database.run(`
        INSERT INTO refund_records (
          id, order_id, return_id, user_id, method, status, amount, currency,
          payment_id, gateway_refund_id, gateway_status, reference_id,
          idempotency_key, notes, processed_by, created_at, updated_at, completed_at
        ) VALUES (?, ?, ?, ?, 'razorpay', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
        resolvedRefundId,
        order.id,
        targetReturnId,
        orderRow.user_id,
        status,
        unmatched.amount,
        unmatched.currency || 'INR',
        unmatched.paymentId || order.paymentId || '',
        gatewayRefundId,
        unmatched.gatewayStatus || 'processed',
        gatewayRefundId,
        `reconciled-ext-${gatewayRefundId}`,
        `Reconciled external Razorpay refund (${gatewayRefundId})`,
        actor,
        nowIso,
        nowIso,
        status === 'successful' ? nowIso : null
      );
      if (status === 'successful') {
        await syncReturnRefundCompletion(targetReturnId, unmatched.amount, resolvedRefundId, actor, nowIso);
      }
      await syncOrderRefundSummary(order.id, actor, nowIso);
    }
  });

  await upsertUnmatchedGatewayRefund({
    ...unmatched,
    reconciledRefundId: resolvedRefundId,
    reconciledAt: nowIso,
    reconciledBy: actor,
    updatedAt: nowIso
  });
  await recordAdminActivity(req, 'refund.unmatched_reconciled', 'refund', resolvedRefundId, { gatewayRefundId });
  const savedRow = (await database.get<RefundRecordDbRow>(`
    SELECT rr.*, u.name AS customer_name, u.email AS customer_email
    FROM refund_records rr LEFT JOIN users u ON u.id = rr.user_id WHERE rr.id = ?
  `, resolvedRefundId))!;
  res.json({ refund: mapRefundRecordRow(savedRow), unmatchedGatewayRefunds: await readUnmatchedGatewayRefunds() });
}));

// Admin Shipping Management Endpoint
app.get('/api/admin/shipments', ...authenticate(async (req, res) => {
  if (req.user!.role !== 'admin') fail(403, 'Administrator access is required');
  assertStaffPermission(req, 'manage_shipping');
  const rows = await database.all<{
    data_json: string; created_at: string;
    user_name: string | null; user_email: string | null; user_phone: string | null;
  }>(`
    SELECT o.data_json, o.created_at, u.name AS user_name, u.email AS user_email, u.phone AS user_phone
    FROM orders o
    LEFT JOIN users u ON u.id = o.user_id
    ORDER BY o.created_at DESC
  `);

  const shipments = await attachShipmentHistoryToOrders(
    rows.map((row) => hydrateOrder(row.data_json, row.created_at, {
      name: row.user_name,
      email: row.user_email,
      phone: row.user_phone
    }))
  );

  const normalizedStatuses = shipments.map((order) => order.status === 'cancelled' || order.status === 'delivered'
    ? order.status
    : order.shipment?.shipmentStatus || 'pending');
  const countStatus = (statuses: string[]) => normalizedStatuses.filter((status) => statuses.includes(status)).length;
  const stats = {
    totalOrders: shipments.length,
    pendingDispatch: countStatus(['pending', 'packed']),
    inTransit: countStatus(['dispatched', 'shipped', 'in_transit']),
    outForDelivery: countStatus(['out_for_delivery']),
    delivered: countStatus(['delivered']),
    failed: countStatus(['failed']),
    cancelled: countStatus(['cancelled'])
  };

  res.json({ shipments, stats });
}));

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

app.use((error: ApiError, _req: Request, res: Response, _next: NextFunction) => {
  const status = error.status || 500;
  if (status >= 500) console.error(error);
  res.status(status).json({
    error: status >= 500 && !error.expose ? 'A server error occurred' : error.message
  });
});

const bootstrapRenderDemoAndAdmin = async (): Promise<void> => {
  if (testDatabaseMode) return;
  if (isProductionEnv && (isPostgres || !demoModeEnabled)) {
    console.info(
      '[startup] Automatic admin bootstrap and demo seeding are disabled in production. Use db:admin:ensure, make-admin.mjs, or first-run Super Admin setup.'
    );
    return;
  }

  const initialAdminPassword = environmentValue('ADMIN_INITIAL_PASSWORD') || environmentValue('ADMIN_PASSWORD');
  if (configuredAdminEmail && initialAdminPassword) {
    const activeAdmins = await countConfiguredAdmins();
    if (activeAdmins === 0) {
      const existingUser = await database.get<{ id: string }>(
        `SELECT id FROM users WHERE ${eqNoCase('email')}`,
        configuredAdminEmail
      );
      if (existingUser && isProductionEnv) {
        console.info(
          `[startup] Refusing to modify existing user ${configuredAdminEmail} during automatic production admin bootstrap. Use db:admin:ensure, make-admin.mjs, or first-run Super Admin setup.`
        );
        return;
      }
      const nowIso = new Date().toISOString();
      const permissionsJson = JSON.stringify(rolePermissionDefaults.super_admin);
      const hash = await passwordHash(initialAdminPassword);
      const adminName = environmentValue('ADMIN_NAME') || 'Sakshi Patil';

      await database.transaction(async (tx) => {
        if (existingUser) {
          await tx.run(
            `UPDATE users
             SET role = 'admin',
                 staff_role = 'super_admin',
                 permissions_json = ?,
                 password_hash = ?,
                 is_active = 1,
                 updated_at = ?
             WHERE id = ?`,
            permissionsJson,
            hash,
            nowIso,
            existingUser.id
          );
        } else {
          await tx.run(
            `INSERT INTO users (
              id, name, email, phone, password_hash, role, staff_role, permissions_json,
              club_tier, addresses_json, is_active, created_at, updated_at
            ) VALUES (?, ?, ?, '', ?, 'admin', 'super_admin', ?, 'Platinum', '[]', 1, ?, ?)`,
            randomUUID(),
            adminName,
            configuredAdminEmail,
            hash,
            permissionsJson,
            nowIso,
            nowIso
          );
        }
      });
      console.info(`[startup] Initialized Super Admin account for ${configuredAdminEmail}`);
    }
  }

  if (demoModeEnabled && environmentValue('VYORA_AUTO_SEED_DEMO') === '1') {
    const orderRow = await database.get<{ count: number | string }>('SELECT COUNT(*) AS count FROM orders');
    const customerRow = await database.get<{ count: number | string }>(
      "SELECT COUNT(*) AS count FROM users WHERE role = 'customer'"
    );
    const existingOrders = Number(orderRow?.count ?? 0);
    const existingCustomers = Number(customerRow?.count ?? 0);
    if (existingOrders === 0 && existingCustomers === 0) {
      console.info('[startup] Empty database detected with VYORA_DEMO_MODE=1 and VYORA_AUTO_SEED_DEMO=1; seeding demo dataset...');
      await seedDemoDatabase({
        db: database,
        dialect: isPostgres ? 'postgres' : 'sqlite',
        targetDescription: isPostgres ? 'postgresql (DATABASE_URL)' : `sqlite (${databasePath})`,
        readEnv: environmentValue,
        singleAdminMode: true,
        usesLegacyCms: usesLegacyCmsSettingsSchema
      });
    }
  }
};

let startServerPromise: Promise<void> | null = null;
let shutdownHandlersRegistered = false;

async function startServer(): Promise<void> {
  if (startServerPromise) return startServerPromise;
  startServerPromise = (async () => {
    let shuttingDown = false;
    let httpServer: ReturnType<typeof createServer> | null = null;
    let viteServer: { close: () => Promise<void> } | null = null;

    const shutdown = () => {
      if (shuttingDown) return;
      shuttingDown = true;
      const forceExitTimer = setTimeout(() => {
        process.exit(0);
      }, SHUTDOWN_FORCE_EXIT_TIMEOUT_MS);
      forceExitTimer.unref();

      const closeHttp = httpServer
        ? new Promise<void>((resolve) => {
            httpServer!.close(() => resolve());
            httpServer!.closeIdleConnections?.();
            httpServer!.closeAllConnections?.();
          })
        : Promise.resolve();

      Promise.allSettled([
        closeHttp,
        stopNotificationRetryWorker(),
        viteServer ? viteServer.close() : Promise.resolve()
      ])
        .then(() => database.close())
        .catch((closeError) => {
          console.error('[shutdown] Failed to close database cleanly:', closeError);
        })
        .finally(() => {
          clearTimeout(forceExitTimer);
          process.exit(0);
        });
    };

    if (!shutdownHandlersRegistered) {
      shutdownHandlersRegistered = true;
      process.once('SIGINT', shutdown);
      process.once('SIGTERM', shutdown);
    }

    await initializeDatabase();
    if (shuttingDown) return;
    if (testDatabaseMode) {
      await seedDemoAdmin();
    } else {
      await bootstrapRenderDemoAndAdmin();
    }
    if (shuttingDown) return;

    httpServer = createServer(app);

    if (process.env.NODE_ENV !== 'production') {
      if (process.env.CONTROL_PLANE_PORT && !process.env.DISABLE_HMR) {
        process.env.DISABLE_HMR = 'true';
      }
      const disableHmr = process.env.DISABLE_HMR === 'true';
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: disableHmr ? false : { server: httpServer },
          ...(disableHmr ? { ws: false } : {})
        },
        appType: 'spa'
      });
      viteServer = vite;
      app.use(vite.middlewares);
    } else {
      const customDistDir =
        (process.env.VYORA_DEMO_MODE === '1' || process.env.VYORA_TEST_MODE === '1') &&
        process.env.VYORA_DIST_DIR
          ? resolve(process.env.VYORA_DIST_DIR)
          : '';
      const distPath = customDistDir || join(serverDirectory, 'dist');
      const indexHtmlPath = join(distPath, 'index.html');
      if (existsSync(indexHtmlPath)) {
        app.use(express.static(distPath, {
          index: false,
          maxAge: '7d',
          setHeaders: (res, filePath) => {
            if (filePath.endsWith('.html')) {
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            }
          }
        }));
        app.get('*', (_req, res) => {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.sendFile(indexHtmlPath);
        });
      } else {
        app.get('*', (_req, res) => {
          res.status(404).json({ error: 'Frontend bundle is not built on this API server.' });
        });
      }
    }

    if (!isProductionEnv) {
      await database.run('DELETE FROM sessions WHERE expires_at <= ?', Date.now());
    }
    if (shuttingDown) return;

    const listenWithRetry = (attempt = 0): Promise<void> =>
      new Promise((resolve, reject) => {
        if (shuttingDown || !httpServer) {
          resolve();
          return;
        }
        const serverRef = httpServer;
        const onError = (err: NodeJS.ErrnoException) => {
          serverRef.off('listening', onListening);
          if (err.code === 'EADDRINUSE' && attempt < 15 && !shuttingDown) {
            setTimeout(() => {
              listenWithRetry(attempt + 1).then(resolve, reject);
            }, 300);
            return;
          }
          reject(err);
        };
        const onListening = () => {
          serverRef.off('error', onError);
          console.log(`VYORA listening on http://0.0.0.0:${port}`);
          resolve();
        };
        serverRef.once('error', onError);
        serverRef.once('listening', onListening);
        serverRef.listen(port, '0.0.0.0');
      });

    await listenWithRetry();
    if (shuttingDown) return;
    startNotificationRetryWorker();
  })();
  return startServerPromise;
}

if (!(testDatabaseMode && environmentValue('VYORA_IMPORT_HELPERS') === '1')) {
  startServer().catch((error) => {
    console.error('Failed to start VYORA server:', error);
    process.exit(1);
  });
}
