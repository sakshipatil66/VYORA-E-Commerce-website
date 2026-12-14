import { AsyncLocalStorage } from 'node:async_hooks';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type {
  DbClient,
  DbExecutor,
  DbHealthStatus,
  DbRunResult,
  NamedSqlParams,
  QueryParamsInput,
  SqlParam
} from './types';

export interface SqliteAdapterOptions {
  databasePath: string;
  readOnly?: boolean;
}

const VALID_IDENTIFIER_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

const isPlainNamedParamsObject = (
  value: unknown
): value is NamedSqlParams => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  return !(value instanceof Buffer) && !ArrayBuffer.isView(value);
};

const toSqliteValue = (value: SqlParam): SQLInputValue => {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (Buffer.isBuffer(value)) {
    const view = new Uint8Array(new ArrayBuffer(value.length));
    view.set(value);
    return view;
  }
  return value;
};

type BoundSqliteParams =
  | { kind: 'named'; value: Record<string, SQLInputValue> }
  | { kind: 'positional'; values: SQLInputValue[] };

const bindSqliteParams = (params: QueryParamsInput): BoundSqliteParams => {
  if (params.length === 1 && isPlainNamedParamsObject(params[0])) {
    const bound: Record<string, SQLInputValue> = {};
    for (const [key, value] of Object.entries(params[0])) {
      bound[key] = toSqliteValue(value);
    }
    return { kind: 'named', value: bound };
  }
  return {
    kind: 'positional',
    values: (params as readonly SqlParam[]).map(toSqliteValue)
  };
};

export const createSqliteAdapter = (
  options: SqliteAdapterOptions
): DbClient => {
  const { databasePath, readOnly = false } = options;
  const db = readOnly
    ? new DatabaseSync(databasePath, { readOnly: true })
    : new DatabaseSync(databasePath);

  if (!readOnly) {
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA busy_timeout = 5000;
      PRAGMA foreign_keys = ON;
    `);
  } else {
    db.exec('PRAGMA foreign_keys = ON;');
  }

  interface SqliteTxFrame {
    executor: DbExecutor;
    childQueue: Promise<void>;
  }

  const txStorage = new AsyncLocalStorage<SqliteTxFrame>();
  let closed = false;
  let savepointCounter = 0;
  let txQueue: Promise<void> = Promise.resolve();

  const assertOpen = () => {
    if (closed) {
      throw new Error('SQLite adapter connection is already closed.');
    }
  };

  const rawExecutor: DbExecutor = {
    dialect: 'sqlite',
    async get<T = Record<string, unknown>>(
      sql: string,
      ...params: QueryParamsInput
    ): Promise<T | undefined> {
      assertOpen();
      const bound = bindSqliteParams(params);
      const stmt = db.prepare(sql);
      const row =
        bound.kind === 'named'
          ? stmt.get(bound.value)
          : stmt.get(...bound.values);
      return row as T | undefined;
    },
    async all<T = Record<string, unknown>>(
      sql: string,
      ...params: QueryParamsInput
    ): Promise<T[]> {
      assertOpen();
      const bound = bindSqliteParams(params);
      const stmt = db.prepare(sql);
      const rows =
        bound.kind === 'named'
          ? stmt.all(bound.value)
          : stmt.all(...bound.values);
      return rows as T[];
    },
    async run(sql: string, ...params: QueryParamsInput): Promise<DbRunResult> {
      assertOpen();
      const bound = bindSqliteParams(params);
      const stmt = db.prepare(sql);
      const result =
        bound.kind === 'named'
          ? stmt.run(bound.value)
          : stmt.run(...bound.values);
      return {
        changes: Number(result.changes ?? 0),
        lastInsertRowid: result.lastInsertRowid
      };
    },
    async exec(sql: string): Promise<void> {
      assertOpen();
      db.exec(sql);
    }
  };

  const activeExecutor = (): DbExecutor =>
    txStorage.getStore()?.executor ?? rawExecutor;

  const enqueueWork = async <T>(
    getPrev: () => Promise<void>,
    setNext: (next: Promise<void>) => void,
    work: () => Promise<T>
  ): Promise<T> => {
    const previous = getPrev();
    let release!: () => void;
    setNext(
      new Promise<void>((resolve) => {
        release = resolve;
      })
    );
    await previous;
    try {
      return await work();
    } finally {
      release();
    }
  };

  const enqueueTopLevelTx = <T>(work: () => Promise<T>): Promise<T> =>
    enqueueWork(
      () => txQueue,
      (next) => {
        txQueue = next;
      },
      work
    );

  const enqueueNestedTx = <T>(
    parentFrame: SqliteTxFrame,
    work: () => Promise<T>
  ): Promise<T> =>
    enqueueWork(
      () => parentFrame.childQueue,
      (next) => {
        parentFrame.childQueue = next;
      },
      work
    );

  const client: DbClient = {
    dialect: 'sqlite',
    get: (sql, ...params) => activeExecutor().get(sql, ...params),
    all: (sql, ...params) => activeExecutor().all(sql, ...params),
    run: (sql, ...params) => activeExecutor().run(sql, ...params),
    exec: (sql) => activeExecutor().exec(sql),
    isInTransaction: () => Boolean(txStorage.getStore()),

    async transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
      assertOpen();
      const parentFrame = txStorage.getStore();
      if (parentFrame) {
        return enqueueNestedTx(parentFrame, async () => {
          assertOpen();
          savepointCounter += 1;
          const savepoint = `sp_vyora_${savepointCounter}`;
          await parentFrame.executor.exec(`SAVEPOINT ${savepoint}`);
          const nestedFrame: SqliteTxFrame = {
            executor: parentFrame.executor,
            childQueue: Promise.resolve()
          };
          try {
            const result = await txStorage.run(nestedFrame, () =>
              fn(nestedFrame.executor)
            );
            await parentFrame.executor.exec(`RELEASE SAVEPOINT ${savepoint}`);
            return result;
          } catch (error) {
            try {
              await parentFrame.executor.exec(
                `ROLLBACK TO SAVEPOINT ${savepoint}`
              );
              await parentFrame.executor.exec(`RELEASE SAVEPOINT ${savepoint}`);
            } catch {
              // Preserve original transaction failure if rollback fails
            }
            throw error;
          }
        });
      }

      return enqueueTopLevelTx(async () => {
        assertOpen();
        db.exec('BEGIN IMMEDIATE');
        const rootFrame: SqliteTxFrame = {
          executor: rawExecutor,
          childQueue: Promise.resolve()
        };
        try {
          const result = await txStorage.run(rootFrame, () => fn(rawExecutor));
          db.exec('COMMIT');
          return result;
        } catch (error) {
          try {
            db.exec('ROLLBACK');
          } catch {
            // Preserve original transaction failure if rollback fails
          }
          throw error;
        }
      });
    },

    async getTableColumns(tableName: string): Promise<string[]> {
      if (!VALID_IDENTIFIER_RE.test(tableName)) {
        throw new Error(`Invalid SQLite table identifier: ${tableName}`);
      }
      const rows = await client.all<{ name: string }>(
        `PRAGMA table_info("${tableName}")`
      );
      return rows.map((row) => row.name);
    },

    async getTableCount(): Promise<number> {
      const row = await client.get<{ count: number }>(
        "SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
      );
      return Number(row?.count ?? 0);
    },

    async healthCheck(): Promise<DbHealthStatus> {
      try {
        const probe = await client.get<{ connected: number }>(
          'SELECT 1 AS connected'
        );
        if (probe?.connected !== 1) {
          throw new Error('SQLite connectivity probe failed');
        }
        const tableCount = await client.getTableCount();
        return {
          provider: 'sqlite',
          status: 'connected',
          tableCount
        };
      } catch {
        return {
          provider: 'sqlite',
          status: 'unavailable'
        };
      }
    },

    async close(): Promise<void> {
      if (closed) return;
      if (txStorage.getStore()) {
        throw new Error(
          'Cannot close SQLite adapter from inside an active transaction.'
        );
      }
      await txQueue;
      if (closed) return;
      closed = true;
      if (!readOnly) {
        try {
          db.exec('PRAGMA wal_checkpoint(PASSIVE);');
        } catch {
          // Best-effort WAL checkpoint during shutdown
        }
      }
      db.close();
    }
  };

  return client;
};
