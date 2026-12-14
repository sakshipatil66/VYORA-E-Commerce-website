export type DbDialect = 'sqlite' | 'postgres';

export type SqlParam =
  | string
  | number
  | bigint
  | boolean
  | Buffer
  | Uint8Array
  | null;

export type NamedSqlParams = Record<string, SqlParam>;

export type QueryParamsInput = readonly [NamedSqlParams] | readonly SqlParam[];

export interface DbRunResult {
  changes: number;
  lastInsertRowid?: number | bigint;
}

export interface DbHealthStatus {
  provider: DbDialect;
  status: 'connected' | 'unavailable';
  tableCount?: number;
}

export interface DbExecutor {
  readonly dialect: DbDialect;
  get<T = Record<string, unknown>>(
    sql: string,
    ...params: QueryParamsInput
  ): Promise<T | undefined>;
  all<T = Record<string, unknown>>(
    sql: string,
    ...params: QueryParamsInput
  ): Promise<T[]>;
  run(sql: string, ...params: QueryParamsInput): Promise<DbRunResult>;
  exec(sql: string): Promise<void>;
}

export interface DbClient extends DbExecutor {
  transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T>;
  isInTransaction(): boolean;
  getTableColumns(tableName: string): Promise<string[]>;
  getTableCount(): Promise<number>;
  healthCheck(): Promise<DbHealthStatus>;
  close(): Promise<void>;
}
