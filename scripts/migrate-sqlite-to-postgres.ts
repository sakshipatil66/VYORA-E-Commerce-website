import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';
import { loadEnvironment } from '../src/db/connect';
import { createPostgresAdapter } from '../src/db/postgres-adapter';
import {
  VYORA_CORE_TABLES,
  ensurePostgresSchema,
  verifyPostgresSchema
} from '../src/db/schema-postgres';
import type { DbClient, DbExecutor } from '../src/db/types';

const parseFlag = (args: string[], prefix: string): string => {
  const match = args.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : '';
};

const sanitizeSqlIdentifier = (ident: string): string => {
  if (!/^[a-z_][a-z0-9_]*$/i.test(ident)) {
    throw new Error(`Unsafe SQL identifier: ${ident}`);
  }
  return `"${ident}"`;
};

const TABLE_PRIMARY_KEYS: Record<(typeof VYORA_CORE_TABLES)[number], readonly string[]> = {
  users: ['id'],
  products: ['id'],
  categories: ['id'],
  coupons: ['code'],
  inventory_logs: ['id'],
  coupon_usages: ['id'],
  cms_settings: ['id'],
  home_banners: ['id'],
  contact_inquiries: ['id'],
  media_assets: ['id'],
  audit_logs: ['id'],
  admin_notifications: ['id'],
  insight_snapshots: ['id'],
  notification_channel_settings: ['id'],
  cms_publication_history: ['id'],
  sessions: ['token_hash'],
  cart_items: ['user_id', 'item_id'],
  wishlists: ['user_id', 'product_id'],
  orders: ['id'],
  payment_intents: ['razorpay_order_id'],
  password_reset_tokens: ['id'],
  admin_notification_reads: ['notification_id', 'user_id'],
  loyalty_ledger: ['id'],
  admin_notification_preferences: ['user_id'],
  notification_deliveries: ['id'],
  payment_rollback_refunds: ['id'],
  product_reviews: ['id'],
  return_requests: ['id'],
  order_cancellation_requests: ['id'],
  shipment_history: ['id'],
  return_items: ['id'],
  refund_records: ['id'],
  newsletter_subscribers: ['id']
};

export interface MigrateSqliteToPostgresOptions {
  sourceSqlitePath: string;
  backupDir: string;
  pgDb: DbClient;
  insertOnly?: boolean;
  verifyOnly?: boolean;
  skipSchemaSetup?: boolean;
}

export async function migrateSqliteToPostgres(options: MigrateSqliteToPostgresOptions) {
  const { sourceSqlitePath, backupDir, pgDb, insertOnly = false, verifyOnly = false, skipSchemaSetup = false } = options;

  if (!existsSync(sourceSqlitePath)) {
    throw new Error(`Source SQLite database does not exist at ${sourceSqlitePath}`);
  }

  mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = resolve(backupDir, `vyora-pre-pg-migration-${stamp}.sqlite`);
  mkdirSync(dirname(backupPath), { recursive: true });

  // 1. Take WAL-consistent online SQLite backup from read-only handle
  const roSource = new DatabaseSync(sourceSqlitePath, { readOnly: true });
  try {
    await backup(roSource, backupPath);
  } finally {
    roSource.close();
  }

  // 2. Verify backup integrity & relational integrity
  const sqliteDb = new DatabaseSync(backupPath, { readOnly: true });
  try {
    const integrity = sqliteDb.prepare('PRAGMA integrity_check').get() as { integrity_check?: string };
    if (integrity?.integrity_check !== 'ok') {
      throw new Error(`SQLite backup integrity_check failed: ${JSON.stringify(integrity)}`);
    }
    const fkViolations = sqliteDb.prepare('PRAGMA foreign_key_check').all();
    if (fkViolations.length > 0) {
      throw new Error(`SQLite backup foreign_key_check reported ${fkViolations.length} violation(s).`);
    }

    // 3. Ensure PostgreSQL schema parity (all 32 tables & 38 indexes)
    if (!skipSchemaSetup) {
      await ensurePostgresSchema(pgDb, { verifyAllObjects: true });
      const schemaCheck = await verifyPostgresSchema(pgDb);
      if (!schemaCheck.valid) {
        throw new Error(
          `PostgreSQL target schema incomplete: missingTables=${schemaCheck.missingTables.join(',')}, missingIndexes=${schemaCheck.missingIndexes.join(',')}`
        );
      }
    }

    const sqliteTablesRows = sqliteDb
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all() as { name: string }[];
    const sqliteTables = new Set(sqliteTablesRows.map((row) => row.name));

    const tableReports: Array<{
      table: string;
      sourceCount: number;
      migratedRows: number;
      targetCount: number;
    }> = [];

    const copyWork = async (tx: DbExecutor) => {
      for (const table of VYORA_CORE_TABLES) {
        const tableIdent = sanitizeSqlIdentifier(table);
        if (!sqliteTables.has(table)) {
          tableReports.push({ table, sourceCount: 0, migratedRows: 0, targetCount: 0 });
          continue;
        }

        const sqliteCols = (sqliteDb.prepare(`PRAGMA table_info(${tableIdent})`).all() as { name: string }[]).map(
          (col) => col.name
        );

        const pgColRows = await tx.all<{ column_name: string }>(
          `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = ? ORDER BY ordinal_position ASC`,
          table
        );
        const pgColSet = new Set(pgColRows.map((col) => col.column_name));

        // Copy matching columns in SQLite & PostgreSQL, skipping identity `seq`
        const columns = (pgColSet.size > 0
          ? sqliteCols.filter((col) => pgColSet.has(col) && col !== 'seq')
          : sqliteCols.filter((col) => col !== 'seq'));

        const sourceRows = sqliteDb.prepare(`SELECT * FROM ${tableIdent}`).all() as Record<string, unknown>[];
        const sourceCount = sourceRows.length;

        let migratedRows = 0;
        if (!verifyOnly && sourceCount > 0 && columns.length > 0) {
          const pkCols = TABLE_PRIMARY_KEYS[table];
          const colListSql = columns.map(sanitizeSqlIdentifier).join(', ');
          const placeholders = columns.map(() => '?').join(', ');
          const pkListSql = pkCols.map(sanitizeSqlIdentifier).join(', ');
          const updateCols = columns.filter((col) => !pkCols.includes(col));
          const conflictClause =
            insertOnly || updateCols.length === 0
              ? `ON CONFLICT (${pkListSql}) DO NOTHING`
              : `ON CONFLICT (${pkListSql}) DO UPDATE SET ${updateCols
                  .map((col) => `${sanitizeSqlIdentifier(col)} = excluded.${sanitizeSqlIdentifier(col)}`)
                  .join(', ')}`;

          const insertSql = `INSERT INTO ${tableIdent} (${colListSql}) VALUES (${placeholders}) ${conflictClause}`;
          for (const row of sourceRows) {
            const values = columns.map((col) => {
              const val = row[col];
              if (val instanceof Uint8Array && !Buffer.isBuffer(val)) {
                return Buffer.from(val);
              }
              return val === undefined ? null : (val as string | number | Buffer | null);
            });
            await tx.run(insertSql, ...values);
            migratedRows += 1;
          }
        }

        const targetRow = await tx.get<{ count: number | string }>(
          `SELECT COUNT(*) AS count FROM ${tableIdent}`
        );
        const targetCount = Number(targetRow?.count ?? 0);
        tableReports.push({ table, sourceCount, migratedRows, targetCount });
      }
    };

    if ('transaction' in pgDb && typeof pgDb.transaction === 'function') {
      await pgDb.transaction(copyWork);
    } else {
      await copyWork(pgDb);
    }

    const mismatches = tableReports.filter((r) => !verifyOnly && r.targetCount < r.sourceCount);
    return {
      ok: mismatches.length === 0,
      sourceSqlitePath,
      backupArtifact: backupPath,
      verifyOnly,
      insertOnly,
      tablesChecked: tableReports.length,
      totalSourceRows: tableReports.reduce((sum, r) => sum + r.sourceCount, 0),
      totalMigratedRows: tableReports.reduce((sum, r) => sum + r.migratedRows, 0),
      totalTargetRows: tableReports.reduce((sum, r) => sum + r.targetCount, 0),
      mismatches,
      tables: tableReports
    };
  } finally {
    sqliteDb.close();
  }
}

async function main() {
  const args = process.argv.slice(2);
  const { projectRoot, readEnv } = loadEnvironment();
  const sourceArg = parseFlag(args, '--source=') || readEnv('SOURCE_DATABASE_PATH') || readEnv('DATABASE_PATH');
  const sourceSqlitePath = sourceArg ? resolve(projectRoot, sourceArg) : resolve(projectRoot, 'data', 'vyora.sqlite');
  const databaseUrl = readEnv('DATABASE_URL');
  const rawSslMode = readEnv('DATABASE_SSL_MODE') || readEnv('PGSSLMODE');
  const rawPoolMax = Number(readEnv('DATABASE_POOL_MAX'));
  const insertOnly = args.includes('--insert-only');
  const verifyOnly = args.includes('--verify-only');

  if (!databaseUrl) {
    throw new Error(
      'DATABASE_URL is required to migrate SQLite data into PostgreSQL. Set DATABASE_URL to your Neon/Render PostgreSQL connection string.'
    );
  }

  const pgDb = createPostgresAdapter({
    connectionString: databaseUrl,
    sslMode: rawSslMode || undefined,
    poolMax: Number.isInteger(rawPoolMax) && rawPoolMax >= 1 ? rawPoolMax : undefined
  });

  try {
    const report = await migrateSqliteToPostgres({
      sourceSqlitePath,
      backupDir: resolve(projectRoot, 'data', 'backups'),
      pgDb,
      insertOnly,
      verifyOnly
    });
    console.info(JSON.stringify(report, null, 2));
    if (!report.ok) {
      process.exitCode = 1;
    }
  } finally {
    await pgDb.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('migrate-sqlite-to-postgres.ts')) {
  main().catch((error) => {
    console.error('[db:migrate:sqlite-to-pg] Failed:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
