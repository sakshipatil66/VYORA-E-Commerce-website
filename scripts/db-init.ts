import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadEnvironment, openConfiguredDatabase } from '../src/db/connect';
import { createReadOnlyDbGuard } from '../src/db/read-only-guard';
import {
  POSTGRES_SCHEMA_MIGRATIONS,
  VYORA_CORE_TABLES,
  ensurePostgresSchema,
  verifyPostgresMigrationsAndSchema,
  verifyPostgresSchema
} from '../src/db/schema-postgres';
import { ensureSqliteSchema, verifySqliteSchema } from '../src/db/schema-sqlite';
import { seedCatalogDefaults } from '../src/db/seed-catalog';

async function main() {
  const args = process.argv.slice(2);
  const explicitDryRun = args.includes('--dry-run');
  const confirm = args.includes('--confirm');
  const shouldSeedCatalog = args.includes('--seed-catalog');
  const dryRun = explicitDryRun || !confirm;

  if (dryRun) {
    const { projectRoot, readEnv } = loadEnvironment();
    const databaseUrl = readEnv('DATABASE_URL');
    const rawDatabasePath = readEnv('DATABASE_PATH');
    const baselineSqlitePath = resolve(projectRoot, 'data', 'vyora.sqlite');

    if (!databaseUrl) {
      if (!rawDatabasePath) {
        throw new Error(
          'Neither DATABASE_URL (PostgreSQL) nor DATABASE_PATH (SQLite) is set. Set DATABASE_URL for PostgreSQL or an isolated DATABASE_PATH for SQLite.'
        );
      }
      const resolvedPath = resolve(projectRoot, rawDatabasePath);
      if (resolvedPath === baselineSqlitePath) {
        throw new Error(
          `Refusing write/init operation against protected baseline SQLite file (${baselineSqlitePath}). Use DATABASE_URL (PostgreSQL) or an isolated DATABASE_PATH.`
        );
      }
      if (!existsSync(resolvedPath)) {
        console.info(
          JSON.stringify(
            {
              ok: true,
              mode: 'dry-run',
              dialect: 'sqlite',
              target: `sqlite (${resolvedPath})`,
              databaseExists: false,
              wouldCreateDatabaseFile: true,
              plannedAction: 'create_sqlite_schema',
              coreTablesExpected: VYORA_CORE_TABLES.length,
              missingTables: [...VYORA_CORE_TABLES],
              plannedCatalogSeed: shouldSeedCatalog,
              confirmRequired: '--confirm',
              ...(shouldSeedCatalog ? {} : { seedCatalogFlag: '--seed-catalog' }),
              mutationsPerformed: false
            },
            null,
            2
          )
        );
        return;
      }
    }

    const { db, dialect, targetDescription } = openConfiguredDatabase({
      readOnly: true,
      allowBaselineSqlite: false
    });
    try {
      if (dialect === 'postgres') {
        const pgCheck = await verifyPostgresMigrationsAndSchema(db);
        if (!pgCheck.connectivityOk) {
          throw new Error(
            `PostgreSQL connectivity validation failed during dry-run: ${pgCheck.issues.join(' | ')}`
          );
        }
        const plannedMigrations = POSTGRES_SCHEMA_MIGRATIONS
          .map((m) => m.version)
          .filter((version) => !pgCheck.appliedMigrations.includes(version));
        console.info(
          JSON.stringify(
            {
              ok: true,
              mode: 'dry-run',
              dialect,
              target: targetDescription,
              connectivityOk: pgCheck.connectivityOk,
              migrationsTablePresent: pgCheck.migrationsTablePresent,
              plannedAction:
                plannedMigrations.length > 0 || pgCheck.missingTables.length > 0 || pgCheck.missingIndexes.length > 0
                  ? 'apply_postgres_schema_migrations'
                  : 'verify_postgres_schema_only',
              appliedMigrations: pgCheck.appliedMigrations,
              plannedMigrations,
              mismatchedMigrations: pgCheck.mismatchedMigrations,
              unknownAppliedMigrations: pgCheck.unknownAppliedMigrations,
              coreTablesExpected: VYORA_CORE_TABLES.length,
              missingTables: pgCheck.missingTables,
              missingIndexes: pgCheck.missingIndexes,
              plannedCatalogSeed: shouldSeedCatalog,
              confirmRequired: '--confirm',
              ...(shouldSeedCatalog ? {} : { seedCatalogFlag: '--seed-catalog' }),
              readOnlyStats: pgCheck.readOnlyStats,
              mutationsPerformed: false
            },
            null,
            2
          )
        );
      } else {
        const { db: readOnlyDb, getStats } = createReadOnlyDbGuard(db);
        const verification = await verifySqliteSchema(readOnlyDb);
        console.info(
          JSON.stringify(
            {
              ok: true,
              mode: 'dry-run',
              dialect,
              target: targetDescription,
              databaseExists: true,
              wouldCreateDatabaseFile: false,
              plannedAction: verification.valid ? 'verify_sqlite_schema_only' : 'ensure_sqlite_schema',
              coreTablesExpected: VYORA_CORE_TABLES.length,
              missingTables: verification.missingTables,
              plannedCatalogSeed: shouldSeedCatalog,
              confirmRequired: '--confirm',
              ...(shouldSeedCatalog ? {} : { seedCatalogFlag: '--seed-catalog' }),
              readOnlyStats: getStats(),
              mutationsPerformed: false
            },
            null,
            2
          )
        );
      }
      return;
    } finally {
      await db.close();
    }
  }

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
      const catalogResult = shouldSeedCatalog ? await seedCatalogDefaults(db) : null;
      console.info(
        JSON.stringify(
          {
            ok: true,
            mode: 'execute',
            dialect,
            appliedMigrations: migrationResult.appliedVersions,
            skippedMigrations: migrationResult.skippedVersions,
            coreTablesVerified: VYORA_CORE_TABLES.length,
            catalogSeeded: catalogResult,
            catalogSeedSkipped: !shouldSeedCatalog,
            ...(shouldSeedCatalog ? {} : { seedCatalogFlag: '--seed-catalog' })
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
      const catalogResult = shouldSeedCatalog ? await seedCatalogDefaults(db) : null;
      console.info(
        JSON.stringify(
          {
            ok: true,
            mode: 'execute',
            dialect,
            coreTablesVerified: VYORA_CORE_TABLES.length,
            catalogSeeded: catalogResult,
            catalogSeedSkipped: !shouldSeedCatalog,
            ...(shouldSeedCatalog ? {} : { seedCatalogFlag: '--seed-catalog' })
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
