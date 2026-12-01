/**
 * Snapshot isolation on PostgreSQL and MySQL (InnoDB): a read-only report that sees one
 * consistent snapshot, and a PostgreSQL read-modify-write that retries when first-updater-wins
 * rolls it back.
 *
 * - PostgreSQL REPEATABLE READ is snapshot isolation. The snapshot is taken at the first
 *   statement after BEGIN, not at BEGIN. Updating a row that a concurrent transaction changed
 *   and committed fails with 40001.
 * - MySQL InnoDB REPEATABLE READ gives plain SELECT a snapshot, but UPDATE, DELETE and locking
 *   reads act on the latest committed rows and never reject a concurrent update as a write conflict. Use it for
 *   consistent reads; protect read-modify-write with SELECT ... FOR UPDATE instead.
 */

export type Database = "postgresql" | "mysql";

/** One connection: node-postgres `Client`/`PoolClient` or a mysql2/promise `Connection`. */
export interface SqlSession {
  query(sql: string): Promise<unknown>;
}

/** Statements that start a snapshot transaction. */
export function beginSnapshot(
  db: Database,
  { readOnly = false }: { readonly readOnly?: boolean } = {},
): readonly string[] {
  if (db === "postgresql")
    return [`BEGIN ISOLATION LEVEL REPEATABLE READ${readOnly ? " READ ONLY" : ""}`];
  // WITH CONSISTENT SNAPSHOT takes the snapshot now instead of at the first read. MySQL ignores
  // it (with a warning) at any level other than REPEATABLE READ.
  return [
    "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ",
    `START TRANSACTION WITH CONSISTENT SNAPSHOT${readOnly ? ", READ ONLY" : ""}`,
  ];
}

/** Runs read-only `work` against one snapshot, so all its queries agree with each other. */
export async function readSnapshot<T>(
  session: SqlSession,
  db: Database,
  work: (session: SqlSession) => Promise<T>,
): Promise<T> {
  for (const sql of beginSnapshot(db, { readOnly: true })) await session.query(sql);
  try {
    const result = await work(session);
    await session.query("COMMIT");
    return result;
  } catch (error) {
    await session.query("ROLLBACK").catch(() => undefined);
    throw error;
  }
}

/**
 * PostgreSQL REPEATABLE READ: "could not serialize access due to concurrent update" when a row
 * this transaction updates or locks was changed by a transaction that committed after its
 * snapshot was taken.
 */
export function isWriteConflict(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === "40001";
}

export interface RetryOptions {
  readonly maxAttempts?: number;
  readonly backoffMs?: (attempt: number) => number;
  readonly sleep?: (ms: number) => Promise<void>;
}

const defaultBackoff = (attempt: number) => Math.random() * 20 * 2 ** (attempt - 2);
const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * PostgreSQL only: runs `work` in a REPEATABLE READ transaction and, when first-updater-wins
 * rolls it back (40001), runs it again on a new snapshot that includes the other commit.
 */
export async function inSnapshot<T>(
  session: SqlSession,
  work: (session: SqlSession) => Promise<T>,
  { maxAttempts = 5, backoffMs = defaultBackoff, sleep = defaultSleep }: RetryOptions = {},
): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    if (attempt > 1) await sleep(backoffMs(attempt));
    for (const sql of beginSnapshot("postgresql")) await session.query(sql);
    try {
      const result = await work(session);
      await session.query("COMMIT");
      return result;
    } catch (error) {
      await session.query("ROLLBACK").catch(() => undefined);
      if (!isWriteConflict(error) || attempt >= maxAttempts) throw error;
    }
  }
}
