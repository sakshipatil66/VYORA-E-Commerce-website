import assert from 'node:assert/strict';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { tsImport } from 'tsx/esm/api';

const projectRoot = resolve(import.meta.dirname, '..');

const pgGuardMod = await tsImport('../src/db/pg-qa-guard.ts', import.meta.url);
const pgAdapterMod = await tsImport('../src/db/postgres-adapter.ts', import.meta.url);
const pgSchemaMod = await tsImport('../src/db/schema-postgres.ts', import.meta.url);

const {
  CONFLICTING_PROD_DB_ENV_KEYS,
  PG_QA_REQUIRED_CONFIRMATION,
  assertDisposablePg16ServerIdentity,
  assertDisposableQaPostgresEnv,
  assertDisposableQaPostgresUrl,
  assertLoopbackDnsResolution,
  isDisposableQaDatabaseName,
  isLoopbackIpAddress,
  redactPgSecrets,
  resetDisposableQaPublicSchema
} = pgGuardMod;

const { createPostgresAdapter } = pgAdapterMod;

const {
  POSTGRES_SCHEMA_MIGRATIONS,
  VYORA_CORE_TABLES,
  VYORA_EXPECTED_INDEXES,
  computeMigrationChecksum,
  ensurePostgresSchema,
  verifyPostgresSchema
} = pgSchemaMod;

const VALID_QA_ENV = Object.freeze({
  VYORA_TEST_POSTGRES: '1',
  VYORA_DISPOSABLE_PG_CONFIRM: PG_QA_REQUIRED_CONFIRMATION,
  NODE_ENV: 'test',
  RAZORPAY_MODE: 'test',
  DATABASE_SSL_MODE: 'disable'
});

const buildValidQaUri = (host = '127.0.0.1:54329', db = 'vyora_qa_disposable', pass = 'LocalQaSecret!99') =>
  `postgresql://vyora_pg16_qa:${pass}@${host}/${db}?sslmode=disable`;

// Canonical PostgreSQL SQL queries mirrored verbatim from server.ts and verified by source-parity checks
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

// -----------------------------------------------------------------------------
// GROUP 1: [Unit / Safety Guard] — Runs independently without any database
// -----------------------------------------------------------------------------

test('[Unit / Safety Guard] accepts valid loopback disposable QA configurations without exposing secrets', () => {
  const secretPass = 'QaOnlyTopSecret!2026';
  for (const host of ['127.0.0.1:54329', 'localhost:5432', '[::1]:54329']) {
    const uri = buildValidQaUri(host, 'vyora_qa_pg16_test', secretPass);
    const target = assertDisposableQaPostgresUrl(uri, VALID_QA_ENV);
    assert.equal(target.databaseName, 'vyora_qa_pg16_test');
    assert.equal(target.disposableConfirmation, PG_QA_REQUIRED_CONFIRMATION);
    assert.equal(target.usernameProvided, true);
    assert.equal(JSON.stringify(target).includes(secretPass), false);
    assert.equal(JSON.stringify(target).includes('postgresql://'), false);
  }

  assert.equal(isDisposableQaDatabaseName('vyora_qa_disposable'), true);
  assert.equal(isDisposableQaDatabaseName('vyora_qa_pg16_01'), true);
  assert.equal(isDisposableQaDatabaseName('neondb'), false);
  assert.equal(isDisposableQaDatabaseName('vyora_qa_prod'), false);
  assert.equal(isLoopbackIpAddress('127.0.0.1/32'), true);
  assert.equal(isLoopbackIpAddress('::1/128'), true);
  assert.equal(isLoopbackIpAddress('::ffff:127.0.0.1'), true);
  assert.equal(isLoopbackIpAddress('10.0.0.5'), false);
  assert.equal(isLoopbackIpAddress('34.120.0.1'), false);
});

test('[Unit / Safety Guard] rejects missing opt-in flags, non-test modes, live Razorpay, and conflicting prod env vars', () => {
  const validUri = buildValidQaUri();

  assert.throws(
    () => assertDisposableQaPostgresUrl(validUri, { ...VALID_QA_ENV, VYORA_TEST_POSTGRES: '0' }),
    /VYORA_TEST_POSTGRES=1/
  );
  assert.throws(
    () => assertDisposableQaPostgresUrl(validUri, { ...VALID_QA_ENV, VYORA_TEST_POSTGRES: undefined }),
    /VYORA_TEST_POSTGRES=1/
  );
  assert.throws(
    () => assertDisposableQaPostgresUrl(validUri, { ...VALID_QA_ENV, VYORA_DISPOSABLE_PG_CONFIRM: 'YES' }),
    /VYORA_DISPOSABLE_PG_CONFIRM=DISPOSABLE_QA_ONLY/
  );
  assert.throws(
    () => assertDisposableQaPostgresUrl(validUri, { ...VALID_QA_ENV, NODE_ENV: 'production' }),
    /NODE_ENV=test/
  );
  assert.throws(
    () => assertDisposableQaPostgresUrl(validUri, { ...VALID_QA_ENV, NODE_ENV: 'development' }),
    /NODE_ENV=test/
  );
  assert.throws(
    () => assertDisposableQaPostgresUrl(validUri, { ...VALID_QA_ENV, RAZORPAY_MODE: 'live' }),
    /RAZORPAY_MODE=test/
  );
  assert.throws(
    () => assertDisposableQaPostgresUrl(validUri, { ...VALID_QA_ENV, RAZORPAY_MODE: '' }),
    /RAZORPAY_MODE=test/
  );
  assert.throws(
    () => assertDisposableQaPostgresUrl(validUri, { ...VALID_QA_ENV, VYORA_DEMO_MODE: '1' }),
    /VYORA_DEMO_MODE=1/
  );
  assert.throws(
    () => assertDisposableQaPostgresUrl(validUri, { ...VALID_QA_ENV, VYORA_TEST_MODE: '1' }),
    /VYORA_TEST_MODE=1/
  );

  for (const prodKey of CONFLICTING_PROD_DB_ENV_KEYS) {
    assert.throws(
      () => assertDisposableQaPostgresEnv({ ...VALID_QA_ENV, [prodKey]: 'configured-value' }),
      new RegExp(prodKey)
    );
  }
});

test('[Unit / Safety Guard] rejects Neon, Render, remote hosts, recovery IDs, protected DBs, smuggling params, and redacts secrets', () => {
  const secretPass = 'SuperSensitivePgPass987!';
  const invalidTargets = [
    '',
    'not-a-valid-uri',
    `sqlite://127.0.0.1/vyora_qa_disposable`,
    `postgresql://vyora_pg16_qa:${secretPass}@ep-damp-unit.us-east-2.aws.neon.tech/vyora_qa_disposable?sslmode=require`,
    `postgresql://vyora_pg16_qa:${secretPass}@ep-damp-unit-pooler.us-east-2.aws.neon.tech/vyora_qa_disposable?sslmode=require`,
    `postgresql://vyora_pg16_qa:${secretPass}@dpg-abc123.oregon-postgres.render.com/vyora_qa_disposable`,
    `postgresql://vyora_pg16_qa:${secretPass}@vyora-api.onrender.com/vyora_qa_disposable`,
    `postgresql://vyora_pg16_qa:${secretPass}@192.168.1.25:5432/vyora_qa_disposable`,
    `postgresql://vyora_pg16_qa:${secretPass}@0.0.0.0:5432/vyora_qa_disposable`,
    `postgresql://vyora_pg16_qa:${secretPass}@prod-pg.internal:5432/vyora_qa_disposable`,
    `postgresql://vyora_pg16_qa:${secretPass}@br-damp-sky-befun63v.local:5432/vyora_qa_disposable`,
    `postgresql://vyora_pg16_qa:${secretPass}@polished-queen-21260438.local:5432/vyora_qa_disposable`,
    `postgresql://vyora_pg16_qa:${secretPass}@127.0.0.1:54329/neondb`,
    `postgresql://vyora_pg16_qa:${secretPass}@127.0.0.1:54329/postgres`,
    `postgresql://vyora_pg16_qa:${secretPass}@127.0.0.1:54329/vyora_db`,
    `postgresql://vyora_pg16_qa:${secretPass}@127.0.0.1:54329/vyora_qa_production`,
    `postgresql://vyora_pg16_qa:${secretPass}@127.0.0.1:54329/plain_qa_db`,
    `postgresql://neondb_owner:${secretPass}@127.0.0.1:54329/vyora_qa_disposable`,
    `postgresql://vyora_pg16_qa:${secretPass}@127.0.0.1:54329/vyora_qa_disposable?host=ep-remote.neon.tech`,
    `postgresql://vyora_pg16_qa:${secretPass}@127.0.0.1:54329/vyora_qa_disposable?options=endpoint%3Dep-remote-123`
  ];

  for (const candidate of invalidTargets) {
    let caught = null;
    try {
      assertDisposableQaPostgresUrl(candidate, VALID_QA_ENV);
    } catch (err) {
      caught = err;
    }
    assert.ok(caught instanceof Error, `Expected guard rejection for candidate`);
    assert.equal(
      caught.message.includes(secretPass),
      false,
      'Guard error message must never leak passwords'
    );
    assert.equal(
      caught.message.includes('postgresql://vyora_pg16_qa'),
      false,
      'Guard error message must never leak userinfo/URI credentials'
    );
  }

  assert.throws(
    () =>
      assertDisposableQaPostgresUrl(buildValidQaUri('127.0.0.1:54329', 'vyora_qa_a'), {
        ...VALID_QA_ENV,
        VYORA_TEST_PG_DB: 'vyora_qa_b'
      }),
    /does not match VYORA_TEST_PG_DB/
  );

  const redacted = redactPgSecrets(
    `Connection failed: postgresql://neondb_owner:${secretPass}@ep-x.neon.tech/neondb?password=${secretPass}`,
    [secretPass]
  );
  assert.equal(redacted.includes(secretPass), false);
  assert.equal(redacted.includes('neondb_owner'), false);
});

test('[Unit / Safety Guard] server identity verification rejects wrong database, non-loopback server IP, Neon settings, and non-PG16 versions', async () => {
  const expectedTarget = assertDisposableQaPostgresUrl(buildValidQaUri(), VALID_QA_ENV);

  const makeGuardProbeStub = ({
    dialect = 'postgres',
    db_name = 'vyora_qa_disposable',
    db_user = 'vyora_pg16_qa',
    server_addr = '127.0.0.1',
    client_addr = '127.0.0.1',
    server_port = 5432,
    version_num = 160004,
    version_text = 'PostgreSQL 16.4 on x86_64-pc-linux-musl',
    neonCount = 0
  } = {}) => ({
    dialect,
    async get(sql) {
      if (sql.includes('pg_settings')) return { cnt: neonCount };
      return { db_name, db_user, server_addr, client_addr, server_port, version_num, version_text };
    },
    async all() { return []; },
    async run() { return { changes: 0 }; },
    async exec() {}
  });

  // Valid PG16 identity passes
  const verified = await assertDisposablePg16ServerIdentity(
    makeGuardProbeStub(),
    expectedTarget,
    VALID_QA_ENV
  );
  assert.equal(verified.databaseName, 'vyora_qa_disposable');
  assert.equal(verified.serverAddr, '127.0.0.1');
  assert.equal(verified.versionNum, 160004);

  // Wrong DB name aborted
  await assert.rejects(
    () =>
      assertDisposablePg16ServerIdentity(
        makeGuardProbeStub({ db_name: 'neondb' }),
        expectedTarget,
        VALID_QA_ENV
      ),
    /current_database\(\) mismatch/
  );

  // Protected role aborted
  await assert.rejects(
    () =>
      assertDisposablePg16ServerIdentity(
        makeGuardProbeStub({ db_user: 'neondb_owner' }),
        expectedTarget,
        VALID_QA_ENV
      ),
    /Refusing PostgreSQL server role/
  );

  // Neon runtime settings aborted
  await assert.rejects(
    () =>
      assertDisposablePg16ServerIdentity(
        makeGuardProbeStub({ neonCount: 2 }),
        expectedTarget,
        VALID_QA_ENV
      ),
    /Neon PostgreSQL runtime settings/
  );

  // Non-loopback server IP aborted
  await assert.rejects(
    () =>
      assertDisposablePg16ServerIdentity(
        makeGuardProbeStub({ server_addr: '35.190.10.20' }),
        expectedTarget,
        VALID_QA_ENV
      ),
    /not a verified loopback or same-subnet container bridge address/
  );

  // Null inet_server_addr aborted
  await assert.rejects(
    () =>
      assertDisposablePg16ServerIdentity(
        makeGuardProbeStub({ server_addr: null }),
        expectedTarget,
        VALID_QA_ENV
      ),
    /not a verified loopback or same-subnet container bridge address/
  );

  // PostgreSQL 15 & PostgreSQL 17 rejected
  await assert.rejects(
    () =>
      assertDisposablePg16ServerIdentity(
        makeGuardProbeStub({ version_num: 150008, version_text: 'PostgreSQL 15.8' }),
        expectedTarget,
        VALID_QA_ENV
      ),
    /PostgreSQL 16 is required/
  );
  await assert.rejects(
    () =>
      assertDisposablePg16ServerIdentity(
        makeGuardProbeStub({ version_num: 170001, version_text: 'PostgreSQL 17.1' }),
        expectedTarget,
        VALID_QA_ENV
      ),
    /PostgreSQL 16 is required/
  );
});

test('[Unit / Safety Guard] VYORA_TEST_PG_ALLOW_DOCKER_BRIDGE enforces same-subnet private container validation without weakening DB/Neon/PG16 guards', async () => {
  const expectedTarget = assertDisposableQaPostgresUrl(buildValidQaUri(), VALID_QA_ENV);

  const makeBridgeStub = ({
    db_name = 'vyora_qa_disposable',
    db_user = 'vyora_qa_runner',
    server_addr = '172.18.0.2',
    client_addr = '172.18.0.1',
    server_port = 5432,
    version_num = 160004,
    version_text = 'PostgreSQL 16.4 on x86_64-pc-linux-musl',
    neonCount = 0
  } = {}) => ({
    dialect: 'postgres',
    async get(sql) {
      if (sql.includes('pg_settings')) return { cnt: neonCount };
      return { db_name, db_user, server_addr, client_addr, server_port, version_num, version_text };
    },
    async all() { return []; },
    async run() { return { changes: 0 }; },
    async exec() {}
  });

  // Disabled or explicitly 0 must reject container bridge IPs
  await assert.rejects(
    () => assertDisposablePg16ServerIdentity(makeBridgeStub(), expectedTarget, VALID_QA_ENV),
    /not a verified loopback or same-subnet container bridge address/
  );
  await assert.rejects(
    () =>
      assertDisposablePg16ServerIdentity(
        makeBridgeStub(),
        expectedTarget,
        { ...VALID_QA_ENV, VYORA_TEST_PG_ALLOW_DOCKER_BRIDGE: '0' }
      ),
    /not a verified loopback or same-subnet container bridge address/
  );

  const bridgeEnv = { ...VALID_QA_ENV, VYORA_TEST_PG_ALLOW_DOCKER_BRIDGE: '1' };

  // Same-subnet Docker bridge passes only when all other guards also pass
  const verifiedBridge = await assertDisposablePg16ServerIdentity(
    makeBridgeStub(),
    expectedTarget,
    bridgeEnv
  );
  assert.equal(verifiedBridge.serverAddr, '172.18.0.2');

  // Same-subnet 192.168.x.0/24 passes, cross-/24 192.168 rejects
  const verified192 = await assertDisposablePg16ServerIdentity(
    makeBridgeStub({ server_addr: '192.168.48.2', client_addr: '192.168.48.1' }),
    expectedTarget,
    bridgeEnv
  );
  assert.equal(verified192.serverAddr, '192.168.48.2');

  await assert.rejects(
    () =>
      assertDisposablePg16ServerIdentity(
        makeBridgeStub({ server_addr: '192.168.48.2', client_addr: '192.168.49.1' }),
        expectedTarget,
        bridgeEnv
      ),
    /not a verified loopback or same-subnet container bridge address/
  );

  // Reject mismatched private subnets, null/loopback client_addr, or public IPs even with bridge enabled
  for (const invalidPair of [
    { server_addr: '172.18.0.2', client_addr: '172.19.0.1' },
    { server_addr: '172.18.0.2', client_addr: '10.0.0.5' },
    { server_addr: '172.18.0.2', client_addr: '127.0.0.1' },
    { server_addr: '172.18.0.2', client_addr: null },
    { server_addr: '35.190.10.20', client_addr: '172.18.0.1' }
  ]) {
    await assert.rejects(
      () =>
        assertDisposablePg16ServerIdentity(
          makeBridgeStub(invalidPair),
          expectedTarget,
          bridgeEnv
        ),
      /not a verified loopback or same-subnet container bridge address/
    );
  }

  // Bridge flag must never bypass Neon, DB name, role, or PG16 version checks
  await assert.rejects(
    () => assertDisposablePg16ServerIdentity(makeBridgeStub({ neonCount: 1 }), expectedTarget, bridgeEnv),
    /Neon PostgreSQL runtime settings/
  );
  await assert.rejects(
    () => assertDisposablePg16ServerIdentity(makeBridgeStub({ db_name: 'neondb' }), expectedTarget, bridgeEnv),
    /current_database\(\) mismatch/
  );
  await assert.rejects(
    () =>
      assertDisposablePg16ServerIdentity(
        makeBridgeStub({ version_num: 150008, version_text: 'PostgreSQL 15.8' }),
        expectedTarget,
        bridgeEnv
      ),
    /PostgreSQL 16 is required/
  );
});

test('[Unit / Safety Guard] server.ts preserves SQL query contracts and VYORA_TEST_MODE SQLite isolation', () => {
  const serverSource = readFileSync(join(projectRoot, 'server.ts'), 'utf8');
  assert.ok(
    serverSource.includes("if (testDatabaseMode && usePostgres)"),
    'server.ts must preserve VYORA_TEST_MODE=1 rejection when DATABASE_URL is set'
  );
  assert.ok(
    serverSource.includes('FOR UPDATE OF notification_deliveries SKIP LOCKED'),
    'server.ts must keep FOR UPDATE SKIP LOCKED claim query'
  );
  assert.ok(
    serverSource.includes('SELECT status,attempt_count,retry_eligible,claim_token,claimed_until FROM notification_deliveries WHERE id=? FOR UPDATE'),
    'server.ts must keep row-level FOR UPDATE lock on manual notification retry'
  );
  assert.ok(
    serverSource.includes('FROM password_reset_tokens') &&
      serverSource.includes('FOR UPDATE'),
    'server.ts must keep FOR UPDATE lock on password reset OTP verification'
  );
});

// -----------------------------------------------------------------------------
// GROUP 2: [Real PG16 Runtime] — Fails clearly if no verified PG16 QA DB exists;
// never silently falls back to SQLite or mocked pg.Pool.
// -----------------------------------------------------------------------------

let pgDb = null;
let validatedTarget = null;
let pgReady = false;
let pgBlockReason = 'Real PG16 preflight has not run.';

const skipReasonIfNotReady = () =>
  pgReady
    ? false
    : `Blocked: Real PostgreSQL 16 verification did not pass preflight (${pgBlockReason}).`;

test.after(async () => {
  if (pgDb) {
    try {
      await pgDb.close();
    } catch {
      // ignore close errors during teardown
    }
    pgDb = null;
  }
});

test('[Real PG16 Runtime] Preflight: verify disposable loopback PostgreSQL 16 QA instance (no SQLite/mock fallback)', async () => {
  const rawUrl = (process.env.DATABASE_URL || '').trim();
  try {
    validatedTarget = assertDisposableQaPostgresUrl(rawUrl, process.env);
    await assertLoopbackDnsResolution(validatedTarget.host);

    const candidateDb = createPostgresAdapter({
      connectionString: rawUrl,
      sslMode: validatedTarget.sslMode,
      poolMax: 8
    });

    try {
      const identity = await assertDisposablePg16ServerIdentity(
        candidateDb,
        validatedTarget,
        process.env
      );
      pgDb = candidateDb;
      pgReady = true;
      pgBlockReason = '';
      console.info(
        `[PG16 QA PREFLIGHT PASSED] db=${identity.databaseName} addr=${identity.serverAddr}:${identity.serverPort} version=${identity.versionNum}`
      );
    } catch (innerError) {
      await candidateDb.close().catch(() => {});
      throw innerError;
    }
  } catch (error) {
    pgReady = false;
    pgBlockReason = redactPgSecrets(error, [rawUrl]);
    assert.fail(
      `POSTGRESQL 16 RUNTIME VERIFICATION BLOCKED — refusing SQLite or mocked pg fallback.\n` +
        `Reason: ${pgBlockReason}\n` +
        `Required environment: NODE_ENV=test VYORA_TEST_POSTGRES=1 VYORA_DISPOSABLE_PG_CONFIRM=${PG_QA_REQUIRED_CONFIRMATION} RAZORPAY_MODE=test and loopback DATABASE_URL targeting a running PostgreSQL 16 vyora_qa_* database.`
    );
  }
});

test('[Real PG16 Runtime] Fresh migrations 001–004, schema verification, and migration idempotency', async (t) => {
  const reason = skipReasonIfNotReady();
  if (reason) {
    t.skip(reason);
    return;
  }

  await resetDisposableQaPublicSchema(pgDb, validatedTarget, process.env);

  const firstRun = await ensurePostgresSchema(pgDb, { verifyAllObjects: true });
  assert.deepEqual(
    firstRun.appliedVersions,
    POSTGRES_SCHEMA_MIGRATIONS.map((m) => m.version)
  );
  assert.deepEqual(firstRun.skippedVersions, []);
  assert.equal(firstRun.totalTablesVerified, VYORA_CORE_TABLES.length);

  const verification = await verifyPostgresSchema(pgDb);
  assert.equal(verification.valid, true);
  assert.deepEqual(verification.missingTables, []);
  assert.deepEqual(verification.missingIndexes, []);
  assert.ok(verification.presentTables.length >= VYORA_CORE_TABLES.length);

  const recordedRows = await pgDb.all(
    'SELECT version, checksum FROM schema_migrations ORDER BY version ASC'
  );
  assert.equal(recordedRows.length, POSTGRES_SCHEMA_MIGRATIONS.length);
  for (const migration of POSTGRES_SCHEMA_MIGRATIONS) {
    const match = recordedRows.find((r) => r.version === migration.version);
    assert.ok(match, `Missing schema_migrations row for ${migration.version}`);
    assert.equal(match.checksum, computeMigrationChecksum(migration));
  }

  // Repeated execution must skip all applied migrations without error
  const secondRun = await ensurePostgresSchema(pgDb);
  assert.deepEqual(secondRun.appliedVersions, []);
  assert.deepEqual(
    secondRun.skippedVersions,
    POSTGRES_SCHEMA_MIGRATIONS.map((m) => m.version)
  );

  // Tampered checksum must fail closed
  const targetVersion = POSTGRES_SCHEMA_MIGRATIONS[3].version;
  const originalChecksum = computeMigrationChecksum(POSTGRES_SCHEMA_MIGRATIONS[3]);
  await pgDb.run(
    'UPDATE schema_migrations SET checksum = ? WHERE version = ?',
    'tampered-checksum-value',
    targetVersion
  );
  try {
    await assert.rejects(() => ensurePostgresSchema(pgDb), /Migration checksum mismatch/);
  } finally {
    await pgDb.run(
      'UPDATE schema_migrations SET checksum = ? WHERE version = ?',
      originalChecksum,
      targetVersion
    );
  }
});

test('[Real PG16 Runtime] Pre-004 (001–003) upgrade preserves existing password_reset_tokens rows with safe defaults', async (t) => {
  const reason = skipReasonIfNotReady();
  if (reason) {
    t.skip(reason);
    return;
  }

  await resetDisposableQaPublicSchema(pgDb, validatedTarget, process.env);

  // Apply only migrations 001–003 cleanly
  const pre004Migrations = POSTGRES_SCHEMA_MIGRATIONS.slice(0, 3);
  await pgDb.transaction(async (tx) => {
    await tx.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        description TEXT NOT NULL,
        checksum TEXT NOT NULL,
        applied_at TEXT NOT NULL DEFAULT (to_char(timezone('UTC', CURRENT_TIMESTAMP), 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
      )
    `);
    for (const migration of pre004Migrations) {
      for (const stmt of migration.statements) {
        await tx.exec(stmt);
      }
      await tx.run(
        'INSERT INTO schema_migrations (version, description, checksum) VALUES (?, ?, ?)',
        migration.version,
        migration.description,
        computeMigrationChecksum(migration)
      );
    }
  });

  const preCols = await pgDb.getTableColumns('password_reset_tokens');
  assert.equal(preCols.includes('failed_attempts'), false);
  assert.equal(preCols.includes('locked_at'), false);

  const nowIso = new Date().toISOString();
  await pgDb.run(
    `INSERT INTO users (id, name, email, phone, password_hash, role, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'customer', ?, ?)`,
    'pg16-pre004-user',
    'Pre004 Patron',
    'pre004@example.in',
    '9000000101',
    'salt:hash',
    nowIso,
    nowIso
  );
  await pgDb.run(
    `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, used_at, created_at)
     VALUES (?, ?, ?, ?, NULL, ?)`,
    'prt-pre004-1',
    'pg16-pre004-user',
    createHash('sha256').update('123456').digest('hex'),
    Date.now() + 600_000,
    nowIso
  );

  const upgradeResult = await ensurePostgresSchema(pgDb, { verifyAllObjects: true });
  assert.deepEqual(upgradeResult.appliedVersions, [
    '004_password_reset_otp_lockout',
    '005_whatsapp_consent_and_webhook_index'
  ]);
  assert.deepEqual(
    upgradeResult.skippedVersions,
    pre004Migrations.map((m) => m.version)
  );

  const postCols = await pgDb.getTableColumns('password_reset_tokens');
  assert.equal(postCols.includes('failed_attempts'), true);
  assert.equal(postCols.includes('locked_at'), true);

  const existingTokenRow = await pgDb.get(
    'SELECT failed_attempts, locked_at FROM password_reset_tokens WHERE id = ?',
    'prt-pre004-1'
  );
  assert.equal(Number(existingTokenRow?.failed_attempts), 0);
  assert.equal(existingTokenRow?.locked_at, null);

  // Re-running after upgrade is idempotent
  const repeatUpgrade = await ensurePostgresSchema(pgDb);
  assert.deepEqual(repeatUpgrade.appliedVersions, []);
});

test('[Real PG16 Runtime] PoolClient pinning, AsyncLocalStorage routing, nested SAVEPOINT, and outer ROLLBACK', async (t) => {
  const reason = skipReasonIfNotReady();
  if (reason) {
    t.skip(reason);
    return;
  }

  await resetDisposableQaPublicSchema(pgDb, validatedTarget, process.env);
  await ensurePostgresSchema(pgDb, { verifyAllObjects: true });

  const outerTxRowId = `sub-outer-${randomUUID()}`;
  const nestedOkRowId = `sub-nested-ok-${randomUUID()}`;
  const afterSavepointRowId = `sub-after-sp-${randomUUID()}`;
  const badReviewId = `rev-bad-${randomUUID()}`;
  const rolledBackRowId = `sub-outer-rb-${randomUUID()}`;

  const pids = await pgDb.transaction(async (tx) => {
    assert.equal(pgDb.isInTransaction(), true);
    const outerPidRow = await tx.get('SELECT pg_backend_pid() AS pid');
    // Direct pgDb.* call inside tx callback must route via AsyncLocalStorage to same PoolClient
    const alsPidRow = await pgDb.get('SELECT pg_backend_pid() AS pid');

    await tx.run(
      'INSERT INTO newsletter_subscribers (id, email, user_id, source) VALUES (?, ?, NULL, ?)',
      outerTxRowId,
      'outer-tx@example.in',
      'pg16-tx-test'
    );

    const nestedPid = await pgDb.transaction(async (innerTx) => {
      const innerPidRow = await innerTx.get('SELECT pg_backend_pid() AS pid');
      await innerTx.run(
        'INSERT INTO newsletter_subscribers (id, email, user_id, source) VALUES (?, ?, NULL, ?)',
        nestedOkRowId,
        'nested-ok@example.in',
        'pg16-tx-test'
      );
      return Number(innerPidRow?.pid);
    });

    // Failing inner SAVEPOINT (CHECK rating BETWEEN 1 AND 5 violated with rating = 99) must rollback ONLY inner work
    await assert.rejects(
      () =>
        pgDb.transaction(async (badInnerTx) => {
          await badInnerTx.run(
            `INSERT INTO product_reviews (id, product_id, user_id, user_name, rating, comment, created_at, updated_at)
             VALUES (?, ?, NULL, ?, ?, ?, ?, ?)`,
            badReviewId,
            'vyo-fash-01',
            'QA Patron',
            99,
            'Invalid rating check constraint test',
            '2026-12-18T00:00:00.000Z',
            '2026-12-18T00:00:00.000Z'
          );
        }),
      (err) => err?.code === '23514'
    );

    // Outer transaction remains healthy and NOT aborted (no 25P02)
    await tx.run(
      'INSERT INTO newsletter_subscribers (id, email, user_id, source) VALUES (?, ?, NULL, ?)',
      afterSavepointRowId,
      'after-sp@example.in',
      'pg16-tx-test'
    );

    return {
      outerPid: Number(outerPidRow?.pid),
      alsPid: Number(alsPidRow?.pid),
      nestedPid
    };
  });

  assert.equal(pgDb.isInTransaction(), false);
  assert.ok(pids.outerPid > 0);
  assert.equal(pids.alsPid, pids.outerPid);
  assert.equal(pids.nestedPid, pids.outerPid);

  const committedSubs = await pgDb.all(
    'SELECT id FROM newsletter_subscribers WHERE id IN (?, ?, ?) ORDER BY id ASC',
    outerTxRowId,
    nestedOkRowId,
    afterSavepointRowId
  );
  assert.equal(committedSubs.length, 3);
  const badReview = await pgDb.get('SELECT id FROM product_reviews WHERE id = ?', badReviewId);
  assert.equal(badReview, undefined);

  // Outer ROLLBACK must undo writes and preserve custom error metadata
  await assert.rejects(
    () =>
      pgDb.transaction(async (tx) => {
        await tx.run(
          'INSERT INTO newsletter_subscribers (id, email, user_id, source) VALUES (?, ?, NULL, ?)',
          rolledBackRowId,
          'rolled-back@example.in',
          'pg16-tx-test'
        );
        throw Object.assign(new Error('Conflict inside PG16 tx'), {
          status: 409,
          expose: true
        });
      }),
    (err) => err?.status === 409 && err?.expose === true
  );

  const rolledBackRow = await pgDb.get(
    'SELECT id FROM newsletter_subscribers WHERE id = ?',
    rolledBackRowId
  );
  assert.equal(rolledBackRow, undefined);

  const health = await pgDb.healthCheck();
  assert.equal(health.provider, 'postgres');
  assert.equal(health.status, 'connected');
  assert.equal(health.tableCount, VYORA_CORE_TABLES.length + 1);
});

test('[Real PG16 Runtime] Concurrent FOR UPDATE OF notification_deliveries SKIP LOCKED claims & duplicate prevention', async (t) => {
  const reason = skipReasonIfNotReady();
  if (reason) {
    t.skip(reason);
    return;
  }

  await resetDisposableQaPublicSchema(pgDb, validatedTarget, process.env);
  await ensurePostgresSchema(pgDb, { verifyAllObjects: true });

  const nowIso = new Date().toISOString();
  await pgDb.run(
    `INSERT INTO users (id, name, email, phone, password_hash, role, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'customer', ?, ?)`,
    'pg16-notif-user',
    'Notification Patron',
    'notif-patron@example.in',
    '9000000202',
    'salt:hash',
    nowIso,
    nowIso
  );

  const insertDelivery = async ({
    id,
    status = 'queued',
    attemptCount = 0,
    retryEligible = 0,
    nextRetryAt = '',
    updatedAt = nowIso
  }) => {
    await pgDb.run(
      `INSERT INTO notification_deliveries (
         id, event_key, event_type, entity_type, entity_id, order_id, return_id,
         recipient_user_id, audience, channel, status, attempt_count,
         retry_eligible, next_retry_at, claim_token, claimed_until, dispatch_started,
         created_at, updated_at
       ) VALUES (?, ?, 'order_confirmed', 'order', ?, ?, '', 'pg16-notif-user', 'customer', 'email', ?, ?, ?, ?, '', '', 0, ?, ?)`,
      id,
      `evt-${id}`,
      `ord-${id}`,
      `ord-${id}`,
      status,
      attemptCount,
      retryEligible,
      nextRetryAt,
      nowIso,
      updatedAt
    );
  };

  // Part A: Explicit lock hold proves SKIP LOCKED skips locked row without blocking
  await insertDelivery({ id: 'skip-01', updatedAt: '2026-12-18T01:00:00.000Z' });
  await insertDelivery({ id: 'skip-02', updatedAt: '2026-12-18T01:00:01.000Z' });

  let markLocked;
  const rowLockedPromise = new Promise((resolveLock) => {
    markLocked = resolveLock;
  });
  let releaseWorker1;
  const worker1Barrier = new Promise((resolveBarrier) => {
    releaseWorker1 = resolveBarrier;
  });

  const worker1Promise = pgDb.transaction(async (tx) => {
    const locked = await tx.get(
      `SELECT id FROM notification_deliveries
       WHERE channel = 'email' AND status = 'queued'
       ORDER BY updated_at ASC
       LIMIT 1
       FOR UPDATE OF notification_deliveries SKIP LOCKED`
    );
    markLocked(locked?.id);
    await worker1Barrier;
    return locked?.id;
  });

  const worker1LockedId = await rowLockedPromise;
  assert.equal(worker1LockedId, 'skip-01');

  const claimNowIso = new Date().toISOString();
  const leaseUntilIso = new Date(Date.now() + 60_000).toISOString();
  const worker2Claim = await pgDb.get(
    POSTGRES_CLAIM_NEXT_DELIVERY_SQL,
    'email',
    claimNowIso,
    claimNowIso,
    claimNowIso,
    claimNowIso,
    `tok-w2-${randomUUID()}`,
    leaseUntilIso,
    claimNowIso
  );
  assert.equal(worker2Claim?.id, 'skip-02', 'Worker 2 must skip locked skip-01 and claim skip-02');

  releaseWorker1();
  await worker1Promise;

  // Clean Part A rows before Part B burst concurrency race
  await pgDb.run('DELETE FROM notification_deliveries');

  // Part B: 12 eligible + 2 ineligible rows claimed by 6 concurrent workers
  const eligibleIds = [];
  for (let i = 1; i <= 8; i += 1) {
    const id = `burst-q-${String(i).padStart(2, '0')}`;
    eligibleIds.push(id);
    await insertDelivery({
      id,
      status: 'queued',
      attemptCount: 0,
      updatedAt: `2026-12-18T02:00:${String(i).padStart(2, '0')}.000Z`
    });
  }
  for (let i = 1; i <= 4; i += 1) {
    const id = `burst-f-${String(i).padStart(2, '0')}`;
    eligibleIds.push(id);
    await insertDelivery({
      id,
      status: 'failed',
      attemptCount: 2,
      retryEligible: 1,
      updatedAt: `2026-12-18T02:01:${String(i).padStart(2, '0')}.000Z`
    });
  }
  // Ineligible rows (must NEVER be claimed)
  await insertDelivery({
    id: 'ineligible-max-attempts',
    status: 'failed',
    attemptCount: 5,
    retryEligible: 1
  });
  await insertDelivery({
    id: 'ineligible-future-retry',
    status: 'failed',
    attemptCount: 1,
    retryEligible: 1,
    nextRetryAt: new Date(Date.now() + 3_600_000).toISOString()
  });

  const claimedByWorker = await Promise.all(
    Array.from({ length: 6 }, async (_, workerIdx) => {
      const workerClaims = [];
      while (true) {
        const ts = new Date().toISOString();
        const lease = new Date(Date.now() + 60_000).toISOString();
        const claimed = await pgDb.get(
          POSTGRES_CLAIM_NEXT_DELIVERY_SQL,
          'email',
          ts,
          ts,
          ts,
          ts,
          `worker-${workerIdx}-${randomUUID()}`,
          lease,
          ts
        );
        if (!claimed) break;
        workerClaims.push(claimed);
      }
      return workerClaims;
    })
  );

  const allClaims = claimedByWorker.flat();
  const claimedIds = allClaims.map((row) => row.id);
  assert.equal(claimedIds.length, 12, 'All 12 eligible deliveries must be claimed');
  assert.equal(new Set(claimedIds).size, 12, 'SKIP LOCKED must guarantee zero duplicate claims');
  assert.deepEqual([...claimedIds].sort(), [...eligibleIds].sort());

  for (const row of allClaims) {
    const expectedAttempt = String(row.id).startsWith('burst-f-') ? 3 : 1;
    assert.equal(Number(row.attempt_count), expectedAttempt);
    assert.equal(row.status, 'queued');
    assert.ok(String(row.claim_token).length > 8);
  }

  const maxRow = await pgDb.get(
    'SELECT status, attempt_count, claim_token FROM notification_deliveries WHERE id = ?',
    'ineligible-max-attempts'
  );
  assert.equal(maxRow?.status, 'failed');
  assert.equal(Number(maxRow?.attempt_count), 5);
  assert.equal(maxRow?.claim_token, '');
});

test('[Real PG16 Runtime] Manual retry + audit_logs transaction atomicity, rollback, and stale lease recovery', async (t) => {
  const reason = skipReasonIfNotReady();
  if (reason) {
    t.skip(reason);
    return;
  }

  await resetDisposableQaPublicSchema(pgDb, validatedTarget, process.env);
  await ensurePostgresSchema(pgDb, { verifyAllObjects: true });

  const nowIso = new Date().toISOString();
  await pgDb.run(
    `INSERT INTO users (id, name, email, phone, password_hash, role, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'customer', ?, ?)`,
    'pg16-retry-user',
    'Retry Patron',
    'retry-patron@example.in',
    '9000000303',
    'salt:hash',
    nowIso,
    nowIso
  );

  const insertDeliveryRow = async (overrides) => {
    const row = {
      id: overrides.id,
      status: overrides.status ?? 'failed',
      attempt_count: overrides.attempt_count ?? 1,
      retry_eligible: overrides.retry_eligible ?? 0,
      claim_token: overrides.claim_token ?? '',
      claimed_until: overrides.claimed_until ?? '',
      dispatch_started: overrides.dispatch_started ?? 0,
      last_error: overrides.last_error ?? 'Provider error'
    };
    await pgDb.run(
      `INSERT INTO notification_deliveries (
         id, event_key, event_type, entity_type, entity_id, order_id, return_id,
         recipient_user_id, audience, channel, status, attempt_count,
         retry_eligible, next_retry_at, claim_token, claimed_until, dispatch_started,
         last_error, created_at, updated_at
       ) VALUES (?, ?, 'order_confirmed', 'order', ?, ?, '', 'pg16-retry-user', 'customer', 'email', ?, ?, ?, '', ?, ?, ?, ?, ?, ?)`,
      row.id,
      `evt-${row.id}`,
      `ord-${row.id}`,
      `ord-${row.id}`,
      row.status,
      row.attempt_count,
      row.retry_eligible,
      row.claim_token,
      row.claimed_until,
      row.dispatch_started,
      row.last_error,
      nowIso,
      nowIso
    );
  };

  // 1. Atomic manual retry + audit_logs commit and concurrent retry serialization
  await insertDeliveryRow({ id: 'retry-ok-1', status: 'failed', attempt_count: 2 });

  const executeManualRetryTx = async (deliveryId, { forceAuditFailure = false } = {}) => {
    return pgDb.transaction(async (tx) => {
      const ts = new Date().toISOString();
      const locked = await tx.get(
        'SELECT status, attempt_count, retry_eligible, claim_token, claimed_until FROM notification_deliveries WHERE id = ? FOR UPDATE',
        deliveryId
      );
      if (!locked || locked.status !== 'failed' || Number(locked.attempt_count) >= 5) {
        return { retried: false };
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
           AND attempt_count < 5
           AND (claim_token = '' OR claimed_until = '' OR claimed_until <= ?)`,
        ts,
        deliveryId,
        ts
      );
      if (updated.changes !== 1) {
        return { retried: false };
      }
      await tx.run(
        `INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, target_entity, target_id, metadata_json, ip_address)
         VALUES (?, ?, ?, 'super_admin', 'notification.delivery_retried', 'notification_delivery', ?, ?, '127.0.0.1')`,
        randomUUID(),
        forceAuditFailure ? null : 'pg16-admin-1',
        'QA Admin',
        deliveryId,
        JSON.stringify({ attemptCountBefore: Number(locked.attempt_count) })
      );
      return { retried: true };
    });
  };

  // Concurrent manual retries on same delivery: only 1 succeeds under SELECT ... FOR UPDATE
  const [r1, r2] = await Promise.all([
    executeManualRetryTx('retry-ok-1'),
    executeManualRetryTx('retry-ok-1')
  ]);
  assert.equal(Number(r1.retried) + Number(r2.retried), 1);

  const retriedRow = await pgDb.get(
    'SELECT status, last_error FROM notification_deliveries WHERE id = ?',
    'retry-ok-1'
  );
  assert.equal(retriedRow?.status, 'queued');
  assert.equal(retriedRow?.last_error, '');

  const auditRows = await pgDb.all(
    "SELECT id FROM audit_logs WHERE target_entity = 'notification_delivery' AND target_id = ?",
    'retry-ok-1'
  );
  assert.equal(auditRows.length, 1);

  // 2. Rollback atomicity: audit_logs NOT NULL failure rolls back notification_deliveries update
  await insertDeliveryRow({
    id: 'retry-rb-1',
    status: 'failed',
    attempt_count: 1,
    last_error: 'Original SMTP failure'
  });

  await assert.rejects(
    () => executeManualRetryTx('retry-rb-1', { forceAuditFailure: true }),
    (err) => err?.code === '23502'
  );

  const rolledBackDelivery = await pgDb.get(
    'SELECT status, last_error FROM notification_deliveries WHERE id = ?',
    'retry-rb-1'
  );
  assert.equal(rolledBackDelivery?.status, 'failed');
  assert.equal(rolledBackDelivery?.last_error, 'Original SMTP failure');

  const rbAuditRows = await pgDb.all(
    "SELECT id FROM audit_logs WHERE target_entity = 'notification_delivery' AND target_id = ?",
    'retry-rb-1'
  );
  assert.equal(rbAuditRows.length, 0);

  // 3. Stale lease recovery
  const expiredLease = new Date(Date.now() - 120_000).toISOString();
  const activeLease = new Date(Date.now() + 120_000).toISOString();

  await insertDeliveryRow({
    id: 'stale-dispatched',
    status: 'queued',
    attempt_count: 2,
    claim_token: 'tok-stale-1',
    claimed_until: expiredLease,
    dispatch_started: 1
  });
  await insertDeliveryRow({
    id: 'stale-exhausted',
    status: 'queued',
    attempt_count: 5,
    claim_token: 'tok-stale-2',
    claimed_until: expiredLease,
    dispatch_started: 0
  });
  await insertDeliveryRow({
    id: 'stale-reclaimable',
    status: 'queued',
    attempt_count: 2,
    claim_token: 'tok-stale-3',
    claimed_until: expiredLease,
    dispatch_started: 0
  });
  await insertDeliveryRow({
    id: 'active-lease',
    status: 'queued',
    attempt_count: 1,
    claim_token: 'tok-active-4',
    claimed_until: activeLease,
    dispatch_started: 1
  });

  const recoverNow = new Date().toISOString();
  const recovered = await pgDb.transaction(async (tx) => {
    const dispatched = await tx.all(
      POSTGRES_RECOVER_STALE_DISPATCHED_SQL,
      recoverNow,
      'Previous delivery attempt expired after external dispatch started; check provider logs before retrying.',
      recoverNow
    );
    const exhausted = await tx.all(
      POSTGRES_RECOVER_EXHAUSTED_PREDISPATCH_SQL,
      recoverNow,
      'Delivery failed after reaching the maximum attempt limit.',
      recoverNow
    );
    return { dispatched, exhausted };
  });

  assert.equal(recovered.dispatched.length, 1);
  assert.equal(recovered.dispatched[0].id, 'stale-dispatched');
  assert.equal(recovered.dispatched[0].status, 'unconfirmed');
  assert.equal(Number(recovered.dispatched[0].retry_eligible), 0);
  assert.equal(recovered.dispatched[0].claim_token, '');

  assert.equal(recovered.exhausted.length, 1);
  assert.equal(recovered.exhausted[0].id, 'stale-exhausted');
  assert.equal(recovered.exhausted[0].status, 'failed');
  assert.equal(Number(recovered.exhausted[0].retry_eligible), 0);
  assert.equal(recovered.exhausted[0].claim_token, '');

  // Active unexpired lease must remain untouched
  const activeRow = await pgDb.get(
    'SELECT status, claim_token, dispatch_started FROM notification_deliveries WHERE id = ?',
    'active-lease'
  );
  assert.equal(activeRow?.status, 'queued');
  assert.equal(activeRow?.claim_token, 'tok-active-4');
  assert.equal(Number(activeRow?.dispatch_started), 1);

  // Expired pre-dispatch row with < 5 attempts must be reclaimable by worker
  const reclaimed = await pgDb.get(
    POSTGRES_CLAIM_NEXT_DELIVERY_SQL,
    'email',
    recoverNow,
    recoverNow,
    recoverNow,
    recoverNow,
    `tok-reclaimed-${randomUUID()}`,
    activeLease,
    recoverNow
  );
  assert.equal(reclaimed?.id, 'stale-reclaimable');
  assert.equal(Number(reclaimed?.attempt_count), 3);
});

test('[Real PG16 Runtime] Concurrent 5-attempt OTP lockout, valid OTP consumption, and expired token rejection', async (t) => {
  const reason = skipReasonIfNotReady();
  if (reason) {
    t.skip(reason);
    return;
  }

  await resetDisposableQaPublicSchema(pgDb, validatedTarget, process.env);
  await ensurePostgresSchema(pgDb, { verifyAllObjects: true });

  const MAX_OTP_ATTEMPTS = 5;
  const sha256Hex = (val) => createHash('sha256').update(val).digest('hex');

  const attemptPasswordResetTx = async ({ userId, submittedCode, nextPasswordHash }) => {
    const submittedDigest = Buffer.from(sha256Hex(submittedCode), 'hex');
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    return pgDb.transaction(async (tx) => {
      const tokenRow = await tx.get(
        `SELECT id, token_hash, expires_at, used_at, failed_attempts, locked_at
         FROM password_reset_tokens
         WHERE user_id = ? AND used_at IS NULL AND locked_at IS NULL
         ORDER BY created_at DESC
         LIMIT 1
         FOR UPDATE`,
        userId
      );

      if (
        !tokenRow ||
        tokenRow.used_at !== null ||
        tokenRow.locked_at !== null ||
        Number(tokenRow.failed_attempts ?? 0) >= MAX_OTP_ATTEMPTS ||
        Number(tokenRow.expires_at) <= nowMs
      ) {
        return { ok: false, reason: 'unavailable_or_locked' };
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
          MAX_OTP_ATTEMPTS,
          nowIso,
          MAX_OTP_ATTEMPTS,
          nowIso,
          tokenRow.id,
          MAX_OTP_ATTEMPTS,
          nowMs
        );
        return { ok: false, reason: 'wrong_code' };
      }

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
        MAX_OTP_ATTEMPTS,
        nowMs
      );
      if (consumed.changes !== 1) {
        return { ok: false, reason: 'race_lost' };
      }

      await tx.run(
        'UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?',
        nextPasswordHash,
        nowIso,
        userId
      );
      await tx.run(
        'UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL',
        nowIso,
        userId
      );
      await tx.run('DELETE FROM sessions WHERE user_id = ?', userId);
      return { ok: true };
    });
  };

  const nowIso = new Date().toISOString();
  const userId = 'pg16-otp-user';
  await pgDb.run(
    `INSERT INTO users (id, name, email, phone, password_hash, role, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'customer', ?, ?)`,
    userId,
    'OTP Patron',
    'otp-patron@example.in',
    '9000000404',
    'old-salt:old-hash',
    nowIso,
    nowIso
  );
  await pgDb.run(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
    'sess-otp-active-1',
    userId,
    Date.now() + 86_400_000
  );

  // 1. Concurrent 5-attempt lockout: 10 concurrent wrong codes lock deterministically at failed_attempts === 5
  const lockTokenId = 'otp-lock-token-1';
  const validOtp = '482913';
  await pgDb.run(
    `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, failed_attempts, locked_at, created_at)
     VALUES (?, ?, ?, ?, 0, NULL, ?)`,
    lockTokenId,
    userId,
    sha256Hex(validOtp),
    Date.now() + 900_000,
    nowIso
  );

  const concurrentWrongResults = await Promise.all(
    Array.from({ length: 10 }, (_, idx) =>
      attemptPasswordResetTx({
        userId,
        submittedCode: String(100000 + idx),
        nextPasswordHash: 'new-salt:new-hash'
      })
    )
  );
  assert.ok(concurrentWrongResults.every((r) => r.ok === false));

  const lockedRow = await pgDb.get(
    'SELECT failed_attempts, locked_at, used_at FROM password_reset_tokens WHERE id = ?',
    lockTokenId
  );
  assert.equal(Number(lockedRow?.failed_attempts), 5, 'FOR UPDATE must cap failed_attempts cleanly at 5');
  assert.ok(lockedRow?.locked_at, 'locked_at must be populated on 5th failed attempt');
  assert.ok(lockedRow?.used_at, 'used_at must be populated when locked');

  // Even the correct OTP must fail after lockout
  const postLockoutAttempt = await attemptPasswordResetTx({
    userId,
    submittedCode: validOtp,
    nextPasswordHash: 'new-salt:new-hash'
  });
  assert.equal(postLockoutAttempt.ok, false);

  // 2. Expired token rejection
  const expiredTokenId = 'otp-expired-token-2';
  await pgDb.run(
    `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, failed_attempts, locked_at, created_at)
     VALUES (?, ?, ?, ?, 0, NULL, ?)`,
    expiredTokenId,
    userId,
    sha256Hex('777888'),
    Date.now() - 60_000,
    new Date(Date.now() - 120_000).toISOString()
  );
  const expiredResult = await attemptPasswordResetTx({
    userId,
    submittedCode: '777888',
    nextPasswordHash: 'new-salt:new-hash'
  });
  assert.equal(expiredResult.ok, false);
  const expiredRow = await pgDb.get(
    'SELECT used_at FROM password_reset_tokens WHERE id = ?',
    expiredTokenId
  );
  assert.equal(expiredRow?.used_at, null);

  // 3. Concurrent valid OTP consumption: exactly 1 of 5 wins, updates password, and revokes sessions
  const validTokenId = 'otp-valid-token-3';
  const freshOtp = '915264';
  await pgDb.run(
    `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, failed_attempts, locked_at, created_at)
     VALUES (?, ?, ?, ?, 0, NULL, ?)`,
    validTokenId,
    userId,
    sha256Hex(freshOtp),
    Date.now() + 900_000,
    new Date(Date.now() + 1_000).toISOString()
  );

  const raceResults = await Promise.all(
    Array.from({ length: 5 }, () =>
      attemptPasswordResetTx({
        userId,
        submittedCode: freshOtp,
        nextPasswordHash: 'reset-salt:reset-hash'
      })
    )
  );
  assert.equal(raceResults.filter((r) => r.ok === true).length, 1);
  assert.equal(raceResults.filter((r) => r.ok === false).length, 4);

  const updatedUser = await pgDb.get('SELECT password_hash FROM users WHERE id = ?', userId);
  assert.equal(updatedUser?.password_hash, 'reset-salt:reset-hash');

  const remainingSessions = await pgDb.all('SELECT token_hash FROM sessions WHERE user_id = ?', userId);
  assert.equal(remainingSessions.length, 0);
});

test('[Real PG16 Runtime] Restart durability: notification retry/unconfirmed state, audit logs, and OTP lockout persist across pool reconnect', async (t) => {
  const reason = skipReasonIfNotReady();
  if (reason) {
    t.skip(reason);
    return;
  }

  await resetDisposableQaPublicSchema(pgDb, validatedTarget, process.env);
  await ensurePostgresSchema(pgDb, { verifyAllObjects: true });

  const rawUrl = (process.env.DATABASE_URL || '').trim();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const userId = 'pg16-restart-user';
  const retryDeliveryId = 'deliv-restart-retry';
  const unconfirmedDeliveryId = 'deliv-restart-unconfirmed';
  const auditId = 'audit-restart-1';
  const lockedTokenId = 'otp-restart-locked';

  await pgDb.transaction(async (tx) => {
    await tx.run(
      `INSERT INTO users (id, name, email, phone, password_hash, role, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'customer', ?, ?)`,
      userId,
      'Durability Patron',
      'durability@example.in',
      '9000000505',
      'salt-1:hash-1',
      nowIso,
      nowIso
    );

    await tx.run(
      `INSERT INTO notification_deliveries (
        id, event_key, event_type, entity_type, entity_id, order_id, return_id,
        recipient_user_id, audience, channel, status, attempt_count,
        next_retry_at, retry_eligible, claim_token, claimed_until, dispatch_started,
        last_error, created_at, updated_at
      ) VALUES (?, ?, 'order_confirmed', 'order', 'ord-restart-1', 'ord-restart-1', '', ?, 'customer', 'email', 'failed', 2, ?, 1, '', '', 0, 'temporary 503', ?, ?)`,
      retryDeliveryId,
      'evt-restart-retry',
      userId,
      new Date(nowMs + 120_000).toISOString(),
      nowIso,
      nowIso
    );

    await tx.run(
      `INSERT INTO notification_deliveries (
        id, event_key, event_type, entity_type, entity_id, order_id, return_id,
        recipient_user_id, audience, channel, status, attempt_count,
        next_retry_at, retry_eligible, claim_token, claimed_until, dispatch_started,
        last_error, created_at, updated_at
      ) VALUES (?, ?, 'order_confirmed', 'order', 'ord-restart-2', 'ord-restart-2', '', ?, 'customer', 'whatsapp', 'unconfirmed', 1, '', 0, 'tok-unc-1', ?, 1, 'provider timeout after dispatch', ?, ?)`,
      unconfirmedDeliveryId,
      'evt-restart-unconfirmed',
      userId,
      new Date(nowMs - 60_000).toISOString(),
      nowIso,
      nowIso
    );

    await tx.run(
      `INSERT INTO audit_logs (
        id, actor_id, actor_name, actor_role, action, target_entity, target_id, metadata_json, ip_address, created_at
      ) VALUES (?, 'admin-1', 'Ops Admin', 'super_admin', 'notification_retry_enqueued', 'notification_delivery', ?, ?, '127.0.0.1', ?)`,
      auditId,
      retryDeliveryId,
      JSON.stringify({ durableCheck: true }),
      nowIso
    );

    await tx.run(
      `INSERT INTO password_reset_tokens (
        id, user_id, token_hash, expires_at, used_at, failed_attempts, locked_at, created_at
      ) VALUES (?, ?, ?, ?, ?, 5, ?, ?)`,
      lockedTokenId,
      userId,
      createHash('sha256').update('654321').digest('hex'),
      nowMs + 900_000,
      nowIso,
      nowIso,
      nowIso
    );
  });

  // Simulate full process/pool shutdown and reconnect with a brand-new adapter instance
  await pgDb.close();
  pgDb = null;

  const reconnectedDb = createPostgresAdapter({
    connectionString: rawUrl,
    sslMode: validatedTarget.sslMode,
    poolMax: 8
  });
  pgDb = reconnectedDb;

  await assertDisposablePg16ServerIdentity(pgDb, validatedTarget, process.env);

  // All 5 migrations must remain recorded and skipped cleanly after reconnect
  const postRestartSchema = await ensurePostgresSchema(pgDb, { verifyAllObjects: true });
  assert.deepEqual(postRestartSchema.appliedVersions, []);
  assert.deepEqual(
    postRestartSchema.skippedVersions,
    POSTGRES_SCHEMA_MIGRATIONS.map((m) => m.version)
  );

  // Committed retry state, unconfirmed guard state, audit log, and OTP lockout must survive reconnect
  const persistedRetry = await pgDb.get(
    'SELECT status, attempt_count, retry_eligible, last_error FROM notification_deliveries WHERE id = ?',
    retryDeliveryId
  );
  assert.equal(persistedRetry?.status, 'failed');
  assert.equal(Number(persistedRetry?.attempt_count), 2);
  assert.equal(Number(persistedRetry?.retry_eligible), 1);
  assert.equal(persistedRetry?.last_error, 'temporary 503');

  const persistedUnconfirmed = await pgDb.get(
    'SELECT status, dispatch_started, retry_eligible FROM notification_deliveries WHERE id = ?',
    unconfirmedDeliveryId
  );
  assert.equal(persistedUnconfirmed?.status, 'unconfirmed');
  assert.equal(Number(persistedUnconfirmed?.dispatch_started), 1);
  assert.equal(Number(persistedUnconfirmed?.retry_eligible), 0);

  const persistedAudit = await pgDb.get(
    'SELECT action, target_id, metadata_json FROM audit_logs WHERE id = ?',
    auditId
  );
  assert.equal(persistedAudit?.action, 'notification_retry_enqueued');
  assert.equal(persistedAudit?.target_id, retryDeliveryId);
  assert.equal(JSON.parse(String(persistedAudit?.metadata_json || '{}')).durableCheck, true);

  const persistedOtp = await pgDb.get(
    'SELECT failed_attempts, locked_at, used_at FROM password_reset_tokens WHERE id = ?',
    lockedTokenId
  );
  assert.equal(Number(persistedOtp?.failed_attempts), 5);
  assert.ok(persistedOtp?.locked_at);
  assert.ok(persistedOtp?.used_at);

  // Locked OTP row must still remain unavailable for verification after restart
  const selectableOtpAfterRestart = await pgDb.get(
    `SELECT id FROM password_reset_tokens
     WHERE user_id = ? AND used_at IS NULL AND locked_at IS NULL
     ORDER BY created_at DESC LIMIT 1`,
    userId
  );
  assert.equal(selectableOtpAfterRestart, undefined);
});

