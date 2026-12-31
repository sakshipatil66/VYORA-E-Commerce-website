import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { createReadOnlyDbGuard } from '../src/db/read-only-guard.ts';
import {
  POSTGRES_SCHEMA_MIGRATIONS,
  VYORA_CORE_TABLES,
  VYORA_EXPECTED_INDEXES,
  computeMigrationChecksum,
  verifyPostgresMigrationsAndSchema
} from '../src/db/schema-postgres.ts';
import { ensureSqliteSchema } from '../src/db/schema-sqlite.ts';
import { createSqliteAdapter } from '../src/db/sqlite-adapter.ts';

const projectRoot = resolve(import.meta.dirname, '..');

const EXPECTED_PHASE_5_2_CHECKSUMS = {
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

const buildValidMigrations = () =>
  POSTGRES_SCHEMA_MIGRATIONS.map((migration) => ({
    version: migration.version,
    checksum: computeMigrationChecksum(migration)
  }));

const createMockPostgresDb = ({
  pingResult = { ok: 1 },
  pingError = null,
  migrationsTablePresent = true,
  migrationRows = buildValidMigrations(),
  tables = [...VYORA_CORE_TABLES],
  indexes = [...VYORA_EXPECTED_INDEXES]
} = {}) => {
  const executedQueries = [];
  const forbiddenCalls = [];

  const failForbidden = (name) => {
    forbiddenCalls.push(name);
    throw new Error(`Unexpected write/transaction call in read-only validator: ${name}`);
  };

  return {
    executedQueries,
    forbiddenCalls,
    db: {
      dialect: 'postgres',
      async get(sql) {
        executedQueries.push(sql.trim());
        if (/SELECT\s+1\s+AS\s+ok/i.test(sql)) {
          if (pingError) throw pingError;
          return pingResult;
        }
        if (/table_name\s*=\s*'schema_migrations'/i.test(sql)) {
          return migrationsTablePresent ? { found: 1 } : undefined;
        }
        throw new Error(`Unexpected get SQL: ${sql}`);
      },
      async all(sql) {
        executedQueries.push(sql.trim());
        if (/FROM\s+public\.schema_migrations/i.test(sql)) {
          return migrationRows;
        }
        if (/FROM\s+information_schema\.tables/i.test(sql)) {
          return tables.map((table_name) => ({ table_name }));
        }
        if (/FROM\s+pg_indexes/i.test(sql)) {
          return indexes.map((indexname) => ({ indexname }));
        }
        throw new Error(`Unexpected all SQL: ${sql}`);
      },
      async run() {
        return failForbidden('run');
      },
      async exec() {
        return failForbidden('exec');
      },
      async transaction() {
        return failForbidden('transaction');
      },
      isInTransaction() {
        return false;
      },
      async getTableColumns() {
        return [];
      },
      async getTableCount() {
        return tables.length;
      },
      async healthCheck() {
        return { provider: 'postgres', status: 'connected', tableCount: tables.length };
      },
      async close() {}
    }
  };
};

test('Phase 5.2: all five PostgreSQL migration SHA-256 checksums are completely unchanged', () => {
  assert.equal(POSTGRES_SCHEMA_MIGRATIONS.length, 5);
  for (const migration of POSTGRES_SCHEMA_MIGRATIONS) {
    assert.equal(
      computeMigrationChecksum(migration),
      EXPECTED_PHASE_5_2_CHECKSUMS[migration.version],
      `Migration checksum changed for ${migration.version}`
    );
  }
});

test('Phase 5.2: verifyPostgresMigrationsAndSchema passes when connectivity, migrations, tables, and indexes match', async () => {
  const mock = createMockPostgresDb();
  const result = await verifyPostgresMigrationsAndSchema(mock.db, { throwOnFailure: true });

  assert.equal(result.valid, true);
  assert.equal(result.connectivityOk, true);
  assert.equal(result.migrationsTablePresent, true);
  assert.equal(result.migrationsValid, true);
  assert.deepEqual(result.missingMigrations, []);
  assert.deepEqual(result.mismatchedMigrations, []);
  assert.deepEqual(result.unknownAppliedMigrations, []);
  assert.deepEqual(result.missingTables, []);
  assert.deepEqual(result.missingIndexes, []);
  assert.equal(result.presentTables.length, VYORA_CORE_TABLES.length);
  assert.deepEqual(result.issues, []);
  assert.equal(result.readOnlyStats.readOnlyEnforced, true);
  assert.equal(result.readOnlyStats.blockedWriteAttempts, 0);
  assert.ok(result.readOnlyStats.readQueriesExecuted >= 4);
  assert.deepEqual(mock.forbiddenCalls, []);
  assert.ok(mock.executedQueries.every((q) => /^SELECT\b/i.test(q)));
});

test('Phase 5.2: verifyPostgresMigrationsAndSchema detects missing schema_migrations, missing migration, and checksum mismatch', async () => {
  // Missing public.schema_migrations table
  const noTableMock = createMockPostgresDb({ migrationsTablePresent: false });
  const noTableRes = await verifyPostgresMigrationsAndSchema(noTableMock.db);
  assert.equal(noTableRes.valid, false);
  assert.equal(noTableRes.migrationsTablePresent, false);
  assert.equal(noTableRes.migrationsValid, false);
  assert.equal(noTableRes.missingMigrations.length, 5);
  assert.ok(noTableRes.issues.some((i) => i.includes('public.schema_migrations')));
  assert.deepEqual(noTableMock.forbiddenCalls, []);
  await assert.rejects(
    () => verifyPostgresMigrationsAndSchema(noTableMock.db, { throwOnFailure: true }),
    /public\.schema_migrations/
  );

  // Missing single migration (005)
  const missingOneMock = createMockPostgresDb({
    migrationRows: buildValidMigrations().filter(
      (row) => row.version !== '005_whatsapp_consent_and_webhook_index'
    )
  });
  const missingOneRes = await verifyPostgresMigrationsAndSchema(missingOneMock.db);
  assert.equal(missingOneRes.valid, false);
  assert.equal(missingOneRes.migrationsValid, false);
  assert.deepEqual(missingOneRes.missingMigrations, ['005_whatsapp_consent_and_webhook_index']);
  assert.ok(missingOneRes.issues.some((i) => i.includes('005_whatsapp_consent_and_webhook_index')));
  assert.deepEqual(missingOneMock.forbiddenCalls, []);

  // Checksum mismatch on 003
  const badRows = buildValidMigrations().map((row) =>
    row.version === '003_notification_retry_worker'
      ? { ...row, checksum: '0'.repeat(64) }
      : row
  );
  const mismatchMock = createMockPostgresDb({ migrationRows: badRows });
  const mismatchRes = await verifyPostgresMigrationsAndSchema(mismatchMock.db);
  assert.equal(mismatchRes.valid, false);
  assert.equal(mismatchRes.migrationsValid, false);
  assert.equal(mismatchRes.mismatchedMigrations.length, 1);
  assert.equal(mismatchRes.mismatchedMigrations[0].version, '003_notification_retry_worker');
  assert.equal(mismatchRes.mismatchedMigrations[0].recordedChecksum, '0'.repeat(64));
  assert.equal(
    mismatchRes.mismatchedMigrations[0].expectedChecksum,
    EXPECTED_PHASE_5_2_CHECKSUMS['003_notification_retry_worker']
  );
  assert.ok(mismatchRes.issues.some((i) => i.includes('Checksum mismatch')));
  assert.deepEqual(mismatchMock.forbiddenCalls, []);
  await assert.rejects(
    () => verifyPostgresMigrationsAndSchema(mismatchMock.db, { throwOnFailure: true }),
    /Checksum mismatch/
  );
});

test('Phase 5.2: detects missing core tables, missing indexes, unknown migrations, connectivity failure, and wrong dialect', async () => {
  const missingObjMock = createMockPostgresDb({
    tables: VYORA_CORE_TABLES.filter((t) => t !== 'newsletter_subscribers'),
    indexes: VYORA_EXPECTED_INDEXES.filter((idx) => idx !== 'idx_notification_deliveries_worker'),
    migrationRows: [
      ...buildValidMigrations(),
      { version: '006_future_optional', checksum: 'a'.repeat(64) }
    ]
  });
  const missingObjRes = await verifyPostgresMigrationsAndSchema(missingObjMock.db);
  assert.equal(missingObjRes.valid, false);
  assert.equal(missingObjRes.migrationsValid, false);
  assert.deepEqual(missingObjRes.missingTables, ['newsletter_subscribers']);
  assert.deepEqual(missingObjRes.missingIndexes, ['idx_notification_deliveries_worker']);
  assert.deepEqual(missingObjRes.unknownAppliedMigrations, ['006_future_optional']);
  assert.ok(missingObjRes.issues.some((i) => i.includes('newsletter_subscribers')));
  assert.ok(missingObjRes.issues.some((i) => i.includes('idx_notification_deliveries_worker')));
  assert.ok(missingObjRes.issues.some((i) => i.includes('Unknown applied migration')));
  assert.ok(missingObjRes.issues.some((i) => i.includes('006_future_optional')));
  assert.deepEqual(missingObjMock.forbiddenCalls, []);

  // Standalone unknown migration fails by default and passes only with allowUnknownMigrations: true
  const unknownOnlyMock = createMockPostgresDb({
    migrationRows: [
      ...buildValidMigrations(),
      { version: '006_future_optional', checksum: 'a'.repeat(64) }
    ]
  });
  const unknownDefaultRes = await verifyPostgresMigrationsAndSchema(unknownOnlyMock.db);
  assert.equal(unknownDefaultRes.valid, false);
  assert.equal(unknownDefaultRes.migrationsValid, false);
  assert.deepEqual(unknownDefaultRes.unknownAppliedMigrations, ['006_future_optional']);
  assert.ok(unknownDefaultRes.issues.some((i) => i.includes('allowUnknownMigrations')));
  await assert.rejects(
    () => verifyPostgresMigrationsAndSchema(unknownOnlyMock.db, { throwOnFailure: true }),
    /Unknown applied migration/
  );
  const unknownAllowedRes = await verifyPostgresMigrationsAndSchema(unknownOnlyMock.db, {
    throwOnFailure: true,
    allowUnknownMigrations: true
  });
  assert.equal(unknownAllowedRes.valid, true);
  assert.equal(unknownAllowedRes.migrationsValid, true);
  assert.deepEqual(unknownAllowedRes.unknownAppliedMigrations, ['006_future_optional']);
  assert.deepEqual(unknownAllowedRes.issues, []);
  assert.deepEqual(unknownOnlyMock.forbiddenCalls, []);

  // Connectivity failure stops before querying tables or schema_migrations
  const pingFailMock = createMockPostgresDb({ pingError: new Error('connection refused') });
  const pingFailRes = await verifyPostgresMigrationsAndSchema(pingFailMock.db);
  assert.equal(pingFailRes.valid, false);
  assert.equal(pingFailRes.connectivityOk, false);
  assert.equal(pingFailMock.executedQueries.length, 1);
  assert.ok(pingFailRes.issues[0].includes('connection refused'));

  // Non-postgres dialect rejected cleanly
  await assert.rejects(
    () =>
      verifyPostgresMigrationsAndSchema({
        ...createMockPostgresDb().db,
        dialect: 'sqlite'
      }),
    /requires a PostgreSQL DbClient/
  );
});

test('Phase 5.2: createReadOnlyDbGuard rejects DDL, DML, multi-statement SQL, and write methods', async () => {
  const mock = createMockPostgresDb();
  const guard = createReadOnlyDbGuard(mock.db);

  await assert.rejects(() => guard.db.run('DELETE FROM sessions'), /db\.run/);
  await assert.rejects(() => guard.db.exec('CREATE TABLE t (id INT)'), /db\.exec/);
  await assert.rejects(() => guard.db.transaction(async () => undefined), /db\.transaction/);
  await assert.rejects(() => guard.db.get('INSERT INTO users(id) VALUES (1)'), /only permits SELECT/);
  await assert.rejects(() => guard.db.get('UPDATE users SET role = ?'), /only permits SELECT/);
  await assert.rejects(() => guard.db.get('DROP TABLE users'), /only permits SELECT/);
  await assert.rejects(() => guard.db.all('SELECT 1; DROP TABLE users'), /multi-statement/);
  await assert.rejects(
    () => guard.db.all('WITH x AS (DELETE FROM users RETURNING id) SELECT * FROM x'),
    /DELETE/
  );

  assert.equal(guard.getStats().blockedWriteAttempts, 8);
  assert.equal(guard.getStats().readQueriesExecuted, 0);
  assert.deepEqual(mock.executedQueries, []);
  assert.deepEqual(mock.forbiddenCalls, []);
});

test('Phase 5.2: scripts/db-health.ts runs strictly read-only on isolated SQLite without mutating bytes', async () => {
  const isolatedDir = join(projectRoot, 'data', 'isolated-test');
  mkdirSync(isolatedDir, { recursive: true });
  const dbPath = join(isolatedDir, `db-health-ro-${process.pid}-${Date.now()}.sqlite`);

  try {
    const rwDb = createSqliteAdapter({ databasePath: dbPath });
    await ensureSqliteSchema(rwDb);
    await rwDb.close();

    const hashBefore = createHash('sha256').update(readFileSync(dbPath)).digest('hex');

    const stdout = execFileSync(
      process.execPath,
      [join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'scripts/db-health.ts'],
      {
        cwd: projectRoot,
        env: {
          ...process.env,
          DATABASE_URL: '',
          DATABASE_PATH: dbPath
        },
        encoding: 'utf8'
      }
    );
    const report = JSON.parse(stdout);
    assert.equal(report.ok, true);
    assert.equal(report.dialect, 'sqlite');
    assert.equal(report.schemaValid, true);
    assert.equal(report.integrityValid, true);
    assert.equal(report.readOnlyStats.readOnlyEnforced, true);
    assert.equal(report.readOnlyStats.blockedWriteAttempts, 0);

    const hashAfter = createHash('sha256').update(readFileSync(dbPath)).digest('hex');
    assert.equal(hashAfter, hashBefore, 'db:health must never mutate database bytes');
  } finally {
    for (const suffix of ['', '-shm', '-wal']) {
      const target = `${dbPath}${suffix}`;
      if (existsSync(target)) rmSync(target, { force: true });
    }
  }
});
