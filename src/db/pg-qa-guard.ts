import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import type { DbClient, DbExecutor } from './types';

export const PG_QA_REQUIRED_CONFIRMATION = 'DISPOSABLE_QA_ONLY' as const;
export const DISPOSABLE_QA_DB_PREFIX = 'vyora_qa_' as const;

export const CONFLICTING_PROD_DB_ENV_KEYS = [
  'PROD_DATABASE_URL',
  'PRODUCTION_DATABASE_URL',
  'NEON_DATABASE_URL',
  'NEON_API_KEY',
  'RENDER_DATABASE_URL',
  'VYORA_PROD_DATABASE_URL',
  'VYORA_RECOVERY_DATABASE_URL',
  'RECOVERY_DATABASE_URL'
] as const;

const FORBIDDEN_HOST_SUFFIXES = [
  '.neon.tech',
  'neon.tech',
  '.onrender.com',
  'onrender.com',
  '.render.com',
  'render.com',
  '.supabase.co',
  '.supabase.com',
  '.rds.amazonaws.com',
  '.railway.app',
  '.rlwy.net',
  '.elephantsql.com',
  '.cockroachlabs.cloud',
  '.aivencloud.com',
  '.fly.dev',
  '.heroku.com',
  '.database.azure.com',
  '.ondigitalocean.com'
] as const;

const FORBIDDEN_IDENTIFIER_TOKENS = new Set([
  'main',
  'prod',
  'production',
  'live',
  'primary',
  'recovery',
  'backup',
  'stage3',
  'pre-stage3',
  'neon',
  'neondb',
  'neondb_owner',
  'render',
  'vyora-db',
  'polished-queen-21260438',
  'br-damp-sky-befun63v'
]);

const FORBIDDEN_DATABASE_NAMES = new Set([
  'neondb',
  'postgres',
  'template0',
  'template1',
  'vyora',
  'vyora_db',
  'vyora_prod',
  'vyora_production',
  'vyora_recovery',
  'vyora_live'
]);

const FORBIDDEN_USERNAMES = new Set([
  'neondb_owner',
  'prod',
  'production',
  'vyora_prod',
  'vyora_live',
  'vyora_recovery'
]);

const DISPOSABLE_QA_DB_NAME_PATTERN = /^vyora_qa_[a-z0-9_]{1,48}$/;
const LOOPBACK_HOSTNAMES = new Set(['127.0.0.1', 'localhost', '::1']);

export interface EnvValidationSummary {
  testPostgresEnabled: true;
  disposableConfirm: typeof PG_QA_REQUIRED_CONFIRMATION;
  nodeEnv: 'test';
  razorpayMode: 'test';
}

export interface ValidatedDisposableQaTarget {
  host: string;
  port: number;
  databaseName: string;
  usernameProvided: boolean;
  sslMode: string;
  disposableConfirmation: typeof PG_QA_REQUIRED_CONFIRMATION;
}

export interface VerifiedPg16ServerIdentity {
  databaseName: string;
  currentUser: string;
  serverAddr: string;
  serverPort: number;
  versionNum: number;
  versionText: string;
}

const readEnvKey = (
  env: Record<string, string | undefined>,
  key: string
): string => (env[key] ?? '').trim();

export const normalizePgHostname = (host: string | null | undefined): string =>
  (host || '')
    .trim()
    .toLowerCase()
    .replace(/^\[/, '')
    .replace(/\]$/, '')
    .replace(/\.+$/, '');

export const isLoopbackIpAddress = (address: string | null | undefined): boolean => {
  if (!address) return false;
  const bare = address.split('/')[0].trim().toLowerCase();
  if (!bare) return false;
  if (bare === '::1') return true;
  if (bare.startsWith('::ffff:')) {
    return isLoopbackIpAddress(bare.slice('::ffff:'.length));
  }
  if (isIP(bare) === 4) {
    const octets = bare.split('.').map(Number);
    return octets.length === 4 && octets[0] === 127;
  }
  return false;
};

const parseBareIpv4Octets = (address: string | null | undefined): number[] | null => {
  if (!address) return null;
  let bare = address.split('/')[0].trim().toLowerCase();
  if (bare.startsWith('::ffff:')) {
    bare = bare.slice('::ffff:'.length);
  }
  if (isIP(bare) !== 4) return null;
  const octets = bare.split('.').map(Number);
  return octets.length === 4 ? octets : null;
};

const isPrivateContainerOctets = (octets: readonly number[]): boolean => {
  const [a, b] = octets;
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
};

const sharesPrivateContainerSubnet = (
  serverAddr: string | null | undefined,
  clientAddr: string | null | undefined
): boolean => {
  const serverOctets = parseBareIpv4Octets(serverAddr);
  const clientOctets = parseBareIpv4Octets(clientAddr);
  if (!serverOctets || !clientOctets) return false;
  if (!isPrivateContainerOctets(serverOctets) || !isPrivateContainerOctets(clientOctets)) {
    return false;
  }
  if (serverOctets[0] !== clientOctets[0] || serverOctets[1] !== clientOctets[1]) {
    return false;
  }
  if (serverOctets[0] === 192 && serverOctets[1] === 168) {
    return serverOctets[2] === clientOctets[2];
  }
  return true;
};

export const redactPgSecrets = (
  input: unknown,
  extraSecrets: readonly (string | undefined | null)[] = []
): string => {
  let text = input instanceof Error ? input.message : String(input ?? '');
  for (const secret of extraSecrets) {
    if (typeof secret === 'string' && secret.trim().length >= 4) {
      text = text.split(secret.trim()).join('***');
    }
  }
  return text
    .replace(/(postgres(?:ql)?:\/\/)([^\s@]+@)/gi, '$1***@')
    .replace(/(postgres(?:ql)?:\/\/)([^\s"']+)/gi, '$1***')
    .replace(
      /([?&](?:password|pass|pwd|sslpassword|token|secret|api_key|apikey|access_token|options)=)[^&\s"']+/gi,
      '$1***'
    )
    .replace(/(Bearer\s+)\S+/gi, '$1***');
};

const containsForbiddenIdentifierToken = (value: string): string | null => {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return null;
  if (normalized.includes('polished-queen-21260438')) return 'polished-queen-21260438';
  if (normalized.includes('br-damp-sky-befun63v')) return 'br-damp-sky-befun63v';
  if (normalized.includes('pre-stage3')) return 'pre-stage3';
  if (normalized.includes('vyora-db')) return 'vyora-db';
  if (normalized.includes('neondb_owner')) return 'neondb_owner';
  const parts = normalized.split(/[^a-z0-9]+/).filter(Boolean);
  for (const part of parts) {
    if (FORBIDDEN_IDENTIFIER_TOKENS.has(part)) {
      return part;
    }
  }
  return null;
};

export const isDisposableQaDatabaseName = (dbName: string): boolean => {
  const trimmed = dbName.trim();
  if (!trimmed || FORBIDDEN_DATABASE_NAMES.has(trimmed.toLowerCase())) {
    return false;
  }
  if (!DISPOSABLE_QA_DB_NAME_PATTERN.test(trimmed)) {
    return false;
  }
  return containsForbiddenIdentifierToken(trimmed) === null;
};

export const assertDisposableQaPostgresEnv = (
  env: Record<string, string | undefined> = process.env
): EnvValidationSummary => {
  if (readEnvKey(env, 'VYORA_TEST_POSTGRES') !== '1') {
    throw new Error(
      'PostgreSQL 16 QA tests require VYORA_TEST_POSTGRES=1. Refusing to connect without explicit PG QA opt-in.'
    );
  }
  if (readEnvKey(env, 'VYORA_DISPOSABLE_PG_CONFIRM') !== PG_QA_REQUIRED_CONFIRMATION) {
    throw new Error(
      `PostgreSQL 16 QA tests require VYORA_DISPOSABLE_PG_CONFIRM=${PG_QA_REQUIRED_CONFIRMATION}.`
    );
  }
  if (readEnvKey(env, 'NODE_ENV') !== 'test') {
    throw new Error(
      'PostgreSQL 16 QA tests require NODE_ENV=test.'
    );
  }
  if (readEnvKey(env, 'RAZORPAY_MODE') !== 'test') {
    throw new Error(
      'PostgreSQL 16 QA tests require RAZORPAY_MODE=test.'
    );
  }
  if (readEnvKey(env, 'VYORA_DEMO_MODE') === '1') {
    throw new Error(
      'PostgreSQL 16 QA tests refuse to run when VYORA_DEMO_MODE=1 is set.'
    );
  }
  if (readEnvKey(env, 'VYORA_TEST_MODE') === '1') {
    throw new Error(
      'VYORA_TEST_MODE=1 is reserved for isolated SQLite tests and cannot be combined with PostgreSQL 16 QA runs.'
    );
  }
  for (const key of CONFLICTING_PROD_DB_ENV_KEYS) {
    if (readEnvKey(env, key)) {
      throw new Error(
        `Conflicting production/recovery environment variable "${key}" is set. Refusing to run PostgreSQL 16 QA tests.`
      );
    }
  }

  return {
    testPostgresEnabled: true,
    disposableConfirm: PG_QA_REQUIRED_CONFIRMATION,
    nodeEnv: 'test',
    razorpayMode: 'test'
  };
};

export const assertDisposableQaPostgresUrl = (
  connectionString: string,
  env: Record<string, string | undefined> = process.env
): ValidatedDisposableQaTarget => {
  assertDisposableQaPostgresEnv(env);

  const trimmed = (connectionString || '').trim();
  if (!trimmed) {
    throw new Error(
      'DATABASE_URL is missing. Set a loopback disposable QA PostgreSQL 16 URI (for example targeting 127.0.0.1 and a vyora_qa_* database).'
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch (err) {
    throw new Error(
      `DATABASE_URL is not a valid PostgreSQL connection URI (${redactPgSecrets(err, [trimmed])}).`
    );
  }

  let decodedPassword = '';
  try {
    decodedPassword = parsed.password ? decodeURIComponent(parsed.password) : '';
  } catch {
    decodedPassword = parsed.password || '';
  }
  const secretList = [trimmed, parsed.password, decodedPassword];

  try {
    if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
      throw new Error(
        `DATABASE_URL must use postgres:// or postgresql:// (received "${parsed.protocol}").`
      );
    }

    const host = normalizePgHostname(parsed.hostname);
    if (!host) {
      throw new Error('DATABASE_URL is missing a target hostname.');
    }

    for (const suffix of FORBIDDEN_HOST_SUFFIXES) {
      if (host === suffix.replace(/^\./, '') || host.endsWith(suffix) || host.includes(suffix)) {
        throw new Error(
          `Refusing managed/cloud PostgreSQL host "${host}" in QA mode.`
        );
      }
    }

    const hostForbiddenToken = containsForbiddenIdentifierToken(host);
    if (hostForbiddenToken) {
      throw new Error(
        `Refusing PostgreSQL host "${host}" containing blocked identifier "${hostForbiddenToken}".`
      );
    }

    if (!LOOPBACK_HOSTNAMES.has(host)) {
      throw new Error(
        `PostgreSQL 16 QA mode requires a loopback-only hostname (127.0.0.1, localhost, or ::1); received "${host}".`
      );
    }

    const expectedHost = normalizePgHostname(readEnvKey(env, 'VYORA_TEST_PG_HOST'));
    if (expectedHost && host !== expectedHost) {
      throw new Error(
        `DATABASE_URL host "${host}" does not match VYORA_TEST_PG_HOST "${expectedHost}".`
      );
    }

    const port = parsed.port ? Number(parsed.port) : 5432;
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error(`Invalid PostgreSQL port in DATABASE_URL: "${parsed.port}".`);
    }
    const expectedPortRaw = readEnvKey(env, 'VYORA_TEST_PG_PORT');
    if (expectedPortRaw && String(port) !== expectedPortRaw) {
      throw new Error(
        `DATABASE_URL port ${port} does not match VYORA_TEST_PG_PORT ${expectedPortRaw}.`
      );
    }

    // Prevent libpq/pg query-parameter smuggling (e.g. ?host=remote or ?options=endpoint=ep-...)
    for (const [rawKey, rawVal] of parsed.searchParams.entries()) {
      const keyLower = rawKey.trim().toLowerCase();
      const valLower = rawVal.trim().toLowerCase();
      if (keyLower === 'host' || keyLower === 'hostaddr') {
        const paramHost = normalizePgHostname(rawVal);
        if (!LOOPBACK_HOSTNAMES.has(paramHost)) {
          throw new Error(
            `Refusing non-loopback "${rawKey}" connection parameter in DATABASE_URL.`
          );
        }
      }
      if (keyLower === 'options') {
        const optionsToken = containsForbiddenIdentifierToken(valLower);
        if (optionsToken || valLower.includes('endpoint=') || valLower.includes('ep-')) {
          throw new Error(
            'Refusing PostgreSQL connection options referencing external/Neon endpoints.'
          );
        }
      }
    }

    let rawDbName = '';
    try {
      rawDbName = decodeURIComponent(parsed.pathname.replace(/^\/+/, '').trim());
    } catch {
      rawDbName = parsed.pathname.replace(/^\/+/, '').trim();
    }

    if (!rawDbName || rawDbName.includes('/') || /\s/.test(rawDbName)) {
      throw new Error(
        'DATABASE_URL must target a single disposable database name starting with "vyora_qa_".'
      );
    }

    if (FORBIDDEN_DATABASE_NAMES.has(rawDbName.toLowerCase())) {
      throw new Error(
        `Refusing protected or non-disposable database name "${rawDbName}".`
      );
    }

    const dbForbiddenToken = containsForbiddenIdentifierToken(rawDbName);
    if (dbForbiddenToken) {
      throw new Error(
        `Refusing database name "${rawDbName}" containing blocked identifier "${dbForbiddenToken}".`
      );
    }

    if (!isDisposableQaDatabaseName(rawDbName)) {
      throw new Error(
        `DATABASE_URL database "${rawDbName}" must be named "${DISPOSABLE_QA_DB_PREFIX}<suffix>" (lowercase alphanumeric/underscore).`
      );
    }

    const expectedDb = readEnvKey(env, 'VYORA_TEST_PG_DB');
    if (expectedDb && rawDbName !== expectedDb) {
      throw new Error(
        `DATABASE_URL database "${rawDbName}" does not match VYORA_TEST_PG_DB "${expectedDb}".`
      );
    }

    let username = '';
    try {
      username = decodeURIComponent(parsed.username || '').trim().toLowerCase();
    } catch {
      username = (parsed.username || '').trim().toLowerCase();
    }

    if (username) {
      if (FORBIDDEN_USERNAMES.has(username)) {
        throw new Error(
          `Refusing protected/production database role "${username}".`
        );
      }
      const userToken = containsForbiddenIdentifierToken(username);
      if (userToken) {
        throw new Error(
          `Refusing database role containing blocked identifier "${userToken}".`
        );
      }
    }

    const sslMode =
      readEnvKey(env, 'DATABASE_SSL_MODE') ||
      readEnvKey(env, 'PGSSLMODE') ||
      (parsed.searchParams.get('sslmode') || '').trim().toLowerCase() ||
      'disable';

    return {
      host,
      port,
      databaseName: rawDbName,
      usernameProvided: Boolean(username),
      sslMode,
      disposableConfirmation: PG_QA_REQUIRED_CONFIRMATION
    };
  } catch (error) {
    throw new Error(redactPgSecrets(error, secretList));
  }
};

export const assertLoopbackDnsResolution = async (host: string): Promise<void> => {
  const normalized = normalizePgHostname(host);
  if (!LOOPBACK_HOSTNAMES.has(normalized)) {
    throw new Error(`Refusing DNS lookup for non-loopback PostgreSQL host "${normalized}".`);
  }
  if (isIP(normalized)) {
    if (!isLoopbackIpAddress(normalized)) {
      throw new Error(`Refusing non-loopback PostgreSQL IP "${normalized}".`);
    }
    return;
  }

  const records = await lookup(normalized, { all: true });
  if (records.length === 0) {
    throw new Error(`Loopback DNS resolution returned no addresses for "${normalized}".`);
  }
  for (const record of records) {
    if (!isLoopbackIpAddress(record.address)) {
      throw new Error(
        `Hostname "${normalized}" resolved to non-loopback address "${record.address}". Refusing PostgreSQL connection.`
      );
    }
  }
};

export const assertDisposablePg16ServerIdentity = async (
  db: DbExecutor,
  expectedTarget: ValidatedDisposableQaTarget,
  env: Record<string, string | undefined> = process.env
): Promise<VerifiedPg16ServerIdentity> => {
  assertDisposableQaPostgresEnv(env);

  if (db.dialect !== 'postgres') {
    throw new Error(
      `Expected a PostgreSQL DbClient for PG16 identity verification (received "${db.dialect}").`
    );
  }

  const row = await db.get<{
    db_name: string | null;
    db_user: string | null;
    server_addr: string | null;
    client_addr: string | null;
    server_port: number | string | null;
    version_num: number | string | null;
    version_text: string | null;
  }>(
    `SELECT
       current_database() AS db_name,
       current_user AS db_user,
       host(inet_server_addr()) AS server_addr,
       host(inet_client_addr()) AS client_addr,
       inet_server_port() AS server_port,
       current_setting('server_version_num')::int AS version_num,
       version() AS version_text`
  );

  if (!row) {
    throw new Error('Failed to query PostgreSQL server identity.');
  }

  const dbName = String(row.db_name ?? '').trim();
  const dbUser = String(row.db_user ?? '').trim();
  const serverAddr = String(row.server_addr ?? '').trim();
  const clientAddr = String(row.client_addr ?? '').trim();
  const serverPort = Number(row.server_port ?? 0);
  const versionNum = Number(row.version_num ?? 0);
  const versionText = String(row.version_text ?? '').trim();

  if (!dbName || dbName !== expectedTarget.databaseName || !isDisposableQaDatabaseName(dbName)) {
    throw new Error(
      `Server current_database() mismatch: expected disposable QA database "${expectedTarget.databaseName}", received "${dbName || '(empty)'}".`
    );
  }

  const userLower = dbUser.toLowerCase();
  if (!dbUser || FORBIDDEN_USERNAMES.has(userLower) || containsForbiddenIdentifierToken(userLower)) {
    throw new Error(
      `Refusing PostgreSQL server role "${dbUser || '(empty)'}" for disposable QA tests.`
    );
  }

  const neonSettingRow = await db.get<{ cnt: number | string }>(
    `SELECT COUNT(*)::int AS cnt FROM pg_settings WHERE name LIKE 'neon.%'`
  );
  if (Number(neonSettingRow?.cnt ?? 0) > 0) {
    throw new Error(
      'Detected Neon PostgreSQL runtime settings (pg_settings neon.*). Refusing QA test execution.'
    );
  }

  const allowDockerBridge = readEnvKey(env, 'VYORA_TEST_PG_ALLOW_DOCKER_BRIDGE') === '1';
  const serverAddrIsLoopback = isLoopbackIpAddress(serverAddr);
  const serverAddrIsAllowedBridge =
    allowDockerBridge && sharesPrivateContainerSubnet(serverAddr, clientAddr);

  if (!serverAddr || (!serverAddrIsLoopback && !serverAddrIsAllowedBridge)) {
    throw new Error(
      `PostgreSQL server inet_server_addr() "${serverAddr || '(null)'}" (client "${clientAddr || '(null)'}") is not a verified loopback or same-subnet container bridge address. Aborting before any schema or data operation.`
    );
  }

  if (
    !Number.isInteger(versionNum) ||
    versionNum < 160000 ||
    versionNum >= 170000 ||
    !/^PostgreSQL 16\./i.test(versionText)
  ) {
    throw new Error(
      `PostgreSQL 16 is required (version_num 160000..169999); connected server reported version_num=${versionNum} ("${versionText.split(',')[0]}").`
    );
  }

  return {
    databaseName: dbName,
    currentUser: dbUser,
    serverAddr,
    serverPort,
    versionNum,
    versionText
  };
};

export const resetDisposableQaPublicSchema = async (
  db: DbClient,
  expectedTarget: ValidatedDisposableQaTarget,
  env: Record<string, string | undefined> = process.env
): Promise<VerifiedPg16ServerIdentity> => {
  const identity = await assertDisposablePg16ServerIdentity(db, expectedTarget, env);
  await db.exec('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
  return identity;
};
