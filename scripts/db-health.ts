import { openConfiguredDatabase } from '../src/db/connect';
import { createReadOnlyDbGuard } from '../src/db/read-only-guard';
import {
  VYORA_CORE_TABLES,
  type PostgresMigrationAndSchemaVerificationResult,
  verifyPostgresMigrationsAndSchema
} from '../src/db/schema-postgres';
import { verifySqliteSchema } from '../src/db/schema-sqlite';

async function checkRelationalIntegrity(
  dialect: 'postgres' | 'sqlite',
  db: ReturnType<typeof openConfiguredDatabase>['db']
): Promise<{ valid: boolean; issues: string[] }> {
  const issues: string[] = [];

  if (dialect === 'sqlite') {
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

  for (const check of orphanChecks) {
    const row = await db.get<{ count: number | string }>(check.sql);
    const orphanCount = Number(row?.count ?? 0);
    if (orphanCount > 0) {
      issues.push(`Orphan rows detected in ${check.label}: ${orphanCount}`);
    }
  }

  return { valid: issues.length === 0, issues };
}

async function main() {
  const { db, dialect, targetDescription } = openConfiguredDatabase({
    readOnly: true,
    allowBaselineSqlite: true
  });
  const { db: readOnlyDb, getStats } = createReadOnlyDbGuard(db);
  try {
    const health = await readOnlyDb.healthCheck();
    if (health.status !== 'connected') {
      throw new Error(`Database unavailable on ${targetDescription}`);
    }

    const pgResult: PostgresMigrationAndSchemaVerificationResult | null =
      dialect === 'postgres'
        ? await verifyPostgresMigrationsAndSchema(db)
        : null;
    const schemaResult =
      pgResult ?? (await verifySqliteSchema(readOnlyDb));

    const canCheckIntegrity =
      pgResult !== null
        ? pgResult.missingTables.length === 0 && pgResult.connectivityOk
        : schemaResult.valid;

    const integrity = canCheckIntegrity
      ? await checkRelationalIntegrity(dialect, readOnlyDb)
      : { valid: false, issues: ['Skipped FK checks because schema is incomplete.'] };

    const report = {
      ok: schemaResult.valid && integrity.valid,
      dialect,
      status: health.status,
      tableCount: health.tableCount,
      expectedCoreTables: VYORA_CORE_TABLES.length,
      schemaValid:
        pgResult !== null
          ? pgResult.missingTables.length === 0 && pgResult.missingIndexes.length === 0
          : schemaResult.valid,
      missingTables: schemaResult.missingTables,
      missingIndexes: 'missingIndexes' in schemaResult ? schemaResult.missingIndexes : [],
      ...(pgResult !== null
        ? {
            connectivityOk: pgResult.connectivityOk,
            migrationsTablePresent: pgResult.migrationsTablePresent,
            migrationsValid: pgResult.migrationsValid,
            expectedMigrations: pgResult.expectedMigrations,
            appliedMigrations: pgResult.appliedMigrations,
            missingMigrations: pgResult.missingMigrations,
            mismatchedMigrations: pgResult.mismatchedMigrations,
            unknownAppliedMigrations: pgResult.unknownAppliedMigrations,
            validationIssues: pgResult.issues
          }
        : {}),
      integrityValid: integrity.valid,
      integrityIssues: integrity.issues,
      readOnlyStats: pgResult !== null
        ? {
            readOnlyEnforced: true as const,
            readQueriesExecuted: pgResult.readOnlyStats.readQueriesExecuted + getStats().readQueriesExecuted,
            blockedWriteAttempts: pgResult.readOnlyStats.blockedWriteAttempts + getStats().blockedWriteAttempts
          }
        : getStats()
    };

    console.info(JSON.stringify(report, null, 2));
    if (!report.ok) {
      process.exitCode = 1;
    }
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error('[db:health] Failed:', error instanceof Error ? error.message : String(error));
  process.exit(1);
});
