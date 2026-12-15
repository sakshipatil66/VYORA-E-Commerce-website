import { openConfiguredDatabase } from '../src/db/connect';
import {
  VYORA_CORE_TABLES,
  ensurePostgresSchema,
  verifyPostgresSchema
} from '../src/db/schema-postgres';
import { ensureSqliteSchema, verifySqliteSchema } from '../src/db/schema-sqlite';
import { seedCatalogDefaults } from '../src/db/seed-catalog';

async function main() {
  const { db, dialect, targetDescription } = openConfiguredDatabase();
  try {
    console.info(`[db:init] Initializing schema on ${targetDescription}...`);

    if (dialect === 'postgres') {
      const migrationResult = await ensurePostgresSchema(db, { verifyAllObjects: true });
      const verification = await verifyPostgresSchema(db);
      if (!verification.valid) {
        throw new Error(
          `PostgreSQL verification failed: missing tables [${verification.missingTables.join(', ')}], missing indexes [${verification.missingIndexes.join(', ')}]`
        );
      }
      const catalogResult = await seedCatalogDefaults(db);
      console.info(
        JSON.stringify(
          {
            ok: true,
            dialect,
            appliedMigrations: migrationResult.appliedVersions,
            skippedMigrations: migrationResult.skippedVersions,
            coreTablesVerified: VYORA_CORE_TABLES.length,
            catalogSeeded: catalogResult
          },
          null,
          2
        )
      );
    } else {
      await ensureSqliteSchema(db);
      const verification = await verifySqliteSchema(db);
      if (!verification.valid) {
        throw new Error(
          `SQLite verification failed: missing tables [${verification.missingTables.join(', ')}]`
        );
      }
      const catalogResult = await seedCatalogDefaults(db);
      console.info(
        JSON.stringify(
          {
            ok: true,
            dialect,
            coreTablesVerified: VYORA_CORE_TABLES.length,
            catalogSeeded: catalogResult
          },
          null,
          2
        )
      );
    }
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error('[db:init] Failed:', error instanceof Error ? error.message : String(error));
  process.exit(1);
});
