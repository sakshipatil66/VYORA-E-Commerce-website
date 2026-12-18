import { AsyncLocalStorage } from 'node:async_hooks';
import { Pool, type PoolClient, type PoolConfig } from 'pg';
import type {
  DbClient,
  DbExecutor,
  DbHealthStatus,
  DbRunResult,
  NamedSqlParams,
  QueryParamsInput,
  SqlParam
} from './types';

export interface PostgresAdapterOptions {
  connectionString: string;
  sslMode?: string;
  poolMax?: number;
  idleTimeoutMs?: number;
  connectionTimeoutMs?: number;
}

const isPlainNamedParamsObject = (
  value: unknown
): value is NamedSqlParams => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  return !(value instanceof Buffer) && !ArrayBuffer.isView(value);
};

const toPostgresValue = (value: SqlParam): unknown => {
  if (value === undefined || value === null) return null;
  if (Buffer.isBuffer(value)) return value;
  if (ArrayBuffer.isView(value)) {
    return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  }
  return value;
};

const SSL_QUERY_PARAM_KEYS = new Set([
  'ssl',
  'sslmode',
  'sslrootcert',
  'sslcert',
  'sslkey',
  'sslpassword',
  'sslcrl',
  'uselibpqcompat',
  'sslnegotiation'
]);

const sanitizePgErrorMessage = (error: unknown): string => {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  return raw
    .replace(/(postgres(?:ql)?:\/\/)([^/\s]+@)/gi, '$1***@')
    .replace(
      /([?&](?:password|pass|pwd|sslpassword|token|secret|api_key|apikey|access_token)=)[^&\s"']+/gi,
      '$1***'
    )
    .replace(/(Bearer\s+)\S+/gi, '$1***');
};

const sanitizePgError = (error: unknown): Error => {
  const sanitized = new Error(sanitizePgErrorMessage(error));
  if (error instanceof Error) {
    sanitized.name = error.name;
    const extra = error as Error & {
      code?: unknown;
      constraint?: unknown;
      table?: unknown;
      status?: unknown;
      expose?: unknown;
      upstreamStatus?: unknown;
      isDeterministic?: unknown;
      isUncertainOutcome?: unknown;
    };
    const target = sanitized as Error & {
      code?: unknown;
      constraint?: unknown;
      table?: unknown;
      status?: unknown;
      expose?: unknown;
      upstreamStatus?: unknown;
      isDeterministic?: unknown;
      isUncertainOutcome?: unknown;
    };
    if (typeof extra.code === 'string') target.code = extra.code;
    if (typeof extra.constraint === 'string') target.constraint = extra.constraint;
    if (typeof extra.table === 'string') target.table = extra.table;
    if (typeof extra.status === 'number') target.status = extra.status;
    if (typeof extra.expose === 'boolean') target.expose = extra.expose;
    if (typeof extra.upstreamStatus === 'number') target.upstreamStatus = extra.upstreamStatus;
    if (typeof extra.isDeterministic === 'boolean') target.isDeterministic = extra.isDeterministic;
    if (typeof extra.isUncertainOutcome === 'boolean') target.isUncertainOutcome = extra.isUncertainOutcome;
  }
  return sanitized;
};

const getSearchParamCaseInsensitive = (
  searchParams: URLSearchParams,
  targetKey: string
): string => {
  const lowerTarget = targetKey.toLowerCase();
  for (const [key, value] of searchParams.entries()) {
    if (key.toLowerCase() === lowerTarget) {
      return value.trim().toLowerCase();
    }
  }
  return '';
};

export const preparePostgresConnection = (
  connectionString: string,
  sslModeOverride?: string
): { sanitizedConnectionString: string; ssl: PoolConfig['ssl'] } => {
  let parsed: URL;
  try {
    parsed = new URL(connectionString.trim());
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URI.');
  }

  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error(
      `DATABASE_URL must use a postgres:// or postgresql:// protocol (received "${parsed.protocol}").`
    );
  }

  const urlSslMode = getSearchParamCaseInsensitive(parsed.searchParams, 'sslmode');
  const urlSsl = getSearchParamCaseInsensitive(parsed.searchParams, 'ssl');
  const normalizedOverride = (sslModeOverride || '').trim().toLowerCase();

  const keysToDelete: string[] = [];
  for (const key of parsed.searchParams.keys()) {
    if (SSL_QUERY_PARAM_KEYS.has(key.toLowerCase())) {
      keysToDelete.push(key);
    }
  }
  for (const key of keysToDelete) {
    parsed.searchParams.delete(key);
  }

  let effectiveMode = normalizedOverride || urlSslMode;
  if (!effectiveMode && urlSsl) {
    if (urlSsl === '0' || urlSsl === 'false' || urlSsl === 'off' || urlSsl === 'disable') {
      effectiveMode = 'disable';
    } else if (urlSsl === 'no-verify') {
      effectiveMode = 'no-verify';
    } else {
      effectiveMode = 'require';
    }
  }
  if (!effectiveMode) {
    effectiveMode = 'require';
  }

  let ssl: PoolConfig['ssl'];
  if (effectiveMode === 'disable' || effectiveMode === 'false' || effectiveMode === 'off') {
    ssl = false;
  } else if (
    effectiveMode === 'no-verify' ||
    effectiveMode === 'allow' ||
    effectiveMode === 'prefer'
  ) {
    ssl = { rejectUnauthorized: false };
  } else {
    ssl = { rejectUnauthorized: true };
  }

  return {
    sanitizedConnectionString: parsed.toString(),
    ssl
  };
};

export const resolvePostgresSslConfig = (
  connectionString: string,
  sslModeOverride?: string
): PoolConfig['ssl'] => preparePostgresConnection(connectionString, sslModeOverride).ssl;

const readDollarTag = (sql: string, start: number): string | null => {
  if (sql[start] !== '$') return null;
  const rest = sql.slice(start + 1);
  const match = /^([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(rest);
  return match ? `$${match[1] ?? ''}$` : null;
};

export const translateSqlAndParams = (
  sql: string,
  params: QueryParamsInput
): { text: string; values: unknown[] } => {
  const hasNamedParams =
    params.length === 1 && isPlainNamedParamsObject(params[0]);
  const namedParams = hasNamedParams ? (params[0] as NamedSqlParams) : null;
  const positionalValues = hasNamedParams
    ? []
    : (params as readonly SqlParam[]).map(toPostgresValue);

  let out = '';
  const values: unknown[] = [];
  const namedSlotByKey = new Map<string, number>();
  let positionalCount = 0;
  let hasQuestionPlaceholders = false;
  let hasDollarPlaceholders = false;
  let maxDollarIndex = 0;

  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];

    // Single-quoted string literal ('...''...')
    if (ch === "'") {
      let end = i + 1;
      while (end < sql.length) {
        if (sql[end] === "'" && sql[end + 1] === "'") {
          end += 2;
          continue;
        }
        if (sql[end] === "'") {
          end += 1;
          break;
        }
        end += 1;
      }
      out += sql.slice(i, end);
      i = end;
      continue;
    }

    // Double-quoted identifier ("...""...")
    if (ch === '"') {
      let end = i + 1;
      while (end < sql.length) {
        if (sql[end] === '"' && sql[end + 1] === '"') {
          end += 2;
          continue;
        }
        if (sql[end] === '"') {
          end += 1;
          break;
        }
        end += 1;
      }
      out += sql.slice(i, end);
      i = end;
      continue;
    }

    // Line comment (-- ...)
    if (ch === '-' && next === '-') {
      const nl = sql.indexOf('\n', i + 2);
      const end = nl === -1 ? sql.length : nl + 1;
      out += sql.slice(i, end);
      i = end;
      continue;
    }

    // Block comment (/* ... */)
    if (ch === '/' && next === '*') {
      const close = sql.indexOf('*/', i + 2);
      const end = close === -1 ? sql.length : close + 2;
      out += sql.slice(i, end);
      i = end;
      continue;
    }

    // Dollar-quoted string ($tag$...$tag$)
    if (ch === '$') {
      const tag = readDollarTag(sql, i);
      if (tag) {
        const close = sql.indexOf(tag, i + tag.length);
        const end = close === -1 ? sql.length : close + tag.length;
        out += sql.slice(i, end);
        i = end;
        continue;
      }
    }

    // PostgreSQL type cast (::type) must be skipped before named-parameter scanning
    if (ch === ':' && next === ':') {
      out += '::';
      i += 2;
      continue;
    }

    // Numeric positional placeholder ($1, $2, ...)
    if (ch === '$') {
      const dollarNumMatch = /^([0-9]+)/.exec(sql.slice(i + 1));
      if (dollarNumMatch) {
        if (hasNamedParams) {
          throw new Error(
            `Cannot mix positional "$${dollarNumMatch[1]}" placeholders with a named parameter object.`
          );
        }
        const paramIndex = Number(dollarNumMatch[1]);
        if (!Number.isInteger(paramIndex) || paramIndex < 1) {
          throw new Error(
            `Invalid positional SQL placeholder: $${dollarNumMatch[1]}.`
          );
        }
        hasDollarPlaceholders = true;
        if (paramIndex > maxDollarIndex) {
          maxDollarIndex = paramIndex;
        }
        out += `$${paramIndex}`;
        i += 1 + dollarNumMatch[1].length;
        continue;
      }
    }

    // Named parameters ($name or :name when a named param object is provided)
    if (namedParams && (ch === '$' || ch === ':')) {
      const identMatch = /^[A-Za-z_][A-Za-z0-9_]*/.exec(sql.slice(i + 1));
      if (identMatch) {
        const rawKey = `${ch}${identMatch[0]}`;
        const bareKey = identMatch[0];
        const lookupKey = Object.prototype.hasOwnProperty.call(namedParams, rawKey)
          ? rawKey
          : Object.prototype.hasOwnProperty.call(namedParams, bareKey)
            ? bareKey
            : null;
        if (!lookupKey) {
          throw new Error(`Missing named SQL parameter: ${rawKey}`);
        }
        let slot = namedSlotByKey.get(lookupKey);
        if (!slot) {
          values.push(toPostgresValue(namedParams[lookupKey]));
          slot = values.length;
          namedSlotByKey.set(lookupKey, slot);
        }
        out += `$${slot}`;
        i += 1 + identMatch[0].length;
        continue;
      }
    }

    // Positional '?' -> '$1, $2, ...'
    if (ch === '?') {
      if (hasNamedParams) {
        throw new Error('Cannot mix positional "?" placeholders with a named parameter object.');
      }
      hasQuestionPlaceholders = true;
      positionalCount += 1;
      out += `$${positionalCount}`;
      i += 1;
      continue;
    }

    out += ch;
    i += 1;
  }

  if (hasQuestionPlaceholders && hasDollarPlaceholders) {
    throw new Error(
      'Cannot mix "?" and "$N" positional placeholders in the same SQL query.'
    );
  }

  if (hasNamedParams) {
    return { text: out, values };
  }

  if (hasQuestionPlaceholders) {
    if (positionalCount !== positionalValues.length) {
      throw new Error(
        `SQL parameter count mismatch: query has ${positionalCount} placeholders but received ${positionalValues.length} parameters.`
      );
    }
    return { text: out, values: positionalValues };
  }

  if (hasDollarPlaceholders) {
    if (maxDollarIndex !== positionalValues.length) {
      throw new Error(
        `SQL parameter count mismatch: query references $${maxDollarIndex} but received ${positionalValues.length} parameters.`
      );
    }
    return { text: out, values: positionalValues };
  }

  if (positionalValues.length > 0) {
    throw new Error(
      `SQL parameter count mismatch: query has 0 placeholders but received ${positionalValues.length} parameters.`
    );
  }

  return { text: out, values: [] };
};

interface PostgresTxFrame {
  executor: DbExecutor;
  client: PoolClient;
  childQueue: Promise<void>;
}

const enqueueOnFrame = async <T>(
  frame: PostgresTxFrame,
  work: () => Promise<T>
): Promise<T> => {
  const previous = frame.childQueue;
  let release!: () => void;
  frame.childQueue = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    return await work();
  } finally {
    release();
  }
};

export const createPostgresAdapter = (
  options: PostgresAdapterOptions
): DbClient => {
  const {
    connectionString,
    sslMode,
    poolMax = 5,
    idleTimeoutMs = 20_000,
    connectionTimeoutMs = 15_000
  } = options;

  const trimmedUrl = connectionString.trim();
  if (!trimmedUrl) {
    throw new Error('DATABASE_URL is required for PostgreSQL.');
  }

  const { sanitizedConnectionString, ssl } = preparePostgresConnection(
    trimmedUrl,
    sslMode
  );
  const clampedPoolMax = Number.isInteger(poolMax)
    ? Math.min(20, Math.max(1, poolMax))
    : 5;

  const pool = new Pool({
    connectionString: sanitizedConnectionString,
    ssl,
    max: clampedPoolMax,
    idleTimeoutMillis: idleTimeoutMs,
    connectionTimeoutMillis: connectionTimeoutMs,
    keepAlive: true,
    allowExitOnIdle: true
  });

  pool.on('error', (error: Error) => {
    console.error(
      `[postgres-pool] Idle client error: ${sanitizePgErrorMessage(error)}`
    );
  });

  const txStorage = new AsyncLocalStorage<PostgresTxFrame>();
  let closed = false;
  let savepointCounter = 0;

  const assertOpen = () => {
    if (closed) {
      throw new Error('PostgreSQL adapter pool is already closed.');
    }
  };

  const makeExecutor = (target: Pool | PoolClient): DbExecutor => ({
    dialect: 'postgres',
    async get<T = Record<string, unknown>>(
      sql: string,
      ...params: QueryParamsInput
    ): Promise<T | undefined> {
      assertOpen();
      const { text, values } = translateSqlAndParams(sql, params);
      try {
        const result = await target.query(text, values);
        return result.rows[0] as T | undefined;
      } catch (error) {
        throw sanitizePgError(error);
      }
    },
    async all<T = Record<string, unknown>>(
      sql: string,
      ...params: QueryParamsInput
    ): Promise<T[]> {
      assertOpen();
      const { text, values } = translateSqlAndParams(sql, params);
      try {
        const result = await target.query(text, values);
        return result.rows as T[];
      } catch (error) {
        throw sanitizePgError(error);
      }
    },
    async run(sql: string, ...params: QueryParamsInput): Promise<DbRunResult> {
      assertOpen();
      const { text, values } = translateSqlAndParams(sql, params);
      try {
        const result = await target.query(text, values);
        return {
          changes: result.rowCount ?? 0
        };
      } catch (error) {
        throw sanitizePgError(error);
      }
    },
    async exec(sql: string): Promise<void> {
      assertOpen();
      try {
        await target.query(sql);
      } catch (error) {
        throw sanitizePgError(error);
      }
    }
  });

  const poolExecutor = makeExecutor(pool);
  const activeExecutor = (): DbExecutor =>
    txStorage.getStore()?.executor ?? poolExecutor;

  const client: DbClient = {
    dialect: 'postgres',
    get: (sql, ...params) => activeExecutor().get(sql, ...params),
    all: (sql, ...params) => activeExecutor().all(sql, ...params),
    run: (sql, ...params) => activeExecutor().run(sql, ...params),
    exec: (sql) => activeExecutor().exec(sql),
    isInTransaction: () => Boolean(txStorage.getStore()),

    async transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
      assertOpen();
      const activeFrame = txStorage.getStore();
      if (activeFrame) {
        return enqueueOnFrame(activeFrame, async () => {
          assertOpen();
          savepointCounter += 1;
          const savepoint = `sp_vyora_${savepointCounter}`;
          await activeFrame.executor.exec(`SAVEPOINT ${savepoint}`);
          const nestedFrame: PostgresTxFrame = {
            executor: activeFrame.executor,
            client: activeFrame.client,
            childQueue: Promise.resolve()
          };
          try {
            const result = await txStorage.run(nestedFrame, () =>
              fn(nestedFrame.executor)
            );
            await activeFrame.executor.exec(`RELEASE SAVEPOINT ${savepoint}`);
            return result;
          } catch (error) {
            try {
              await activeFrame.executor.exec(
                `ROLLBACK TO SAVEPOINT ${savepoint}`
              );
              await activeFrame.executor.exec(`RELEASE SAVEPOINT ${savepoint}`);
            } catch {
              // Preserve original transaction failure if rollback fails
            }
            throw error;
          }
        });
      }

      let poolClient: PoolClient;
      try {
        poolClient = await pool.connect();
      } catch (connectError) {
        throw sanitizePgError(connectError);
      }
      const txExecutor = makeExecutor(poolClient);
      let shouldDestroyClient = false;
      try {
        try {
          await poolClient.query('BEGIN');
        } catch (beginError) {
          shouldDestroyClient = true;
          throw sanitizePgError(beginError);
        }

        const rootFrame: PostgresTxFrame = {
          executor: txExecutor,
          client: poolClient,
          childQueue: Promise.resolve()
        };
        const result = await txStorage.run(rootFrame, () => fn(txExecutor));
        await poolClient.query('COMMIT');
        return result;
      } catch (error) {
        if (!shouldDestroyClient) {
          try {
            await poolClient.query('ROLLBACK');
          } catch {
            shouldDestroyClient = true;
            // Preserve original transaction failure if rollback fails
          }
        }
        throw sanitizePgError(error);
      } finally {
        if (shouldDestroyClient) {
          poolClient.release(true);
        } else {
          poolClient.release();
        }
      }
    },

    async getTableColumns(tableName: string): Promise<string[]> {
      const rows = await client.all<{ column_name: string }>(
        `SELECT column_name
         FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = ?
         ORDER BY ordinal_position ASC`,
        tableName
      );
      return rows.map((row) => row.column_name);
    },

    async getTableCount(): Promise<number> {
      const row = await client.get<{ count: number }>(
        "SELECT COUNT(*)::int AS count FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'"
      );
      return Number(row?.count ?? 0);
    },

    async healthCheck(): Promise<DbHealthStatus> {
      try {
        const probe = await client.get<{ connected: number }>(
          'SELECT 1 AS connected'
        );
        if (Number(probe?.connected) !== 1) {
          throw new Error('PostgreSQL connectivity probe failed');
        }
        const tableCount = await client.getTableCount();
        return {
          provider: 'postgres',
          status: 'connected',
          tableCount
        };
      } catch {
        return {
          provider: 'postgres',
          status: 'unavailable'
        };
      }
    },

    async close(): Promise<void> {
      if (closed) return;
      if (txStorage.getStore()) {
        throw new Error(
          'Cannot close PostgreSQL adapter from inside an active transaction.'
        );
      }
      closed = true;
      await pool.end();
    }
  };

  return client;
};
