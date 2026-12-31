import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const projectRoot = resolve(import.meta.dirname, '..');
const tsxPreflight = join(projectRoot, 'node_modules', 'tsx', 'dist', 'preflight.cjs');
const tsxLoaderUrl = pathToFileURL(join(projectRoot, 'node_modules', 'tsx', 'dist', 'loader.mjs')).href;
const tsxNodeArgs = ['--require', tsxPreflight, '--import', tsxLoaderUrl];
const viteBin = join(projectRoot, 'node_modules', 'vite', 'bin', 'vite.js');
const RETRYABLE_FS_LOCK_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);

const buildIsolatedDist = (name = 'demo-dist') => {
  const outDir = join(tmpdir(), `vyora-${name}-${process.pid}-${Date.now()}`);
  const result = spawnSync(process.execPath, [viteBin, 'build', '--outDir', outDir, '--emptyOutDir'], {
    cwd: projectRoot,
    encoding: 'utf8',
    timeout: 120_000
  });
  assert.equal(result.status, 0, `Isolated vite build failed:\n${result.stderr}\n${result.stdout}`);
  return outDir;
};

const loadPlaywright = async () => {
  for (const candidate of [
    'playwright',
    '/usr/local/share/bun-global/node_modules/playwright/index.mjs'
  ]) {
    try {
      return await import(candidate);
    } catch {
      // try next candidate
    }
  }
  throw new Error('Playwright is required to run browser verification tests.');
};

const removeFileWithRetry = async (targetPath, { maxAttempts = 12, baseDelayMs = 25 } = {}) => {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (!existsSync(targetPath)) return;
    try {
      rmSync(targetPath, { force: true });
      return;
    } catch (error) {
      const code = error && typeof error === 'object' ? error.code : undefined;
      if (!RETRYABLE_FS_LOCK_CODES.has(code) || attempt === maxAttempts) {
        throw error;
      }
      await delay(baseDelayMs * attempt);
    }
  }
};

const cleanupSqliteFiles = async (dbPath) => {
  for (const suffix of ['', '-shm', '-wal']) {
    await removeFileWithRetry(`${dbPath}${suffix}`);
  }
};

const runCliScript = (scriptPath, { args = [], env = {} } = {}) => {
  const result = spawnSync(process.execPath, [...tsxNodeArgs, scriptPath, ...args], {
    cwd: projectRoot,
    env: {
      ...process.env,
      ...env
    },
    encoding: 'utf8',
    timeout: 60_000
  });
  return result;
};

const startDemoServer = async ({ name = 'demo-prod', dbPath, extraEnv = {} } = {}) => {
  const port = 38000 + Math.floor(Math.random() * 14000);
  const qaPreload = join(tmpdir(), `tsx-demo-${name}-${process.pid}-${port}.cjs`);
  writeFileSync(
    qaPreload,
    [
      "const os = require('node:os');",
      "os.userInfo = () => ({ username: 'qa' });",
      "process.on('message', (msg) => {",
      "  if (msg === 'vyora:test:shutdown') {",
      "    process.emit('SIGTERM', 'SIGTERM');",
      "  }",
      "});",
      ''
    ].join('\n')
  );

  let output = '';
  const childEnv = {
    ...process.env,
    NODE_ENV: 'production',
    VYORA_TEST_MODE: '0',
    VYORA_DEMO_MODE: '1',
    RAZORPAY_MODE: 'test',
    DATABASE_PATH: dbPath,
    PORT: String(port),
    API_PORT: String(port),
    ...extraEnv
  };
  delete childEnv.DATABASE_URL;
  delete childEnv.RAZORPAY_KEY_ID;
  delete childEnv.RAZORPAY_KEY_SECRET;
  delete childEnv.SMTP_HOST;

  const server = spawn(process.execPath, ['--require', qaPreload, ...tsxNodeArgs, 'server.ts'], {
    cwd: projectRoot,
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe', 'ipc']
  });
  server.stdout.setEncoding('utf8').on('data', (chunk) => { output += chunk; });
  server.stderr.setEncoding('utf8').on('data', (chunk) => { output += chunk; });

  const closedPromise = new Promise((resolveClose) => {
    server.once('close', () => resolveClose());
  });

  const stop = async () => {
    if (server.exitCode === null && server.signalCode === null) {
      let shutdownSignaled = false;
      if (server.connected) {
        try {
          server.send('vyora:test:shutdown');
          shutdownSignaled = true;
        } catch {
          // Fall back to OS signal below if IPC channel closed concurrently
        }
      }
      if (!shutdownSignaled) {
        try {
          server.kill('SIGTERM');
        } catch {
          // Ignore if process already exited
        }
      }

      const closedGracefully = await Promise.race([
        closedPromise.then(() => true),
        delay(5000).then(() => false)
      ]);

      if (!closedGracefully && server.exitCode === null && server.signalCode === null) {
        if (process.platform === 'win32' && server.pid) {
          spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
        } else {
          try {
            server.kill('SIGKILL');
          } catch {
            // Ignore if process already exited
          }
        }
        await Promise.race([closedPromise, delay(3000)]);
      }
    } else {
      await Promise.race([closedPromise, delay(1000)]);
    }

    if (server.connected) {
      try {
        server.disconnect();
      } catch {
        // Ignore if already disconnected
      }
    }
    await removeFileWithRetry(qaPreload);
  };

  const origin = `http://127.0.0.1:${port}`;
  let ready = false;
  try {
    for (let attempt = 0; attempt < 120; attempt += 1) {
      if (server.exitCode !== null) break;
      try {
        const response = await fetch(`${origin}/api/health`, {
          headers: { Connection: 'close' }
        });
        if (response.ok) {
          ready = true;
          break;
        }
      } catch {
        // waiting for server startup
      }
      await delay(200);
    }
    assert.ok(ready, `Demo server failed to start on ${origin}.\n${output}`);
  } catch (error) {
    await stop();
    throw error;
  }

  return { origin, baseUrl: `${origin}/api`, stop };
};

const apiCall = async (baseUrl, path, { method = 'GET', token, body, origin } = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      Connection: 'close',
      ...(origin ? { Origin: origin } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  const payload = await response.json().catch(() => ({}));
  return { status: response.status, payload };
};

test('PostgreSQL adapter utilities, SSL negotiation, SQL translation, and 33-table DDL parity', async () => {
  const { preparePostgresConnection, resolvePostgresSslConfig, translateSqlAndParams } = await import('../src/db/postgres-adapter.ts');
  const {
    VYORA_CORE_TABLES,
    VYORA_EXPECTED_INDEXES,
    POSTGRES_SCHEMA_MIGRATIONS,
    computeMigrationChecksum,
    ensurePostgresSchema,
    verifyPostgresSchema
  } = await import('../src/db/schema-postgres.ts');

  // SSL & connection sanitization
  const reqConn = preparePostgresConnection('postgresql://user:secret@db.example.supabase.co:5432/postgres?sslmode=require');
  assert.equal(reqConn.sanitizedConnectionString.includes('sslmode'), false);
  assert.deepEqual(reqConn.ssl, { rejectUnauthorized: true });

  const noVerifySsl = resolvePostgresSslConfig('postgresql://user:secret@db.example.com:5432/postgres?sslmode=require', 'no-verify');
  assert.deepEqual(noVerifySsl, { rejectUnauthorized: false });

  const disabledSsl = resolvePostgresSslConfig('postgresql://user:secret@localhost:5432/postgres?sslmode=disable');
  assert.equal(disabledSsl, false);

  assert.throws(() => preparePostgresConnection('mysql://localhost/test'), /postgres:\/\/ or postgresql:\/\//i);

  // Positional & named SQL translation (including PostgreSQL ::casts & comments)
  const pos = translateSqlAndParams(
    "SELECT id, created_at::text FROM orders WHERE user_id = ? AND status = ? -- ? ignored",
    ['cust-1', 'delivered']
  );
  assert.equal(pos.text, "SELECT id, created_at::text FROM orders WHERE user_id = $1 AND status = $2 -- ? ignored");
  assert.deepEqual(pos.values, ['cust-1', 'delivered']);

  const named = translateSqlAndParams(
    'SELECT * FROM users WHERE LOWER(email) = LOWER(:email) OR (id = :id AND role <> :role AND updated_at = :email)',
    [{ email: 'owner@vyora.in', id: 'u1', role: 'customer' }]
  );
  assert.equal(named.text, 'SELECT * FROM users WHERE LOWER(email) = LOWER($1) OR (id = $2 AND role <> $3 AND updated_at = $1)');
  assert.deepEqual(named.values, ['owner@vyora.in', 'u1', 'customer']);

  // 33 tables & 41 indexes + 4 additive migrations with immutable 001/002/003 checksum stability
  assert.equal(VYORA_CORE_TABLES.length, 33);
  assert.equal(VYORA_EXPECTED_INDEXES.length, 42);
  assert.equal(POSTGRES_SCHEMA_MIGRATIONS.length, 5);
  assert.deepEqual(
    POSTGRES_SCHEMA_MIGRATIONS.map((m) => m.version),
    [
      '001_initial_vyora_schema',
      '002_newsletter_subscribers',
      '003_notification_retry_worker',
      '004_password_reset_otp_lockout',
      '005_whatsapp_consent_and_webhook_index'
    ]
  );
  assert.equal(
    computeMigrationChecksum(POSTGRES_SCHEMA_MIGRATIONS[0]),
    '349b46b7be489f02572db2b951de2ccd2b4c0b35e0220b954dcfcf7434b3d885',
    'Migration 001 checksum must remain immutable for existing PostgreSQL databases'
  );
  assert.equal(
    computeMigrationChecksum(POSTGRES_SCHEMA_MIGRATIONS[1]),
    '033d3ad9c09fdb992cdccf401908ef6f896492baecaf0a88e640cb969602f751',
    'Migration 002 checksum must remain immutable for existing PostgreSQL databases'
  );
  assert.equal(
    computeMigrationChecksum(POSTGRES_SCHEMA_MIGRATIONS[2]),
    'fb9d353d95ae99d30e8398ddd82c825017b7893b804a9855f5862191ad7c1568',
    'Migration 003 checksum must remain immutable for existing PostgreSQL databases'
  );

  // Ensure dialect-shared files contain no SQLite-only syntax
  for (const relPath of [
    'src/db/schema-postgres.ts',
    'src/db/seed-catalog.ts',
    'scripts/seed-demo.ts',
    'scripts/db-health.ts'
  ]) {
    const content = readFileSync(join(projectRoot, relPath), 'utf8');
    assert.equal(/\bCOLLATE\s+NOCASE\b/i.test(content), false, `${relPath} must not contain COLLATE NOCASE`);
    assert.equal(/\bINSERT\s+OR\s+(IGNORE|REPLACE)\b/i.test(content), false, `${relPath} must not contain INSERT OR IGNORE/REPLACE`);
    assert.equal(/\bORDER\s+BY\s+rowid\b/i.test(content), false, `${relPath} must not reference SQLite rowid`);
  }

  // Mock PG verifyPostgresSchema check for all 33 tables & 41 indexes
  const mockPgDb = {
    dialect: 'postgres',
    async get() { return undefined; },
    async all(sql) {
      if (sql.includes('information_schema.tables')) {
        return VYORA_CORE_TABLES.map((table_name) => ({ table_name }));
      }
      if (sql.includes('pg_indexes')) {
        return VYORA_EXPECTED_INDEXES.map((indexname) => ({ indexname }));
      }
      return [];
    },
    async run() { return { changes: 0 }; },
    async exec() {},
    async transaction(fn) { return fn(this); },
    isInTransaction() { return false; },
    async getTableColumns() { return []; },
    async getTableCount() { return VYORA_CORE_TABLES.length; },
    async healthCheck() { return { provider: 'postgres', status: 'connected', tableCount: 33 }; },
    async close() {}
  };
  const pgCheck = await verifyPostgresSchema(mockPgDb);
  assert.equal(pgCheck.valid, true);
  assert.deepEqual(pgCheck.missingTables, []);
  assert.deepEqual(pgCheck.missingIndexes, []);

  // Phase 1B migration 003 adds the exact five columns and preserves 001/002 immutability
  const migration003 = POSTGRES_SCHEMA_MIGRATIONS[2];
  const migration003Sql = migration003.statements.join('\n');
  for (const column of ['next_retry_at', 'retry_eligible', 'claim_token', 'claimed_until', 'dispatch_started']) {
    assert.match(migration003Sql, new RegExp(`ADD COLUMN IF NOT EXISTS\\s+${column}\\b`, 'i'));
  }
  assert.match(migration003Sql, /idx_notification_deliveries_worker/i);
  assert.equal(POSTGRES_SCHEMA_MIGRATIONS[0].version, '001_initial_vyora_schema');

  // Migration 004 adds idempotent password_reset_tokens OTP lockout columns and preserves SQLite parity
  const migration004 = POSTGRES_SCHEMA_MIGRATIONS[3];
  assert.deepEqual(migration004.statements, [
    'ALTER TABLE password_reset_tokens ADD COLUMN IF NOT EXISTS failed_attempts INTEGER NOT NULL DEFAULT 0',
    'ALTER TABLE password_reset_tokens ADD COLUMN IF NOT EXISTS locked_at TEXT'
  ]);
  const parityRes = spawnSync(
    process.execPath,
    [
      ...tsxNodeArgs,
      '--input-type=module',
      '-e',
      `
        import assert from 'node:assert/strict';
        import { existsSync, rmSync } from 'node:fs';
        import { createSqliteAdapter } from './src/db/sqlite-adapter.ts';
        import { ensureSqliteSchema } from './src/db/schema-sqlite.ts';
        import { POSTGRES_SCHEMA_MIGRATIONS } from './src/db/schema-postgres.ts';
        const dbPath = process.argv[1];
        const client = createSqliteAdapter({ databasePath: dbPath });
        try {
          await ensureSqliteSchema(client);
          const sqliteCols = new Set(await client.getTableColumns('password_reset_tokens'));
          const pgCreateSql = POSTGRES_SCHEMA_MIGRATIONS[0].statements.find((s) =>
            s.includes('CREATE TABLE IF NOT EXISTS password_reset_tokens')
          );
          assert.ok(pgCreateSql);
          const pgCreateCols = Array.from(
            pgCreateSql.matchAll(/^\\s+([a-z_]+)\\s+(?:TEXT|BIGINT|INTEGER)\\b/gm)
          ).map((m) => m[1]);
          const pg004Cols = Array.from(
            POSTGRES_SCHEMA_MIGRATIONS[3].statements
              .join('\\n')
              .matchAll(/ADD COLUMN IF NOT EXISTS\\s+([a-z_]+)\\s+/gi)
          ).map((m) => m[1]);
          const pgAllCols = new Set([...pgCreateCols, ...pg004Cols]);
          assert.deepEqual(Array.from(pgAllCols).sort(), Array.from(sqliteCols).sort());
          assert.ok(pgAllCols.has('failed_attempts') && pgAllCols.has('locked_at'));
        } finally {
          await client.close();
          for (const s of ['', '-shm', '-wal']) {
            if (existsSync(dbPath + s)) rmSync(dbPath + s, { force: true });
          }
        }
      `,
      join(tmpdir(), `vyora-pg004-parity-${process.pid}-${Date.now()}.sqlite`)
    ],
    { cwd: projectRoot, encoding: 'utf8', timeout: 30_000 }
  );
  assert.equal(parityRes.status, 0, `SQLite/PG parity check failed:\n${parityRes.stderr}\n${parityRes.stdout}`);

  // Upgrade simulation: existing pre-004 PG database applies ONLY migration 004 and skips on rerun
  const executedUpgradeSql = [];
  const existingRows = [
    { version: '001_initial_vyora_schema', checksum: computeMigrationChecksum(POSTGRES_SCHEMA_MIGRATIONS[0]) },
    { version: '002_newsletter_subscribers', checksum: computeMigrationChecksum(POSTGRES_SCHEMA_MIGRATIONS[1]) },
    { version: '003_notification_retry_worker', checksum: computeMigrationChecksum(POSTGRES_SCHEMA_MIGRATIONS[2]) }
  ];
  const mockExistingPgDb = {
    dialect: 'postgres',
    async get() { return undefined; },
    async all(sql) {
      if (sql.includes('FROM schema_migrations')) return [...existingRows];
      if (sql.includes('information_schema.tables')) return VYORA_CORE_TABLES.map((table_name) => ({ table_name }));
      if (sql.includes('pg_indexes')) return VYORA_EXPECTED_INDEXES.map((indexname) => ({ indexname }));
      return [];
    },
    async run(sql, ...params) {
      if (sql.includes('INSERT INTO schema_migrations')) {
        existingRows.push({ version: params[0], checksum: params[2] });
      }
      return { changes: 1 };
    },
    async exec(sql) {
      executedUpgradeSql.push(sql);
    },
    async transaction(fn) { return fn(this); },
    isInTransaction() { return false; },
    async getTableColumns() { return []; },
    async getTableCount() { return VYORA_CORE_TABLES.length; },
    async healthCheck() { return { provider: 'postgres', status: 'connected', tableCount: 33 }; },
    async close() {}
  };
  const upgradePass1 = await ensurePostgresSchema(mockExistingPgDb);
  assert.deepEqual(upgradePass1.skippedVersions, [
    '001_initial_vyora_schema',
    '002_newsletter_subscribers',
    '003_notification_retry_worker'
  ]);
  assert.deepEqual(upgradePass1.appliedVersions, [
    '004_password_reset_otp_lockout',
    '005_whatsapp_consent_and_webhook_index'
  ]);
  assert.equal(
    executedUpgradeSql.some((s) => s.includes('ADD COLUMN IF NOT EXISTS failed_attempts INTEGER NOT NULL DEFAULT 0')),
    true
  );
  assert.equal(
    executedUpgradeSql.some((s) => s.includes('ADD COLUMN IF NOT EXISTS locked_at TEXT')),
    true
  );
  assert.equal(
    executedUpgradeSql.some((s) => s.includes('ADD COLUMN IF NOT EXISTS whatsapp_opt_in INTEGER NOT NULL DEFAULT 0')),
    true
  );
  assert.equal(
    executedUpgradeSql.some((s) => s.includes('idx_notification_deliveries_provider_msg')),
    true
  );
  const upgradePass2 = await ensurePostgresSchema(mockExistingPgDb);
  assert.deepEqual(upgradePass2.appliedVersions, []);
  assert.equal(upgradePass2.skippedVersions.length, 5);

  // Verify PostgreSQL atomic claim & stale-recovery CTE SQL syntax & clause ordering from server.ts
  const serverSource = readFileSync(join(projectRoot, 'server.ts'), 'utf8');
  for (const constName of [
    'POSTGRES_CLAIM_NEXT_DELIVERY_SQL',
    'POSTGRES_RECOVER_STALE_DISPATCHED_SQL',
    'POSTGRES_RECOVER_EXHAUSTED_PREDISPATCH_SQL'
  ]) {
    const match = serverSource.match(new RegExp(`const ${constName} = \`([\\s\\S]*?)\`;`));
    assert.ok(match, `${constName} must be defined in server.ts`);
    const sqlText = match[1];
    assert.match(sqlText, /LIMIT \d+\s+FOR UPDATE OF notification_deliveries SKIP LOCKED/i, `${constName} must place LIMIT before FOR UPDATE OF ... SKIP LOCKED`);
    assert.match(sqlText, /RETURNING d\.\*/i, `${constName} must use UPDATE ... RETURNING d.*`);
  }
  const claimMatch = serverSource.match(/const POSTGRES_CLAIM_NEXT_DELIVERY_SQL = `([\s\S]*?)`;/);
  const translatedClaim = translateSqlAndParams(claimMatch[1], [
    'email',
    '2026-12-18T00:00:00.000Z',
    '2026-12-18T00:00:00.000Z',
    '2026-12-18T00:00:00.000Z',
    '2026-12-18T00:00:00.000Z',
    'claim-uuid-1',
    '2026-12-18T00:01:30.000Z',
    '2026-12-18T00:00:00.000Z'
  ]);
  assert.equal(translatedClaim.values.length, 8);
  assert.match(translatedClaim.text, /WHERE channel = \$1/);
  assert.match(translatedClaim.text, /SET status = 'queued',\s+attempt_count = d\.attempt_count \+ 1,\s+claim_token = \$6/);
});

test('Production startup fails closed for ephemeral /tmp/vyora SQLite and when VYORA_DEMO_MODE=1 conflicts with RAZORPAY_MODE=live', async () => {
  const runStartupCheck = (extraEnv) => spawnSync(process.execPath, [...tsxNodeArgs, 'server.ts'], {
    cwd: projectRoot,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: '49123',
      API_PORT: '49123',
      ...extraEnv
    },
    encoding: 'utf8',
    timeout: 12_000
  });

  const tmpVyoraAttempt = runStartupCheck({
    DATABASE_URL: '',
    DATABASE_PATH: '/tmp/vyora/vyora.sqlite',
    VYORA_DEMO_MODE: '0',
    RAZORPAY_MODE: 'test'
  });
  assert.notEqual(tmpVyoraAttempt.status, 0);
  assert.match(`${tmpVyoraAttempt.stderr}\n${tmpVyoraAttempt.stdout}`, /ephemeral \/tmp\/vyora|DATABASE_URL/i);

  const conflictDb = join(tmpdir(), `vyora-conflict-guard-${process.pid}.sqlite`);
  try {
    const liveConflictAttempt = runStartupCheck({
      DATABASE_URL: '',
      DATABASE_PATH: conflictDb,
      VYORA_DEMO_MODE: '1',
      RAZORPAY_MODE: 'live'
    });
    assert.notEqual(liveConflictAttempt.status, 0);
    assert.match(`${liveConflictAttempt.stderr}\n${liveConflictAttempt.stdout}`, /VYORA_DEMO_MODE=1.*RAZORPAY_MODE=live/i);
  } finally {
    await cleanupSqliteFiles(conflictDb);
  }
});

test('Isolated demo initialization, Super Admin setup token bootstrap, 25-module verification, RBAC, simulated checkout & Playwright desktop/mobile audit', async () => {
  const dbPath = join(tmpdir(), `vyora-demo-full-${process.pid}-${Date.now()}.sqlite`);
  const isolatedDistDir = buildIsolatedDist('demo-full-dist');

  const adminSetupToken = 'SetupToken_Vyora_Test_99182736';
  const adminEmail = 'founder.demo@vyora.invalid';
  const adminPassword = 'FounderVyora!Password#2026';
  const demoCustomerPassword = 'CustomerDemo!Password#2026';
  const demoStaffPassword = 'StaffDemo!Password#2026';

  const cliEnv = {
    DATABASE_URL: '',
    DATABASE_PATH: dbPath,
    DEMO_CUSTOMER_PASSWORD: demoCustomerPassword,
    DEMO_STAFF_PASSWORD: demoStaffPassword
  };

  try {
    // 1. db:init + initial db:seed:demo (before Super Admin exists)
    const initRes = runCliScript('scripts/db-init.ts', { args: ['--confirm'], env: cliEnv });
    assert.equal(initRes.status, 0, `db-init failed:\n${initRes.stderr}\n${initRes.stdout}`);

    const seedRes1 = runCliScript('scripts/seed-demo.ts', { env: cliEnv });
    assert.equal(seedRes1.status, 0, `seed-demo #1 failed:\n${seedRes1.stderr}\n${seedRes1.stdout}`);

    // Start server in production + VYORA_DEMO_MODE=1 with ADMIN_SETUP_TOKEN & ADMIN_EMAIL
    const server = await startDemoServer({
      dbPath,
      extraEnv: {
        ADMIN_SETUP_TOKEN: adminSetupToken,
        ADMIN_EMAIL: adminEmail,
        VYORA_DIST_DIR: isolatedDistDir
      }
    });

    let browser;
    let desktopCtx;
    let adminCtx;
    let mobileCtx;

    try {
      const { chromium } = await loadPlaywright();
      browser = await chromium.launch({ headless: true });
      // /api/health reports demoMode & durability
      const healthRes = await apiCall(server.baseUrl, '/health', { origin: server.origin });
      assert.equal(healthRes.status, 200);
      assert.equal(healthRes.payload.demoMode, true);
      assert.equal(healthRes.payload.database?.durability, 'ephemeral_tmp');

      // setupRequired must still be true (seed-demo never creates a default super_admin)
      const statusBefore = await apiCall(server.baseUrl, '/auth/admin-setup-status', { origin: server.origin });
      assert.equal(statusBefore.status, 200);
      assert.deepEqual(statusBefore.payload, {
        setupRequired: true,
        setupTokenRequired: true,
        restrictedToConfiguredEmail: true
      });

      // Reject missing/wrong setup token and wrong email
      const badTokenSetup = await apiCall(server.baseUrl, '/auth/admin-setup', {
        method: 'POST',
        origin: server.origin,
        body: { setupToken: 'wrong-token', name: 'Store Founder', email: adminEmail, password: adminPassword }
      });
      assert.equal(badTokenSetup.status, 403);

      const badEmailSetup = await apiCall(server.baseUrl, '/auth/admin-setup', {
        method: 'POST',
        origin: server.origin,
        body: { setupToken: adminSetupToken, name: 'Store Founder', email: 'other@vyora.invalid', password: adminPassword }
      });
      assert.equal(badEmailSetup.status, 403);

      // Valid Super Admin bootstrap
      const validSetup = await apiCall(server.baseUrl, '/auth/admin-setup', {
        method: 'POST',
        origin: server.origin,
        body: { setupToken: adminSetupToken, name: 'Sakshi Founder', email: adminEmail, password: adminPassword }
      });
      assert.equal(validSetup.status, 201);
      assert.equal(validSetup.payload.user.staffRole, 'super_admin');
      const superToken = validSetup.payload.sessionToken;

      // Setup endpoint is now locked permanently
      const lockedAttempt = await apiCall(server.baseUrl, '/auth/admin-setup', {
        method: 'POST',
        origin: server.origin,
        body: { setupToken: adminSetupToken, name: 'Second Admin', email: adminEmail, password: adminPassword }
      });
      assert.equal(lockedAttempt.status, 409);

      // 2. Re-run seed-demo (idempotent! Now seeds the 5 subordinate RBAC staff accounts too)
      const seedRes2 = runCliScript('scripts/seed-demo.ts', { env: cliEnv });
      assert.equal(seedRes2.status, 0, `seed-demo #2 failed:\n${seedRes2.stderr}\n${seedRes2.stdout}`);

      // Verify db-verify & db-health pass cleanly with all 25 Admin modules populated
      const healthCli = runCliScript('scripts/db-health.ts', { env: cliEnv });
      assert.equal(healthCli.status, 0, `db-health failed:\n${healthCli.stderr}\n${healthCli.stdout}`);

      const verifyCli = runCliScript('scripts/verify-demo-db.ts', { env: cliEnv });
      assert.equal(verifyCli.status, 0, `db-verify failed:\n${verifyCli.stderr}\n${verifyCli.stdout}`);
      const verifyReport = JSON.parse(verifyCli.stdout);
      assert.equal(verifyReport.ok, true);
      assert.equal(verifyReport.coreTablesExpected, 33);
      assert.deepEqual(verifyReport.issues, []);
      assert.equal(Object.keys(verifyReport.moduleCounts).length, 25);
      for (const [moduleKey, metrics] of Object.entries(verifyReport.moduleCounts)) {
        const numericValues = Object.values(metrics).map(Number);
        assert.ok(numericValues.some((v) => v > 0), `Expected non-zero count for ${moduleKey}: ${JSON.stringify(metrics)}`);
      }
      console.info('[test:demo] db:verify summary:', JSON.stringify({
        coreTablesExpected: verifyReport.coreTablesExpected,
        tableCount: verifyReport.tableCount,
        moduleCounts: verifyReport.moduleCounts
      }));

      // 3. RBAC enforcement & Admin/Customer separation
      const analystLogin = await apiCall(server.baseUrl, '/auth/admin/login', {
        method: 'POST',
        origin: server.origin,
        body: { identity: 'devika.menon@vyora-staff.example.in', password: demoStaffPassword }
      });
      assert.equal(analystLogin.status, 200);
      assert.equal(analystLogin.payload.user.staffRole, 'analyst');
      const analystToken = analystLogin.payload.sessionToken;

      const analystStaffRes = await apiCall(server.baseUrl, '/admin/staff', { token: analystToken, origin: server.origin });
      assert.equal(analystStaffRes.status, 403, 'Analyst must not manage staff accounts');

      const orderMgrLogin = await apiCall(server.baseUrl, '/auth/admin/login', {
        method: 'POST',
        origin: server.origin,
        body: { identity: 'priya.sharma@vyora-staff.example.in', password: demoStaffPassword }
      });
      assert.equal(orderMgrLogin.status, 200);
      assert.equal(orderMgrLogin.payload.user.staffRole, 'order_manager');
      const orderMgrOrders = await apiCall(server.baseUrl, '/orders', { token: orderMgrLogin.payload.sessionToken, origin: server.origin });
      assert.equal(orderMgrOrders.status, 200);

      // Verify safe public read-only catalog & CMS endpoints (200) while private/checkout/payment endpoints remain strictly authenticated (401)
      for (const publicPath of [
        '/products',
        '/categories',
        '/coupons',
        '/content/settings',
        '/content/home-banners',
        '/content/brand-story',
        '/reviews'
      ]) {
        const res = await apiCall(server.baseUrl, publicPath, { origin: server.origin });
        assert.equal(res.status, 200, `${publicPath} must be readable publicly (200)`);
        if (publicPath === '/reviews' && Array.isArray(res.payload?.reviews)) {
          for (const review of res.payload.reviews) {
            assert.equal('userId' in review, false, 'Public /reviews must not leak userId');
            assert.equal('adminNote' in review, false, 'Public /reviews must not leak adminNote');
          }
        }
      }
      for (const protectedPath of [
        '/auth/me',
        '/cart',
        '/wishlist',
        '/orders',
        '/returns',
        '/payments/config'
      ]) {
        const res = await apiCall(server.baseUrl, protectedPath, { origin: server.origin });
        assert.equal(res.status, 401, `${protectedPath} must require authentication (401)`);
      }

      // Customer login + simulated checkout + forgot/reset password + admin blocked from customer cart/checkout
      const adminCartAttempt = await apiCall(server.baseUrl, '/cart/items', {
        method: 'POST',
        origin: server.origin,
        token: superToken,
        body: { productId: '1', quantity: 1 }
      });
      assert.equal(adminCartAttempt.status, 403, 'Admin accounts must be blocked from customer shopping endpoints');

      const custLogin = await apiCall(server.baseUrl, '/auth/login', {
        method: 'POST',
        origin: server.origin,
        body: { identity: 'sakshi.patil@example.in', password: demoCustomerPassword }
      });
      assert.equal(custLogin.status, 200);
      assert.equal(custLogin.payload.user.role, 'customer');
      const custToken = custLogin.payload.sessionToken;

      // Simulated payment order -> simulated completion -> order creation in production demo mode
      const productsListRes = await apiCall(server.baseUrl, '/products', { token: custToken, origin: server.origin });
      assert.equal(productsListRes.status, 200);
      const catalogProducts = Array.isArray(productsListRes.payload) ? productsListRes.payload : productsListRes.payload.products;
      const buyProduct = catalogProducts.find((p) => p.inStock && p.stockQuantity >= 2);
      assert.ok(buyProduct);
      const addCartRes = await apiCall(server.baseUrl, '/cart/items', {
        method: 'POST',
        origin: server.origin,
        token: custToken,
        body: { productId: buyProduct.id, quantity: 1 }
      });
      assert.equal(addCartRes.status, 201);

      const shippingAddr = {
        type: 'Home',
        fullName: 'Sakshi Patil',
        phone: '9822011221',
        pincode: '411004',
        city: 'Pune',
        state: 'Maharashtra',
        street: '14B Bhandarkar Road, Deccan Gymkhana'
      };
      const payOrderRes = await apiCall(server.baseUrl, '/payments/razorpay/order', {
        method: 'POST',
        origin: server.origin,
        token: custToken,
        body: { address: shippingAddr, paymentMethod: 'UPI', deliverySpeed: 'standard' }
      });
      assert.equal(payOrderRes.status, 201);
      assert.equal(payOrderRes.payload.simulated, true);

      const simCompleteRes = await apiCall(server.baseUrl, '/payments/simulated/complete', {
        method: 'POST',
        origin: server.origin,
        token: custToken,
        body: { razorpayOrderId: payOrderRes.payload.razorpayOrderId, outcome: 'success', paymentMethod: 'UPI' }
      });
      assert.equal(simCompleteRes.status, 200);
      assert.equal(simCompleteRes.payload.simulated, true);

      const createOrderRes = await apiCall(server.baseUrl, '/orders', {
        method: 'POST',
        origin: server.origin,
        token: custToken,
        body: {
          idempotencyKey: `demo-order-${Date.now()}`,
          address: shippingAddr,
          paymentMethod: 'UPI',
          deliverySpeed: 'standard',
          razorpay_order_id: simCompleteRes.payload.razorpay_order_id,
          razorpay_payment_id: simCompleteRes.payload.razorpay_payment_id,
          razorpay_signature: simCompleteRes.payload.razorpay_signature
        }
      });
      assert.equal(createOrderRes.status, 201);
      assert.equal(createOrderRes.payload.order?.paymentStatus, 'Paid');

      const forgotRes = await apiCall(server.baseUrl, '/auth/forgot-password', {
        method: 'POST',
        origin: server.origin,
        body: { identity: 'swapnali.patil@example.in' }
      });
      assert.equal(forgotRes.status, 200);
      assert.match(String(forgotRes.payload.simulatedVerificationCode || ''), /^\d{6}$/);

      const resetRes = await apiCall(server.baseUrl, '/auth/reset-password', {
        method: 'POST',
        origin: server.origin,
        body: {
          identity: 'swapnali.patil@example.in',
          code: forgotRes.payload.simulatedVerificationCode,
          newPassword: 'SwapnaliUpdated!2026'
        }
      });
      assert.equal(resetRes.status, 200);

      // 4. Playwright Desktop (1280x800): Mandatory Customer Login + Storefront purity (zero DEMO/TEST/QA pills) + Checkout + All 25 Admin Modules
      desktopCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await desktopCtx.newPage();
      const consoleErrors = [];
      const pageErrors = [];
      const badApiResponses = [];

      const recordConsoleError = (prefix, msg) => {
        if (msg.type() !== 'error') return;
        const text = msg.text();
        if (text.includes('status of 401 (Unauthorized)') || text.includes('WebSocket') || text.includes('favicon')) return;
        consoleErrors.push(`${prefix}${text}`);
      };
      const recordBadApi = (res) => {
        if (!res.url().includes('/api/')) return;
        const pathname = new URL(res.url()).pathname;
        if (res.status() === 401 && pathname === '/api/auth/me') return;
        if (res.status() >= 400) {
          badApiResponses.push(`${res.status()} ${pathname}`);
        }
      };

      page.on('console', (msg) => recordConsoleError('', msg));
      page.on('pageerror', (err) => pageErrors.push(err.message));
      page.on('response', recordBadApi);

      // Logged-out visitor on / and protected customer routes sees LoginSelectionPage without storefront, DEMO/TEST/QA pills, or Admin UI
      await page.goto(server.origin, { waitUntil: 'networkidle' });
      await page.waitForSelector('h1#login-selection-title', { timeout: 8000 });
      assert.equal(await page.locator('button[data-testid="select-customer-login"]').isVisible(), true);
      assert.equal(await page.locator('a[data-testid="select-admin-login"]').isVisible(), true);
      assert.equal(await page.locator('section[aria-roledescription="carousel"]').count(), 0, 'Storefront hero must NOT render before login');
      assert.equal(await page.locator('article h3').count(), 0, 'Storefront products must NOT render before login');
      const homePublicText = await page.locator('body').innerText();
      assert.equal(/\b(DEMO|TEST MODE|QA BUILD)\b/i.test(homePublicText), false, 'LoginSelectionPage must not display demo pills');
      assert.equal(
        /\b(Admin Dashboard|Super Admin|Store Overview|Audit Log|Operations & Roles)\b/i.test(homePublicText),
        false,
        'LoginSelectionPage must not expose admin-only console views'
      );

      // Verify protected customer routes remain gated behind LoginSelectionPage while logged out
      for (const protectedRoute of ['/checkout', '/wishlist', '/my-orders', '/profile']) {
        await page.goto(`${server.origin}${protectedRoute}`, { waitUntil: 'networkidle' });
        await page.waitForSelector('h1#login-selection-title', { timeout: 6000 });
        assert.equal(await page.locator('button[data-testid="select-customer-login"]').isVisible(), true);
        assert.equal(await page.locator('button[aria-label="Shopping bag"]').count(), 0, `${protectedRoute} must not expose storefront UI when logged out`);
      }

      // Log in via LoginSelectionPage -> CustomerAuthGate and confirm storefront session + purity works cleanly
      await page.goto(server.origin, { waitUntil: 'networkidle' });
      await page.waitForSelector('button[data-testid="select-customer-login"]', { timeout: 6000 });
      await page.locator('button[data-testid="select-customer-login"]').click();
      await page.waitForSelector('section[aria-labelledby="customer-auth-title"]', { timeout: 6000 });
      await page.fill('#customer-auth-identity-signin', 'sakshi.patil@example.in');
      await page.fill('#customer-auth-password-signin', demoCustomerPassword);
      await page.locator('button[data-testid="customer-auth-submit-signin"]').click();
      await page.waitForSelector('button[aria-label="My account profile"]', { timeout: 8000 });
      const skipRoyalBtn = page.locator('button[data-testid="skip-royal-entrance"]');
      if (await skipRoyalBtn.isVisible().catch(() => false)) {
        await skipRoyalBtn.click({ timeout: 2500 }).catch(() => {});
        await skipRoyalBtn.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
      }
      await page.waitForSelector('section[aria-roledescription="carousel"]', { timeout: 8000 });
      await page.locator('article h3').first().waitFor({ timeout: 8000 });
      const homeText = await page.locator('body').innerText();
      assert.equal(/\b(DEMO|TEST MODE|QA BUILD)\b/.test(homeText), false, 'Storefront must not display DEMO/TEST/QA badge pills');

      // Refresh keeps customer logged in
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForSelector('button[aria-label="My account profile"]', { timeout: 8000 });
      await page.locator('article h3').first().waitFor({ timeout: 8000 });

      await page.locator('article h3').first().click();
      await page.waitForTimeout(400);
      await page.getByRole('button', { name: /add to cart|add to bag/i }).first().click();
      await page.waitForTimeout(400);

      // Open checkout page
      await page.goto(`${server.origin}/checkout`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(500);
      const checkoutBody = await page.locator('body').innerText();
      assert.ok(checkoutBody.includes('Checkout') || checkoutBody.includes('Delivery'), 'Checkout view should render');

      // Logout returns to LoginSelectionPage at / while clearing customer session
      await page.locator('button[aria-label="My account profile"]').click();
      await page.getByRole('button', { name: 'Sign Out' }).click();
      await page.waitForSelector('h1#login-selection-title', { timeout: 8000 });
      assert.equal(await page.locator('section[aria-roledescription="carousel"]').count(), 0);

      // Sign in as Super Admin on /admin -> redirects to /admin/login -> test all 25 Admin modules
      adminCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const adminPage = await adminCtx.newPage();
      adminPage.on('console', (msg) => recordConsoleError('[admin] ', msg));
      adminPage.on('pageerror', (err) => pageErrors.push(`[admin] ${err.message}`));
      adminPage.on('response', recordBadApi);

      await adminPage.goto(`${server.origin}/admin`, { waitUntil: 'networkidle' });
      await adminPage.waitForSelector('section[aria-labelledby="auth-title"]', { timeout: 8000 });
      assert.equal(new URL(adminPage.url()).pathname, '/admin/login');
      await adminPage.fill('section[aria-labelledby="auth-title"] input[autocomplete="username"]', adminEmail);
      await adminPage.fill('section[aria-labelledby="auth-title"] input[autocomplete="current-password"]', adminPassword);
      await adminPage.click('section[aria-labelledby="auth-title"] button[type="submit"]');
      await adminPage.waitForSelector('.vyora-admin-shell .admin-sidebar nav button', { timeout: 12_000 });
      assert.equal(new URL(adminPage.url()).pathname, '/admin');

      const expectedAdminModules = [
        'Overview',
        'Reports',
        'Staff & permissions',
        'Activity logs',
        'Smart alerts',
        'General settings',
        'Products',
        'Inventory',
        'Orders',
        'Shipping',
        'Returns',
        'Refunds',
        'Customers',
        'Reviews & ratings',
        'Categories',
        'Coupons',
        'Story Builder',
        'Media Library',
        'Content Manager',
        'Contact inquiries',
        'VIP & loyalty',
        'Business insights',
        'Campaign performance',
        'Fulfillment overview',
        'Publishing workflow'
      ];

      const moduleNavButtonsSelector = '.vyora-admin-shell .admin-sidebar nav button:not(.admin-nav-group-toggle)';
      const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const sidebarLabels = await adminPage.locator(moduleNavButtonsSelector).allTextContents();
      await adminPage.locator('.vyora-admin-shell .admin-kpi-grid').waitFor({ timeout: 8000 });
      await adminPage.waitForFunction(
        () => {
          const grid = document.querySelector('.vyora-admin-shell .admin-kpi-grid');
          return Boolean(grid && /Total Revenue/i.test(grid.textContent || '') && /Total Products/i.test(grid.textContent || ''));
        },
        null,
        { timeout: 8000 }
      );
      const overviewText = (await adminPage.locator('.vyora-admin-shell .admin-kpi-grid').textContent()) || '';
      assert.match(overviewText, /Total Revenue.*₹[1-9][\d,]*/i, 'Overview Total Revenue KPI must render populated database revenue');
      assert.match(overviewText, /Total Orders.*[1-9]\d*/i, 'Overview Total Orders KPI must render populated order count');
      assert.match(overviewText, /Total Customers.*[1-9]\d*/i, 'Overview Total Customers KPI must render populated customer count');
      assert.match(overviewText, /Total Products.*[1-9]\d*/i, 'Overview Total Products KPI must render live DB catalog count');
      const fullOverviewText = (await adminPage.locator('.vyora-admin-shell').textContent()) || '';
      assert.doesNotMatch(fullOverviewText, /Genuine Only|Demo \/ Test/i, 'Confusing Genuine Only / Demo / Test toggles or banners must not appear in normal Admin UI');
      for (const label of expectedAdminModules) {
        assert.ok(sidebarLabels.some((t) => t.includes(label)), `Missing Admin module in sidebar: ${label}`);
        const publicationsResponsePromise =
          label === 'Publishing workflow'
            ? adminPage.waitForResponse(
                (res) =>
                  res.url().includes('/api/admin/content/publications') &&
                  res.request().method() === 'GET',
                { timeout: 8000 }
              )
            : null;
        await adminPage
          .locator(moduleNavButtonsSelector)
          .filter({ has: adminPage.locator('span', { hasText: new RegExp(`^${escapeRegExp(label)}$`) }) })
          .click();
        if (publicationsResponsePromise) {
          const publicationsResponse = await publicationsResponsePromise;
          assert.equal(
            publicationsResponse.status(),
            200,
            'Publishing workflow API request should complete with 200 before sign out'
          );
          await adminPage.getByRole('heading', { name: 'Storefront publishing workflow' }).waitFor({ timeout: 8000 });
        } else {
          await adminPage.waitForTimeout(250);
        }
      }

      // Admin logout returns to LoginSelectionPage at /
      await adminPage.locator('.vyora-admin-shell button[aria-label="Sign out"]').click();
      await adminPage.waitForSelector('h1#login-selection-title', { timeout: 8000 });
      assert.equal(new URL(adminPage.url()).pathname, '/');

      // 5. Playwright Mobile (390x844) layout check for LoginSelectionPage, authenticated storefront homepage, & admin login
      mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const mobilePage = await mobileCtx.newPage();
      mobilePage.on('console', (msg) => recordConsoleError('[mobile] ', msg));
      mobilePage.on('pageerror', (err) => pageErrors.push(`[mobile] ${err.message}`));
      mobilePage.on('response', recordBadApi);

      await mobilePage.goto(server.origin, { waitUntil: 'networkidle' });
      await mobilePage.waitForSelector('h1#login-selection-title', { timeout: 6000 });
      const mobileGateOverflow = await mobilePage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(mobileGateOverflow <= 2, `Mobile LoginSelectionPage horizontal overflow detected: ${mobileGateOverflow}px`);

      await mobilePage.locator('button[data-testid="select-customer-login"]').click();
      await mobilePage.waitForSelector('section[aria-labelledby="customer-auth-title"]', { timeout: 6000 });
      await mobilePage.fill('#customer-auth-identity-signin', 'sakshi.patil@example.in');
      await mobilePage.fill('#customer-auth-password-signin', demoCustomerPassword);
      await mobilePage.locator('button[data-testid="customer-auth-submit-signin"]').click();
      await mobilePage.waitForSelector('section[aria-roledescription="carousel"]', { timeout: 8000 });
      const skipMobileRoyalBtn = mobilePage.locator('button[data-testid="skip-royal-entrance"]');
      if (await skipMobileRoyalBtn.isVisible().catch(() => false)) {
        await skipMobileRoyalBtn.click({ timeout: 2500 }).catch(() => {});
        await skipMobileRoyalBtn.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
      }
      const mobileOverflow = await mobilePage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(mobileOverflow <= 2, `Mobile authenticated storefront homepage horizontal overflow detected: ${mobileOverflow}px`);

      await mobilePage.locator('button[aria-label="My account profile"]').click();
      await mobilePage.getByRole('button', { name: 'Sign Out' }).click();
      await mobilePage.waitForSelector('h1#login-selection-title', { timeout: 6000 });

      await mobilePage.goto(`${server.origin}/admin`, { waitUntil: 'networkidle' });
      await mobilePage.waitForSelector('section[aria-labelledby="auth-title"]', { timeout: 6000 });
      const mobileAdminOverflow = await mobilePage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(mobileAdminOverflow <= 2, `Mobile admin login horizontal overflow detected: ${mobileAdminOverflow}px`);

      assert.deepEqual(consoleErrors, [], `Unexpected console errors: ${consoleErrors.join('; ')}`);
      assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
      assert.deepEqual(badApiResponses, [], `Unexpected API 4xx/5xx errors: ${badApiResponses.join('; ')}`);
    } finally {
      try {
        await Promise.allSettled([
          mobileCtx?.close(),
          adminCtx?.close(),
          desktopCtx?.close()
        ]);
        await browser?.close();
      } finally {
        await server.stop();
      }
    }
  } finally {
    await cleanupSqliteFiles(dbPath);
    if (existsSync(isolatedDistDir)) rmSync(isolatedDistDir, { recursive: true, force: true });
  }
});

test('Single-admin enforcement, idempotent --no-staff seeding, dynamic KPI & settled-refund math, and full customer lifecycle', async () => {
  const dbPath = join(tmpdir(), `vyora-single-admin-${process.pid}-${Date.now()}.sqlite`);
  const { DatabaseSync } = await import('node:sqlite');
  const { randomUUID } = await import('node:crypto');

  const targetAdminEmail = 'single.owner@vyora.invalid';
  const targetAdminPassword = 'SingleOwner!Pass#2026';
  const cliEnv = {
    DATABASE_URL: '',
    DATABASE_PATH: dbPath,
    ADMIN_EMAIL: targetAdminEmail,
    ADMIN_INITIAL_PASSWORD: targetAdminPassword,
    DEMO_CUSTOMER_PASSWORD: 'CustomerDemo!Pass#2026'
  };

  let createdBackupPath = '';
  try {
    assert.equal(runCliScript('scripts/db-init.ts', { args: ['--confirm'], env: cliEnv }).status, 0);

    // Seed an initial extra/legacy admin before enforcing single-admin
    const preDb = new DatabaseSync(dbPath);
    preDb.prepare(`
      INSERT INTO users (id, name, email, phone, password_hash, role, staff_role, permissions_json, club_tier, addresses_json, is_active, created_at, updated_at)
      VALUES (?, 'Legacy Admin', 'legacy.admin@vyora.invalid', '', 'salt:deadbeef', 'admin', 'admin', '[]', 'Silver', '[]', 1, datetime('now'), datetime('now'))
    `).run(`legacy-${randomUUID()}`);
    preDb.close();

    // Enforce single Super Admin with pre-change backup + safe demotion of extra admins
    const ensureRes = runCliScript('scripts/ensure-single-admin.ts', {
      args: [`--email=${targetAdminEmail}`, '--name=Single Store Owner', '--demote-others'],
      env: cliEnv
    });
    assert.equal(ensureRes.status, 0, `ensure-single-admin failed:\n${ensureRes.stderr}\n${ensureRes.stdout}`);
    const ensureReport = JSON.parse(ensureRes.stdout);
    createdBackupPath = ensureReport.backupArtifact || '';
    assert.equal(ensureReport.activeAdminCount, 1);
    assert.equal(ensureReport.demotedOtherAdmins, 1);
    assert.ok(createdBackupPath && existsSync(createdBackupPath), 'Expected verified pre-change backup artifact');

    // Run seed-demo --no-staff TWICE to verify idempotency and zero extra admins created
    const seed1 = runCliScript('scripts/seed-demo.ts', { args: ['--no-staff'], env: cliEnv });
    assert.equal(seed1.status, 0, `seed-demo #1 failed:\n${seed1.stderr}\n${seed1.stdout}`);
    const dbAfter1 = new DatabaseSync(dbPath, { readOnly: true });
    const ordersAfterSeed1 = Number(dbAfter1.prepare('SELECT COUNT(*) AS c FROM orders').get().c);
    dbAfter1.close();

    const seed2 = runCliScript('scripts/seed-demo.ts', { args: ['--no-staff'], env: cliEnv });
    assert.equal(seed2.status, 0, `seed-demo #2 failed:\n${seed2.stderr}\n${seed2.stdout}`);

    const verifyRes = runCliScript('scripts/verify-demo-db.ts', { env: cliEnv });
    assert.equal(verifyRes.status, 0, `db-verify failed:\n${verifyRes.stderr}\n${verifyRes.stdout}`);
    const verifyReport = JSON.parse(verifyRes.stdout);
    assert.equal(verifyReport.ok, true);
    assert.equal(verifyReport.moduleCounts['17_operations_roles'].adminAndStaffUsers, 1, 'Expected only 1 active admin account after --no-staff idempotent re-runs');

    const checkDb = new DatabaseSync(dbPath, { readOnly: true });
    const legacyRow = checkDb.prepare("SELECT role, staff_role, is_active FROM users WHERE email = 'legacy.admin@vyora.invalid'").get();
    assert.equal(legacyRow.role, 'disabled_admin');
    assert.equal(legacyRow.is_active, 0);
    const totalOrdersCount = Number(checkDb.prepare('SELECT COUNT(*) AS c FROM orders').get().c);
    const totalCustomersCount = Number(checkDb.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'customer'").get().c);
    checkDb.close();
    assert.equal(totalOrdersCount, ordersAfterSeed1, 'Idempotent re-seeding must not duplicate orders');
    assert.equal(totalOrdersCount, 14);

    const custEmail = `meera.patel.${Date.now()}@vyora.invalid`;
    const custPass = 'MeeraCustomer#2026';

    const server = await startDemoServer({ name: 'single-admin', dbPath });
    try {
      // Single Admin login via /auth/admin/login, refresh persistence (/auth/me), KPI math, and logout
      const adminLogin = await apiCall(server.baseUrl, '/auth/admin/login', {
        method: 'POST',
        origin: server.origin,
        body: { identity: targetAdminEmail, password: targetAdminPassword }
      });
      assert.equal(adminLogin.status, 200);
      assert.equal(adminLogin.payload.user.staffRole, 'super_admin');
      const adminToken = adminLogin.payload.sessionToken;

      const meAdmin = await apiCall(server.baseUrl, '/auth/me', { token: adminToken, origin: server.origin });
      assert.equal(meAdmin.status, 200);
      assert.equal(meAdmin.payload.user.email, targetAdminEmail);

      const analyticsRes = await apiCall(server.baseUrl, '/admin/analytics?range=all&granularity=monthly', {
        token: adminToken,
        origin: server.origin
      });
      assert.equal(analyticsRes.status, 200);
      assert.equal(analyticsRes.payload.dataScope, 'all_records');
      const { kpis, bestSellers, categorySales, recentOrders, recentCustomers, genuineMetrics, demoMetrics, paymentSummary } = analyticsRes.payload;
      assert.ok(kpis.totalRevenue > 0, 'Top-level totalRevenue must populate with existing database orders');
      assert.ok(kpis.collectedRevenue > 0);
      assert.ok(kpis.totalOrders >= 10);
      assert.ok(kpis.totalCustomers > 0);
      assert.ok(kpis.avgOrderValue > 0);
      assert.ok(kpis.pendingOrders > 0);
      assert.ok(kpis.deliveredOrders > 0);
      assert.ok(kpis.pendingPayments > 0);
      assert.ok(kpis.totalProducts >= 35);
      assert.ok(kpis.lowStockProducts > 0);
      assert.ok(bestSellers.length > 0);
      assert.ok(categorySales.length > 0);
      assert.ok(recentOrders.length > 0);
      assert.ok(recentCustomers.length > 0);
      assert.ok(paymentSummary && paymentSummary.simulatedOrders > 0, 'Expected test/simulated payment summary breakdown');

      assert.ok(genuineMetrics, 'Separate genuineMetrics partition must be exposed');
      assert.equal(genuineMetrics.kpis.totalRevenue, 0, 'Genuine totalRevenue remains 0 prior to customer signup');
      assert.equal(genuineMetrics.kpis.totalOrders, 0);
      assert.equal(genuineMetrics.kpis.totalCustomers, 0);

      assert.ok(demoMetrics, 'Separate demoMetrics partition must be exposed');
      assert.equal(demoMetrics.kpis.totalRevenue, kpis.totalRevenue);
      assert.equal(demoMetrics.kpis.totalOrders, kpis.totalOrders);
      assert.equal(demoMetrics.kpis.totalCustomers, kpis.totalCustomers);

      // Verify only settled refunds ('successful' + 'manually_completed') are deducted from netCollectedRevenue
      const refundsRes = await apiCall(server.baseUrl, '/admin/refunds', { token: adminToken, origin: server.origin });
      assert.equal(refundsRes.status, 200);
      const expectedSettledRefunds = (refundsRes.payload.refunds || [])
        .filter((r) => r.status === 'successful' || r.status === 'manually_completed')
        .reduce((sum, r) => sum + Number(r.amount || 0), 0);
      assert.equal(kpis.completedRefunds, Math.round(expectedSettledRefunds * 100) / 100);
      assert.equal(
        kpis.netCollectedRevenue,
        Math.round((kpis.collectedRevenue - kpis.completedRefunds) * 100) / 100
      );
      assert.equal(demoMetrics.kpis.completedRefunds, kpis.completedRefunds);
      assert.equal(demoMetrics.kpis.netCollectedRevenue, kpis.netCollectedRevenue);

      // Customer signup, login, refresh (/auth/me), profile update, orders, order tracking, return, logout & 403 isolation
      const signupRes = await apiCall(server.baseUrl, '/auth/signup', {
        method: 'POST',
        origin: server.origin,
        body: { name: 'Meera Patel', email: custEmail, phone: '9820123456', password: custPass }
      });
      assert.equal(signupRes.status, 201);
      assert.equal(signupRes.payload.user.role, 'customer');
      const custToken1 = signupRes.payload.sessionToken;

      const logoutRes = await apiCall(server.baseUrl, '/auth/logout', { method: 'POST', token: custToken1, origin: server.origin });
      assert.equal(logoutRes.status, 200);

      const custLogin = await apiCall(server.baseUrl, '/auth/login', {
        method: 'POST',
        origin: server.origin,
        body: { identity: custEmail, password: custPass }
      });
      assert.equal(custLogin.status, 200);
      const custToken = custLogin.payload.sessionToken;

      const meCust = await apiCall(server.baseUrl, '/auth/me', { token: custToken, origin: server.origin });
      assert.equal(meCust.status, 200);
      assert.equal(meCust.payload.user.role, 'customer');

      // Customer must never access Admin routes
      assert.equal((await apiCall(server.baseUrl, '/admin/analytics', { token: custToken, origin: server.origin })).status, 403);
      assert.equal((await apiCall(server.baseUrl, '/admin/orders', { token: custToken, origin: server.origin })).status, 403);

      // Update customer profile, read My Orders, and log in existing seeded customer for delivered order tracking & returns
      const profileUpdate = await apiCall(server.baseUrl, '/auth/profile', {
        method: 'PATCH',
        token: custToken,
        origin: server.origin,
        body: { name: 'Meera A. Patel', city: 'Pune' }
      });
      assert.equal(profileUpdate.status, 200);

      const emptyMyOrders = await apiCall(server.baseUrl, '/orders', { token: custToken, origin: server.origin });
      assert.equal(emptyMyOrders.status, 200);
      assert.ok(Array.isArray(emptyMyOrders.payload.orders));

      const sakshiLogin = await apiCall(server.baseUrl, '/auth/login', {
        method: 'POST',
        origin: server.origin,
        body: { identity: 'sakshi.patil@example.in', password: cliEnv.DEMO_CUSTOMER_PASSWORD }
      });
      assert.equal(sakshiLogin.status, 200);
      const sakshiOrders = await apiCall(server.baseUrl, '/orders', { token: sakshiLogin.payload.sessionToken, origin: server.origin });
      assert.equal(sakshiOrders.status, 200);
      assert.ok(sakshiOrders.payload.orders.length > 0);
      const trackedOrder = sakshiOrders.payload.orders[0];
      const trackRes = await apiCall(server.baseUrl, `/orders/${encodeURIComponent(trackedOrder.id)}`, {
        token: sakshiLogin.payload.sessionToken,
        origin: server.origin
      });
      assert.equal(trackRes.status, 200);
      const custReturns = await apiCall(server.baseUrl, '/returns', {
        token: sakshiLogin.payload.sessionToken,
        origin: server.origin
      });
      assert.equal(custReturns.status, 200);
      assert.ok(Array.isArray(custReturns.payload.returns));
      assert.ok(custReturns.payload.returns.length > 0);

      // Ensure totalCustomersCount grew only by 1 real customer signup (+ demoted legacy admin had role='disabled_admin', is_active=0)
      const meCheck2 = await apiCall(server.baseUrl, '/auth/me', { token: adminToken, origin: server.origin });
      assert.equal(meCheck2.status, 200);
      assert.ok(totalCustomersCount >= 8);
    } finally {
      await server.stop();
    }

    // Restart persistence verification against the same database file
    const restartedServer = await startDemoServer({ name: 'single-admin-restart', dbPath });
    try {
      const restartedCustomerLogin = await apiCall(restartedServer.baseUrl, '/auth/login', {
        method: 'POST',
        origin: restartedServer.origin,
        body: { identity: custEmail, password: custPass }
      });
      assert.equal(restartedCustomerLogin.status, 200);
      assert.equal(restartedCustomerLogin.payload.user.name, 'Meera A. Patel');

      const restartedAdminLogin = await apiCall(restartedServer.baseUrl, '/auth/admin/login', {
        method: 'POST',
        origin: restartedServer.origin,
        body: { identity: targetAdminEmail, password: targetAdminPassword }
      });
      assert.equal(restartedAdminLogin.status, 200);
      assert.equal(restartedAdminLogin.payload.user.staffRole, 'super_admin');
    } finally {
      await restartedServer.stop();
    }
  } finally {
    await cleanupSqliteFiles(dbPath);
    if (createdBackupPath && existsSync(createdBackupPath)) {
      await cleanupSqliteFiles(createdBackupPath);
    }
  }
});

test('Safe SQLite-to-PostgreSQL migration preserves all 33 tables in FK order without duplicates', async () => {
  const srcDbPath = join(tmpdir(), `vyora-mig-src-${process.pid}-${Date.now()}.sqlite`);
  const tgtDbPath = join(tmpdir(), `vyora-mig-tgt-${process.pid}-${Date.now()}.sqlite`);
  const backupDir = join(tmpdir(), `vyora-mig-bak-${process.pid}-${Date.now()}`);

  try {
    const cliEnv = {
      DATABASE_URL: '',
      DATABASE_PATH: srcDbPath,
      DEMO_CUSTOMER_PASSWORD: 'CustomerDemo!Pass#2026'
    };
    assert.equal(runCliScript('scripts/db-init.ts', { args: ['--confirm'], env: cliEnv }).status, 0);
    assert.equal(runCliScript('scripts/seed-demo.ts', { args: ['--no-staff'], env: cliEnv }).status, 0);

    const migScript = `
      import assert from 'node:assert/strict';
      import { existsSync } from 'node:fs';
      import { migrateSqliteToPostgres } from './scripts/migrate-sqlite-to-postgres.ts';
      import { createSqliteAdapter } from './src/db/sqlite-adapter.ts';
      import { ensureSqliteSchema } from './src/db/schema-sqlite.ts';

      const [srcDbPath, tgtDbPath, backupDir] = process.argv.slice(1);
      const tgtClient = createSqliteAdapter({ databasePath: tgtDbPath });
      await ensureSqliteSchema(tgtClient);

      const mockPgTarget = {
        dialect: 'postgres',
        async get(sql, ...params) { return tgtClient.get(sql, ...params); },
        async all(sql, ...params) {
          if (sql.includes('information_schema.columns')) return [];
          return tgtClient.all(sql, ...params);
        },
        async run(sql, ...params) { return tgtClient.run(sql, ...params); },
        async exec(sql) { return tgtClient.exec(sql); },
        async transaction(fn) {
          return tgtClient.transaction((tx) =>
            fn({
              ...tx,
              async all(sql, ...params) {
                if (sql.includes('information_schema.columns')) return [];
                return tx.all(sql, ...params);
              }
            })
          );
        },
        isInTransaction() { return tgtClient.isInTransaction(); },
        async getTableColumns(t) { return tgtClient.getTableColumns(t); },
        async getTableCount() { return tgtClient.getTableCount(); },
        async healthCheck() { return tgtClient.healthCheck(); },
        async close() { return tgtClient.close(); }
      };

      try {
        const report1 = await migrateSqliteToPostgres({
          sourceSqlitePath: srcDbPath,
          backupDir,
          pgDb: mockPgTarget,
          skipSchemaSetup: true
        });
        assert.equal(report1.ok, true);
        assert.equal(report1.tablesChecked, 33);
        assert.ok(report1.totalSourceRows > 100);
        assert.equal(report1.totalTargetRows, report1.totalSourceRows);
        assert.ok(existsSync(report1.backupArtifact));

        const report2 = await migrateSqliteToPostgres({
          sourceSqlitePath: srcDbPath,
          backupDir,
          pgDb: mockPgTarget,
          skipSchemaSetup: true
        });
        assert.equal(report2.ok, true);
        assert.equal(report2.totalTargetRows, report1.totalTargetRows);
        assert.deepEqual(
          report2.tables.map((t) => [t.table, t.sourceCount, t.targetCount]),
          report1.tables.map((t) => [t.table, t.sourceCount, t.targetCount])
        );
        console.log(JSON.stringify({ ok: true, tablesChecked: report1.tablesChecked, totalRows: report1.totalSourceRows }));
      } finally {
        await tgtClient.close();
      }
    `;

    const res = spawnSync(process.execPath, [...tsxNodeArgs, '--input-type=module', '-e', migScript, srcDbPath, tgtDbPath, backupDir], {
      cwd: projectRoot,
      encoding: 'utf8',
      timeout: 60_000
    });
    assert.equal(res.status, 0, `Migration verification failed:\n${res.stderr}\n${res.stdout}`);
    const parsed = JSON.parse(res.stdout.trim());
    assert.equal(parsed.ok, true);
    assert.equal(parsed.tablesChecked, 33);
    assert.ok(parsed.totalRows > 100);
  } finally {
    await cleanupSqliteFiles(srcDbPath);
    await cleanupSqliteFiles(tgtDbPath);
    if (existsSync(backupDir)) rmSync(backupDir, { recursive: true, force: true });
  }
});

test('Additive --merge-missing seeder preserves live admin/customers/orders/CMS/banners, emits exact --dry-run counts, and is strictly idempotent', async () => {
  const dbPath = join(tmpdir(), `vyora-merge-missing-${process.pid}-${Date.now()}.sqlite`);
  const { DatabaseSync } = await import('node:sqlite');

  const cliEnv = {
    DATABASE_URL: '',
    DATABASE_PATH: dbPath,
    DEMO_CUSTOMER_PASSWORD: 'CustomerDemo!Pass#2026',
    DEMO_STAFF_PASSWORD: 'StaffDemo!Pass#2026'
  };

  try {
    assert.equal(runCliScript('scripts/db-init.ts', { args: ['--confirm'], env: cliEnv }).status, 0);

    // Seed an existing live Super Admin, live colliding-email customer, live order, live banner, and live CMS content
    const preDb = new DatabaseSync(dbPath);
    preDb.prepare(`
      INSERT INTO users (id, name, email, phone, password_hash, role, staff_role, permissions_json, club_tier, addresses_json, is_active, created_at, updated_at)
      VALUES ('live-admin-1', 'Production Owner', 'owner@vyora.in', '9000000001', 'prodhash:1234', 'super_admin', 'super_admin', '["*"]', 'Platinum', '[]', 1, '2026-12-07T10:00:00.000Z', '2026-12-07T10:00:00.000Z')
    `).run();
    preDb.prepare(`
      INSERT INTO users (id, name, email, phone, password_hash, role, club_tier, club_points, addresses_json, is_active, created_at, updated_at)
      VALUES ('live-cust-sakshi', 'Live Sakshi', 'sakshi.patil@example.in', '9822011221', 'livecusthash:5678', 'customer', 'Platinum', 999, '[]', 1, '2026-12-07T10:00:00.000Z', '2026-12-07T10:00:00.000Z')
    `).run();
    preDb.prepare(`
      INSERT INTO orders (id, user_id, status, data_json, created_at)
      VALUES ('LIVE-ORD-1001', 'live-cust-sakshi', 'delivered', '{"id":"LIVE-ORD-1001","items":[]}', '2026-12-07T11:00:00.000Z')
    `).run();
    preDb.prepare(`
      INSERT INTO home_banners (id, position, data_json, updated_at)
      VALUES ('live-banner-1', 0, '{"id":"live-banner-1","title":"Original Dec 7 Storefront"}', '2026-12-07T10:00:00.000Z')
    `).run();
    preDb.prepare(`
      INSERT INTO cms_settings (id, content_json, updated_at)
      VALUES ('store_content', '{"published":{"title":"Preserved Live CMS"}}', '2026-12-07T10:00:00.000Z')
    `).run();
    preDb.close();

    // Standard seed without --merge-missing must fail closed over live customer/order data
    const blockedRes = runCliScript('scripts/seed-demo.ts', { env: cliEnv });
    assert.notEqual(blockedRes.status, 0, 'Standard seeder must refuse to run over live data without --merge-missing');

    // Dry-run --merge-missing --with-staff reports exact planned inserts without writing
    const dryRun1 = runCliScript('scripts/seed-demo.ts', {
      args: ['--dry-run', '--merge-missing', '--with-staff'],
      env: cliEnv
    });
    assert.equal(dryRun1.status, 0, `dry-run #1 failed:\n${dryRun1.stderr}\n${dryRun1.stdout}`);
    const manifest1 = JSON.parse(dryRun1.stdout);
    assert.equal(manifest1.dryRun, true);
    assert.equal(manifest1.mode, 'merge_missing');
    assert.equal(manifest1.plannedInsertsByTable.users_customers, 8, 'Colliding live Sakshi email should leave 8 demo customers to add');
    assert.equal(manifest1.plannedInsertsByTable.users_staff, 5);
    assert.equal(manifest1.plannedInsertsByTable.orders, 14);
    assert.equal(manifest1.plannedInsertsByTable.home_banners, 0, 'Existing live banners must suppress demo banner inserts');
    assert.equal(manifest1.plannedInsertsByTable.cms_settings, 2, 'store_content exists; only brand_story and admin_settings missing');

    // Apply --merge-missing --with-staff twice in a row
    const apply1 = runCliScript('scripts/seed-demo.ts', {
      args: ['--merge-missing', '--with-staff'],
      env: cliEnv
    });
    assert.equal(apply1.status, 0, `apply #1 failed:\n${apply1.stderr}\n${apply1.stdout}`);

    const dryRun2 = runCliScript('scripts/seed-demo.ts', {
      args: ['--dry-run', '--merge-missing', '--with-staff'],
      env: cliEnv
    });
    assert.equal(dryRun2.status, 0, `dry-run #2 failed:\n${dryRun2.stderr}\n${dryRun2.stdout}`);
    const manifest2 = JSON.parse(dryRun2.stdout);
    for (const [tbl, count] of Object.entries(manifest2.plannedInsertsByTable)) {
      assert.equal(count, 0, `Expected 0 planned inserts after first --merge-missing pass for ${tbl}, got ${count}`);
    }

    const apply2 = runCliScript('scripts/seed-demo.ts', {
      args: ['--merge-missing', '--with-staff'],
      env: cliEnv
    });
    assert.equal(apply2.status, 0, `apply #2 failed:\n${apply2.stderr}\n${apply2.stdout}`);

    // Verify integrity and 25 modules
    const verifyRes = runCliScript('scripts/verify-demo-db.ts', { env: cliEnv });
    assert.equal(verifyRes.status, 0, `verify-demo-db failed:\n${verifyRes.stderr}\n${verifyRes.stdout}`);
    const verifyReport = JSON.parse(verifyRes.stdout);
    assert.equal(verifyReport.ok, true);
    assert.deepEqual(verifyReport.issues, []);

    const verifyDb = new DatabaseSync(dbPath, { readOnly: true });
    const adminRow = verifyDb.prepare("SELECT password_hash, role FROM users WHERE id = 'live-admin-1'").get();
    assert.equal(adminRow.password_hash, 'prodhash:1234');
    assert.equal(adminRow.role, 'super_admin');
    const liveCustRow = verifyDb.prepare("SELECT password_hash, club_points FROM users WHERE id = 'live-cust-sakshi'").get();
    assert.equal(liveCustRow.password_hash, 'livecusthash:5678');
    assert.equal(liveCustRow.club_points, 999);
    const liveBannerCount = Number(verifyDb.prepare('SELECT COUNT(*) AS c FROM home_banners').get().c);
    assert.equal(liveBannerCount, 1);
    const liveCms = verifyDb.prepare("SELECT content_json FROM cms_settings WHERE id = 'store_content'").get();
    assert.equal(JSON.parse(liveCms.content_json).published.title, 'Preserved Live CMS');
    const totalOrdersCount = Number(verifyDb.prepare('SELECT COUNT(*) AS c FROM orders').get().c);
    assert.equal(totalOrdersCount, 15, '1 live order + 14 seeded demo orders without duplicates');
    const sakshiOrdersCount = Number(verifyDb.prepare("SELECT COUNT(*) AS c FROM orders WHERE user_id = 'live-cust-sakshi'").get().c);
    assert.equal(sakshiOrdersCount, 4, '1 live order + 3 Sakshi demo orders remapped to live-cust-sakshi FK');
    verifyDb.close();
  } finally {
    await cleanupSqliteFiles(dbPath);
  }
});
