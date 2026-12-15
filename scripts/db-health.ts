import { openConfiguredDatabase } from '../src/db/connect';
import {
  VYORA_CORE_TABLES,
  verifyPostgresSchema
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
  try {
    const health = await db.healthCheck();
    if (health.status !== 'connected') {
      throw new Error(`Database unavailable on ${targetDescription}`);
    }

    const schemaResult =
      dialect === 'postgres'
        ? await verifyPostgresSchema(db)
        : await verifySqliteSchema(db);

    const integrity = schemaResult.valid
      ? await checkRelationalIntegrity(dialect, db)
      : { valid: false, issues: ['Skipped FK checks because schema is incomplete.'] };

    const report = {
      ok: schemaResult.valid && integrity.valid,
      dialect,
      status: health.status,
      tableCount: health.tableCount,
      expectedCoreTables: VYORA_CORE_TABLES.length,
      schemaValid: schemaResult.valid,
      missingTables: schemaResult.missingTables,
      missingIndexes: 'missingIndexes' in schemaResult ? schemaResult.missingIndexes : [],
      integrityValid: integrity.valid,
      integrityIssues: integrity.issues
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
