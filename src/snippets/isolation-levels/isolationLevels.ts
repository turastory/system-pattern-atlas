/**
 * Run one transaction at a chosen isolation level on PostgreSQL or MySQL (InnoDB), and retry it
 * when the database rolled it back to keep the level's promise.
 *
 * The level names are the same in both products, the guarantees are not:
 * - PostgreSQL: READ UNCOMMITTED behaves as READ COMMITTED, REPEATABLE READ is snapshot
 *   isolation, SERIALIZABLE is Serializable Snapshot Isolation (SSI). Default READ COMMITTED.
 * - MySQL InnoDB: REPEATABLE READ reads a snapshot for plain SELECT but UPDATE, DELETE and
 *   locking reads see the latest committed rows; SERIALIZABLE turns plain SELECT into
 *   SELECT ... FOR SHARE inside a transaction. Default REPEATABLE READ.
 */

export type Database = "postgresql" | "mysql";

export const ISOLATION_LEVELS = [
  "READ UNCOMMITTED",
  "READ COMMITTED",
  "REPEATABLE READ",
  "SERIALIZABLE",
] as const;
export type IsolationLevel = (typeof ISOLATION_LEVELS)[number];

/** One connection: node-postgres `Client`/`PoolClient` or a mysql2/promise `Connection`. */
export interface SqlSession {
  query(sql: string): Promise<unknown>;
}

/**
 * Statements that start one transaction at `level` without changing the session default.
 * In MySQL, SET TRANSACTION without GLOBAL or SESSION applies to the next transaction only.
 */
export function beginStatements(db: Database, level: IsolationLevel): readonly string[] {
  if (db === "postgresql") return [`BEGIN ISOLATION LEVEL ${level}`];
  return [`SET TRANSACTION ISOLATION LEVEL ${level}`, "START TRANSACTION"];
}

/**
 * Errors after which the database has already rolled the whole transaction back, so the only
 * fix is to run it again from its first statement:
 * - PostgreSQL 40001 serialization_failure (REPEATABLE READ and SERIALIZABLE) and 40P01
 *   deadlock_detected.
 * - MySQL 1213 ER_LOCK_DEADLOCK (SQLSTATE 40001). A lock wait timeout (1205) rolls back only
 *   the statement by default, so it is left to the caller.
 */
export function mustRetryTransaction(db: Database, error: unknown): boolean {
  const failure = error as { code?: unknown; errno?: unknown } | null;
  if (db === "postgresql") return failure?.code === "40001" || failure?.code === "40P01";
  return failure?.errno === 1213;
}

export interface RetryOptions {
  readonly maxAttempts?: number;
  /** Wait before attempt `n` (n >= 2). Jitter keeps two retrying clients from colliding again. */
  readonly backoffMs?: (attempt: number) => number;
  readonly sleep?: (ms: number) => Promise<void>;
}

const defaultBackoff = (attempt: number) => Math.random() * 20 * 2 ** (attempt - 2);
const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Runs `work` in one transaction at `level`. When the database rolls the transaction back
 * (see mustRetryTransaction), `work` runs again from the start: its earlier reads, and the
 * decisions made from them, are no longer valid.
 */
export async function inTransaction<T>(
  session: SqlSession,
  db: Database,
  level: IsolationLevel,
  work: (session: SqlSession) => Promise<T>,
  { maxAttempts = 5, backoffMs = defaultBackoff, sleep = defaultSleep }: RetryOptions = {},
): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    if (attempt > 1) await sleep(backoffMs(attempt));
    for (const sql of beginStatements(db, level)) await session.query(sql);
    try {
      const result = await work(session);
      // PostgreSQL SERIALIZABLE can reject the transaction at COMMIT, so COMMIT is inside.
      await session.query("COMMIT");
      return result;
    } catch (error) {
      await session.query("ROLLBACK").catch(() => undefined);
      if (!mustRetryTransaction(db, error) || attempt >= maxAttempts) throw error;
    }
  }
}
