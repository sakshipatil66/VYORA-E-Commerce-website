import dotenv from 'dotenv';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { DbClient } from './types';
import { createPostgresAdapter } from './postgres-adapter';
import { createSqliteAdapter } from './sqlite-adapter';

export interface OpenDatabaseOptions {
  readOnly?: boolean;
  allowBaselineSqlite?: boolean;
  requireTarget?: boolean;
}

export interface OpenedDatabaseContext {
  db: DbClient;
  dialect: 'postgres' | 'sqlite';
  targetDescription: string;
  readEnv: (name: string) => string;
}

export const loadEnvironment = () => {
  const projectRoot = resolve(import.meta.dirname, '..', '..');
  const envPath = join(projectRoot, '.env');
  const envFilePresent = existsSync(envPath);
  const envResult = envFilePresent ? dotenv.config({ path: envPath }) : null;
  const envFileValues = envResult?.parsed || {};

  const readEnv = (name: string): string =>
    Object.prototype.hasOwnProperty.call(process.env, name)
      ? (process.env[name] ?? '').trim()
      : (envFileValues[name] ?? '').trim();

  return { projectRoot, readEnv };
};

export const openConfiguredDatabase = (
  options: OpenDatabaseOptions = {}
): OpenedDatabaseContext => {
  const { projectRoot, readEnv } = loadEnvironment();
  const databaseUrl = readEnv('DATABASE_URL');
  const rawSslMode = readEnv('DATABASE_SSL_MODE') || readEnv('PGSSLMODE');
  const rawPoolMax = Number(readEnv('DATABASE_POOL_MAX'));
  const rawDatabasePath = readEnv('DATABASE_PATH');
  const baselineSqlitePath = resolve(projectRoot, 'data', 'vyora.sqlite');

  if (databaseUrl) {
    const db = createPostgresAdapter({
      connectionString: databaseUrl,
      sslMode: rawSslMode || undefined,
      poolMax: Number.isInteger(rawPoolMax) && rawPoolMax >= 1 ? rawPoolMax : undefined
    });
    return {
      db,
      dialect: 'postgres',
      targetDescription: 'postgresql (DATABASE_URL)',
      readEnv
    };
  }

  if (options.requireTarget !== false && !rawDatabasePath) {
    throw new Error(
      'Neither DATABASE_URL (PostgreSQL) nor DATABASE_PATH (SQLite) is set. Set DATABASE_URL for PostgreSQL or an isolated DATABASE_PATH for SQLite.'
    );
  }

  const resolvedPath = rawDatabasePath ? resolve(projectRoot, rawDatabasePath) : baselineSqlitePath;
  if (!options.allowBaselineSqlite && resolvedPath === baselineSqlitePath) {
    throw new Error(
      `Refusing write/init operation against protected baseline SQLite file (${baselineSqlitePath}). Use DATABASE_URL (PostgreSQL) or an isolated DATABASE_PATH.`
    );
  }

  if (options.readOnly && !existsSync(resolvedPath)) {
    throw new Error(`SQLite database does not exist at ${resolvedPath}`);
  }
  if (!options.readOnly) {
    mkdirSync(dirname(resolvedPath), { recursive: true });
  }

  const db = createSqliteAdapter({
    databasePath: resolvedPath,
    readOnly: options.readOnly
  });

  return {
    db,
    dialect: 'sqlite',
    targetDescription: `sqlite (${resolvedPath})`,
    readEnv
  };
};
