import type {
  DbClient,
  DbDialect,
  DbExecutor,
  DbHealthStatus,
  DbRunResult,
  QueryParamsInput
} from './types';

const FORBIDDEN_WRITE_KEYWORDS =
  /\b(INSERT|UPDATE|DELETE|MERGE|REPLACE|UPSERT|CREATE|ALTER|DROP|TRUNCATE|GRANT|REVOKE|COPY|VACUUM|REINDEX|CLUSTER|LOCK|COMMENT|CALL|DO|EXECUTE|PREPARE|DEALLOCATE|BEGIN|COMMIT|ROLLBACK|SAVEPOINT|SET|PRAGMA)\b/i;

const stripSqlCommentsAndLiterals = (sql: string): {
  withoutComments: string;
  withoutCommentsOrLiterals: string;
} => {
  let withoutComments = '';
  let withoutCommentsOrLiterals = '';
  let i = 0;

  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];

    // Line comment
    if (ch === '-' && next === '-') {
      const nl = sql.indexOf('\n', i + 2);
      i = nl === -1 ? sql.length : nl + 1;
      withoutComments += ' ';
      withoutCommentsOrLiterals += ' ';
      continue;
    }

    // Block comment
    if (ch === '/' && next === '*') {
      const close = sql.indexOf('*/', i + 2);
      i = close === -1 ? sql.length : close + 2;
      withoutComments += ' ';
      withoutCommentsOrLiterals += ' ';
      continue;
    }

    // Single-quoted string literal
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
      withoutComments += sql.slice(i, end);
      withoutCommentsOrLiterals += " '' ";
      i = end;
      continue;
    }

    // Double-quoted identifier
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
      withoutComments += sql.slice(i, end);
      withoutCommentsOrLiterals += ' "" ';
      i = end;
      continue;
    }

    // Dollar-quoted string ($tag$...$tag$)
    if (ch === '$') {
      const match = /^([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(i + 1));
      if (match) {
        const tag = `$${match[1] ?? ''}$`;
        const close = sql.indexOf(tag, i + tag.length);
        const end = close === -1 ? sql.length : close + tag.length;
        withoutComments += sql.slice(i, end);
        withoutCommentsOrLiterals += ' $$ ';
        i = end;
        continue;
      }
    }

    withoutComments += ch;
    withoutCommentsOrLiterals += ch;
    i += 1;
  }

  return {
    withoutComments: withoutComments.trim(),
    withoutCommentsOrLiterals: withoutCommentsOrLiterals.trim()
  };
};

export const assertReadOnlySql = (sql: string, dialect: DbDialect): void => {
  const { withoutComments, withoutCommentsOrLiterals } =
    stripSqlCommentsAndLiterals(sql);

  if (!withoutComments) {
    throw new Error('Read-only diagnostic guard rejected an empty SQL query.');
  }

  // Allow at most a single trailing semicolon
  const trimmedNoTrailingSemi = withoutCommentsOrLiterals.replace(/;+\s*$/, '');
  if (trimmedNoTrailingSemi.includes(';')) {
    throw new Error(
      'Read-only diagnostic guard blocked multi-statement SQL query.'
    );
  }

  if (dialect === 'sqlite') {
    if (
      /^PRAGMA\s+table_info\(\s*[A-Za-z_][A-Za-z0-9_]*\s*\)\s*;?$/i.test(
        withoutComments
      ) ||
      /^PRAGMA\s+foreign_key_check(?:\(\s*[A-Za-z_][A-Za-z0-9_]*\s*\))?\s*;?$/i.test(
        withoutComments
      )
    ) {
      return;
    }
  }

  if (!/^(SELECT|WITH)\b/i.test(trimmedNoTrailingSemi)) {
    throw new Error(
      'Read-only diagnostic guard only permits SELECT queries.'
    );
  }

  const forbiddenMatch = FORBIDDEN_WRITE_KEYWORDS.exec(trimmedNoTrailingSemi);
  if (forbiddenMatch) {
    throw new Error(
      `Read-only diagnostic guard blocked forbidden SQL keyword "${forbiddenMatch[1]}".`
    );
  }
};

export interface ReadOnlyDbGuard {
  db: DbClient;
  getStats: () => {
    readOnlyEnforced: true;
    readQueriesExecuted: number;
    blockedWriteAttempts: number;
  };
}

export const createReadOnlyDbGuard = (client: DbClient): ReadOnlyDbGuard => {
  let readQueriesExecuted = 0;
  let blockedWriteAttempts = 0;

  const blockMutation = (operation: string): never => {
    blockedWriteAttempts += 1;
    throw new Error(
      `Read-only diagnostic guard blocked database mutation attempt via ${operation}.`
    );
  };

  const guardedDb: DbClient = {
    dialect: client.dialect,
    async get<T = Record<string, unknown>>(
      sql: string,
      ...params: QueryParamsInput
    ): Promise<T | undefined> {
      try {
        assertReadOnlySql(sql, client.dialect);
      } catch (err) {
        blockedWriteAttempts += 1;
        throw err;
      }
      readQueriesExecuted += 1;
      return client.get<T>(sql, ...params);
    },
    async all<T = Record<string, unknown>>(
      sql: string,
      ...params: QueryParamsInput
    ): Promise<T[]> {
      try {
        assertReadOnlySql(sql, client.dialect);
      } catch (err) {
        blockedWriteAttempts += 1;
        throw err;
      }
      readQueriesExecuted += 1;
      return client.all<T>(sql, ...params);
    },
    async run(): Promise<DbRunResult> {
      return blockMutation('db.run()');
    },
    async exec(): Promise<void> {
      return blockMutation('db.exec()');
    },
    async transaction<T>(_fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
      return blockMutation('db.transaction()');
    },
    isInTransaction(): boolean {
      return false;
    },
    async getTableColumns(tableName: string): Promise<string[]> {
      readQueriesExecuted += 1;
      return client.getTableColumns(tableName);
    },
    async getTableCount(): Promise<number> {
      readQueriesExecuted += 1;
      return client.getTableCount();
    },
    async healthCheck(): Promise<DbHealthStatus> {
      readQueriesExecuted += 1;
      return client.healthCheck();
    },
    async close(): Promise<void> {
      // Never close the shared server database pool from diagnostics
    }
  };

  return {
    db: guardedDb,
    getStats: () => ({
      readOnlyEnforced: true,
      readQueriesExecuted,
      blockedWriteAttempts
    })
  };
};
