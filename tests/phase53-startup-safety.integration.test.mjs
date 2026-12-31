import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import {
  POSTGRES_SCHEMA_MIGRATIONS,
  computeMigrationChecksum
} from '../src/db/schema-postgres.ts';

const projectRoot = resolve(import.meta.dirname, '..');
const tsxCli = join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');

const EXPECTED_CHECKSUMS = {
  '001_initial_vyora_schema':
    '349b46b7be489f02572db2b951de2ccd2b4c0b35e0220b954dcfcf7434b3d885',
  '002_newsletter_subscribers':
    '033d3ad9c09fdb992cdccf401908ef6f896492baecaf0a88e640cb969602f751',
  '003_notification_retry_worker':
    'fb9d353d95ae99d30e8398ddd82c825017b7893b804a9855f5862191ad7c1568',
  '004_password_reset_otp_lockout':
    '7a402f25f99e408704aeef7775d3907749251f7d8437e11bf0e450b3e8e8194f',
  '005_whatsapp_consent_and_webhook_index':
    '37aed92f24bf9745eba696ce3738a29f596f15124ef3278544397d92da797dee'
};

const cleanupSqlite = (dbPath) => {
  for (const suffix of ['', '-shm', '-wal']) {
    const target = `${dbPath}${suffix}`;
    if (existsSync(target)) rmSync(target, { force: true });
  }
};

const sha256File = (path) =>
  createHash('sha256').update(readFileSync(path)).digest('hex');

const runTsxScript = (scriptRel, args = [], extraEnv = {}) =>
  execFileSync(process.execPath, [tsxCli, scriptRel, ...args], {
    cwd: projectRoot,
    env: {
      ...process.env,
      DATABASE_URL: '',
      ...extraEnv
    },
    encoding: 'utf8'
  });

const parseTrailingJson = (stdout) => {
  const start = stdout.indexOf('{');
  assert.ok(start >= 0, `Expected JSON object in stdout:\n${stdout}`);
  return JSON.parse(stdout.slice(start));
};

test('Phase 5.3 / 6.3: db:init defaults to dry-run, requires --confirm, and keeps --seed-catalog opt-in', () => {
  const isolatedDir = join(projectRoot, 'data', 'isolated-test');
  mkdirSync(isolatedDir, { recursive: true });
  const dbPath = join(isolatedDir, `phase53-db-init-${process.pid}-${Date.now()}.sqlite`);

  try {
    // 1. Default invocation on a missing SQLite file must stay read-only and create nothing
    const dryDefault = parseTrailingJson(
      runTsxScript('scripts/db-init.ts', [], { DATABASE_PATH: dbPath })
    );
    assert.equal(dryDefault.ok, true);
    assert.equal(dryDefault.mode, 'dry-run');
    assert.equal(dryDefault.databaseExists, false);
    assert.equal(dryDefault.wouldCreateDatabaseFile, true);
    assert.equal(dryDefault.plannedAction, 'create_sqlite_schema');
    assert.equal(dryDefault.plannedCatalogSeed, false);
    assert.equal(dryDefault.confirmRequired, '--confirm');
    assert.equal(dryDefault.mutationsPerformed, false);
    assert.equal(existsSync(dbPath), false, 'db:init default dry-run must not create SQLite file');

    // 2. Explicit --dry-run wins even if --confirm or --seed-catalog is passed
    const dryOverride = parseTrailingJson(
      runTsxScript('scripts/db-init.ts', ['--dry-run', '--confirm', '--seed-catalog'], {
        DATABASE_PATH: dbPath
      })
    );
    assert.equal(dryOverride.ok, true);
    assert.equal(dryOverride.mode, 'dry-run');
    assert.equal(dryOverride.plannedCatalogSeed, true);
    assert.equal(dryOverride.mutationsPerformed, false);
    assert.equal(existsSync(dbPath), false, 'explicit --dry-run must override --confirm');

    // 3. --confirm initializes schema without seeding catalog
    const initDefault = parseTrailingJson(
      runTsxScript('scripts/db-init.ts', ['--confirm'], { DATABASE_PATH: dbPath })
    );
    assert.equal(initDefault.ok, true);
    assert.equal(initDefault.mode, 'execute');
    assert.equal(initDefault.catalogSeedSkipped, true);
    assert.equal(initDefault.catalogSeeded, null);

    {
      const db = new DatabaseSync(dbPath, { readOnly: true });
      assert.equal(db.prepare('SELECT COUNT(*) AS count FROM products').get().count, 0);
      assert.equal(db.prepare('SELECT COUNT(*) AS count FROM coupons').get().count, 0);
      assert.equal(db.prepare('SELECT COUNT(*) AS count FROM categories').get().count, 0);
      db.close();
    }

    // 4. Default dry-run on existing SQLite DB performs zero byte mutations
    const hashBeforeExistingDry = sha256File(dbPath);
    const dryExisting = parseTrailingJson(
      runTsxScript('scripts/db-init.ts', [], { DATABASE_PATH: dbPath })
    );
    assert.equal(dryExisting.ok, true);
    assert.equal(dryExisting.mode, 'dry-run');
    assert.equal(dryExisting.databaseExists, true);
    assert.equal(dryExisting.plannedAction, 'verify_sqlite_schema_only');
    assert.equal(dryExisting.readOnlyStats.readOnlyEnforced, true);
    assert.equal(dryExisting.readOnlyStats.blockedWriteAttempts, 0);
    assert.equal(dryExisting.mutationsPerformed, false);
    assert.equal(sha256File(dbPath), hashBeforeExistingDry);

    // 5. --confirm --seed-catalog explicitly seeds catalog defaults
    const initSeed = parseTrailingJson(
      runTsxScript('scripts/db-init.ts', ['--confirm', '--seed-catalog'], { DATABASE_PATH: dbPath })
    );
    assert.equal(initSeed.ok, true);
    assert.equal(initSeed.mode, 'execute');
    assert.equal(initSeed.catalogSeedSkipped, false);
    assert.ok(initSeed.catalogSeeded.productsInserted > 0);
    assert.ok(initSeed.catalogSeeded.couponsInserted > 0);
    assert.ok(initSeed.catalogSeeded.categoriesSynced > 0);
  } finally {
    cleanupSqlite(dbPath);
  }
});

test('Phase 5.3: cleanup-expired-sessions and backfill-staff-role default to read-only dry-run and require --confirm', () => {
  const isolatedDir = join(projectRoot, 'data', 'isolated-test');
  mkdirSync(isolatedDir, { recursive: true });
  const dbPath = join(isolatedDir, `phase53-maint-${process.pid}-${Date.now()}.sqlite`);

  try {
    runTsxScript('scripts/db-init.ts', ['--confirm'], { DATABASE_PATH: dbPath });

    // Seed 2 expired sessions, 1 active session, 1 admin missing staff_role, 1 admin with staff_role, 1 customer
    const db = new DatabaseSync(dbPath);
    const nowMs = Date.now();
    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT INTO users (id, name, email, phone, password_hash, role, staff_role, permissions_json, club_tier, addresses_json, is_active, created_at, updated_at)
      VALUES
        ('u-admin-blank', 'Blank Admin', 'blank-admin@vyora.invalid', '', 'h', 'admin', NULL, '[]', 'Platinum', '[]', 1, ?, ?),
        ('u-admin-empty', 'Empty Admin', 'empty-admin@vyora.invalid', '', 'h', 'admin', '   ', '[]', 'Platinum', '[]', 1, ?, ?),
        ('u-admin-set', 'Ops Admin', 'ops-admin@vyora.invalid', '', 'h', 'admin', 'order_manager', '[]', 'Platinum', '[]', 1, ?, ?),
        ('u-customer', 'Patron', 'patron@vyora.invalid', '', 'h', 'customer', NULL, '[]', 'Silver', '[]', 1, ?, ?)
    `).run(nowIso, nowIso, nowIso, nowIso, nowIso, nowIso, nowIso, nowIso);
    db.prepare(`
      INSERT INTO sessions (token_hash, user_id, expires_at)
      VALUES
        ('tok-exp-1', 'u-customer', ?),
        ('tok-exp-2', 'u-admin-blank', ?),
        ('tok-active', 'u-admin-set', ?)
    `).run(nowMs - 60_000, nowMs - 1_000, nowMs + 3_600_000);
    db.close();

    const hashBeforeDryRuns = sha256File(dbPath);

    // Dry-run cleanup-expired-sessions
    const sessDry = parseTrailingJson(
      runTsxScript('scripts/cleanup-expired-sessions.ts', [], { DATABASE_PATH: dbPath })
    );
    assert.equal(sessDry.ok, true);
    assert.equal(sessDry.mode, 'dry-run');
    assert.equal(sessDry.eligibleSessions, 2);
    assert.equal(sessDry.deletedSessions, 0);
    assert.equal(sessDry.confirmRequired, '--confirm');
    assert.equal(sessDry.readOnlyStats.readOnlyEnforced, true);
    assert.equal(sha256File(dbPath), hashBeforeDryRuns);

    // Dry-run backfill-staff-role
    const roleDry = parseTrailingJson(
      runTsxScript('scripts/backfill-staff-role.ts', [], { DATABASE_PATH: dbPath })
    );
    assert.equal(roleDry.ok, true);
    assert.equal(roleDry.mode, 'dry-run');
    assert.equal(roleDry.eligibleUsers, 2);
    assert.equal(roleDry.updatedUsers, 0);
    assert.equal(roleDry.confirmRequired, '--confirm');
    assert.equal(roleDry.readOnlyStats.readOnlyEnforced, true);
    assert.equal(sha256File(dbPath), hashBeforeDryRuns);

    // Dry-run ensure-single-admin (no writes, reports exact impact including sessions)
    const adminDry = parseTrailingJson(
      runTsxScript(
        'scripts/ensure-single-admin.ts',
        ['--email=blank-admin@vyora.invalid', '--demote-others', '--dry-run'],
        { DATABASE_PATH: dbPath }
      )
    );
    assert.equal(adminDry.ok, true);
    assert.equal(adminDry.mode, 'dry-run');
    assert.equal(adminDry.wouldCreateAdmin, false);
    assert.equal(adminDry.wouldUpdateAdmin, true);
    assert.equal(adminDry.wouldDemoteOtherAdmins, 2);
    assert.equal(adminDry.wouldDeleteSessions, 1);
    assert.equal(adminDry.readOnlyStats.readOnlyEnforced, true);
    assert.equal(sha256File(dbPath), hashBeforeDryRuns);

    // Execute cleanup-expired-sessions with --confirm
    const sessExec = parseTrailingJson(
      runTsxScript('scripts/cleanup-expired-sessions.ts', ['--confirm'], { DATABASE_PATH: dbPath })
    );
    assert.equal(sessExec.ok, true);
    assert.equal(sessExec.mode, 'execute');
    assert.equal(sessExec.deletedSessions, 2);

    // Execute backfill-staff-role with --confirm
    const roleExec = parseTrailingJson(
      runTsxScript('scripts/backfill-staff-role.ts', ['--confirm'], { DATABASE_PATH: dbPath })
    );
    assert.equal(roleExec.ok, true);
    assert.equal(roleExec.mode, 'execute');
    assert.equal(roleExec.updatedUsers, 2);

    const checkDb = new DatabaseSync(dbPath, { readOnly: true });
    assert.equal(checkDb.prepare('SELECT COUNT(*) AS count FROM sessions').get().count, 1);
    assert.equal(checkDb.prepare("SELECT token_hash FROM sessions").get().token_hash, 'tok-active');
    assert.equal(checkDb.prepare("SELECT staff_role FROM users WHERE id = 'u-admin-blank'").get().staff_role, 'super_admin');
    assert.equal(checkDb.prepare("SELECT staff_role FROM users WHERE id = 'u-admin-empty'").get().staff_role, 'super_admin');
    assert.equal(checkDb.prepare("SELECT staff_role FROM users WHERE id = 'u-admin-set'").get().staff_role, 'order_manager');
    assert.equal(checkDb.prepare("SELECT staff_role FROM users WHERE id = 'u-customer'").get().staff_role, null);
    checkDb.close();
  } finally {
    cleanupSqlite(dbPath);
  }
});

test('Phase 5.3: production PostgreSQL startup fails safely via read-only validator and source guards hold', async () => {
  const preloadPath = join(tmpdir(), `tsx-phase53-pg-${process.pid}.cjs`);
  const port = 45000 + Math.floor(Math.random() * 5000);
  let output = '';

  try {
    writeFileSync(preloadPath, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");
    const child = spawn(process.execPath, [tsxCli, 'server.ts'], {
      cwd: projectRoot,
      env: {
        ...process.env,
        NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${preloadPath}`].filter(Boolean).join(' '),
        NODE_ENV: 'production',
        VYORA_TEST_MODE: '0',
        DATABASE_URL: 'postgresql://readonly:pw@127.0.0.1:1/vyora_phase53_test?sslmode=disable',
        NOTIFICATION_WORKER_ENABLED: 'false',
        PORT: String(port),
        API_PORT: String(port)
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    child.stdout.setEncoding('utf8').on('data', (chunk) => { output += chunk; });
    child.stderr.setEncoding('utf8').on('data', (chunk) => { output += chunk; });

    const exitCode = await Promise.race([
      new Promise((resolveExit) => child.once('exit', (code) => resolveExit(code))),
      delay(8000).then(() => {
        child.kill('SIGKILL');
        return null;
      })
    ]);
    assert.notEqual(exitCode, 0, 'Production PostgreSQL startup must fail closed when DB is unreachable');
    assert.notEqual(exitCode, null, 'Production PostgreSQL startup must exit promptly on validation failure');
    assert.match(
      output,
      /read-only schema and migration validation failed|connectivity validation/i,
      `Expected read-only validation failure diagnostic, got:\n${output}`
    );

    // Structural confirmation of Phase 5.3 guards
    const serverSrc = readFileSync(join(projectRoot, 'server.ts'), 'utf8');
    assert.match(
      serverSrc,
      /if \(isPostgres && isProductionEnv\) \{\s*await verifyPostgresMigrationsAndSchema\(database, \{ throwOnFailure: true \}\);/
    );
    assert.match(
      serverSrc,
      /if \(isProductionEnv && \(isPostgres \|\| !demoModeEnabled\)\) \{/
    );
    assert.match(
      serverSrc,
      /if \(!isProductionEnv\) \{\s*await database\.run\('DELETE FROM sessions WHERE expires_at <= \?', Date\.now\(\)\);/
    );
    assert.match(
      serverSrc,
      /const NOTIFICATION_WORKER_DRAIN_TIMEOUT_MS = 4_000;\s*const SHUTDOWN_FORCE_EXIT_TIMEOUT_MS = NOTIFICATION_WORKER_DRAIN_TIMEOUT_MS \+ 2_000;/
    );
    assert.match(
      serverSrc,
      /const forceExitTimer = setTimeout\(\(\) => \{\s*process\.exit\(0\);\s*\}, SHUTDOWN_FORCE_EXIT_TIMEOUT_MS\);/
    );

    const ensureAdminSrc = readFileSync(join(projectRoot, 'scripts/ensure-single-admin.ts'), 'utf8');
    assert.match(ensureAdminSrc, /const dryRun = explicitDryRun \|\| \(dialect === 'postgres' && !confirm\);/);
    assert.match(ensureAdminSrc, /dialect === 'postgres' && demoteOthers && !confirmDemoteOthers/);

    // Verify all 5 migration checksums unchanged
    assert.equal(POSTGRES_SCHEMA_MIGRATIONS.length, 5);
    for (const migration of POSTGRES_SCHEMA_MIGRATIONS) {
      const actual = computeMigrationChecksum(migration);
      const expected = EXPECTED_CHECKSUMS[migration.version];
      assert.equal(actual, expected, `Checksum mismatch for ${migration.version}`);
    }
  } finally {
    if (existsSync(preloadPath)) rmSync(preloadPath, { force: true });
  }
});

test('Phase 5.3: local isolated test/development initialization remains functional', async () => {
  const isolatedDir = join(projectRoot, 'data', 'isolated-test');
  mkdirSync(isolatedDir, { recursive: true });
  const dbPath = join(isolatedDir, `phase53-dev-${process.pid}-${Date.now()}.sqlite`);
  const preloadPath = join(tmpdir(), `tsx-phase53-dev-${process.pid}.cjs`);
  const port = 46000 + Math.floor(Math.random() * 4000);
  let child = null;
  let logs = '';

  try {
    writeFileSync(preloadPath, "const os = require('node:os'); os.userInfo = () => ({ username: 'qa' });\n");
    child = spawn(process.execPath, [tsxCli, 'server.ts'], {
      cwd: projectRoot,
      env: {
        ...process.env,
        NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${preloadPath}`].filter(Boolean).join(' '),
        NODE_ENV: 'test',
        VYORA_TEST_MODE: '1',
        NOTIFICATION_WORKER_ENABLED: 'false',
        DATABASE_URL: '',
        DATABASE_PATH: dbPath,
        PORT: String(port),
        API_PORT: String(port)
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    child.stdout.setEncoding('utf8').on('data', (c) => { logs += c; });
    child.stderr.setEncoding('utf8').on('data', (c) => { logs += c; });

    let ready = false;
    for (let i = 0; i < 120; i += 1) {
      if (child.exitCode !== null) break;
      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/health`);
        if (res.ok) {
          const body = await res.json();
          if (body.testMode === true && body.database?.status === 'connected') {
            ready = true;
            break;
          }
        }
      } catch {
        // booting
      }
      await delay(100);
    }
    assert.ok(ready, `Local test server failed to start:\n${logs}`);

    const db = new DatabaseSync(dbPath, { readOnly: true });
    assert.ok(db.prepare('SELECT COUNT(*) AS count FROM products').get().count > 0);
    db.close();

    await delay(100);
    child.kill('SIGTERM');
    const exitCode = await Promise.race([
      new Promise((resolveExit) => child.once('exit', (code) => resolveExit(code))),
      delay(4000).then(() => null)
    ]);
    assert.ok(exitCode === 0 || exitCode === 143, `Expected clean SIGTERM exit (0 or 143), got ${exitCode}`);
  } finally {
    if (child && child.exitCode === null) child.kill('SIGKILL');
    cleanupSqlite(dbPath);
    if (existsSync(preloadPath)) rmSync(preloadPath, { force: true });
  }
});
