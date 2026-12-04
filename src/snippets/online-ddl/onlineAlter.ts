/**
 * ALTER TABLE on MySQL 8.4 that asks for the cheapest algorithm and never falls into a table
 * copy by accident, with mysql2/promise.
 *
 * Without an ALGORITHM clause, a change that only a table copy supports simply runs as one: on
 * MySQL 8.4.13, MODIFY amount BIGINT rebuilt a 3,000,000-row table while an UPDATE waited about
 * 3 s for it. Naming the algorithm makes MySQL refuse instead (ER 1845 or 1846), which lets the
 * caller try the next one or stop:
 * - INSTANT: changes only the data dictionary (adding or dropping a column, among others).
 * - INPLACE with LOCK=NONE: builds in place while reads and writes go on (a secondary index).
 * - COPY: rebuilds the table into a new one; writes wait for the whole copy. Off by default here.
 * Every algorithm still takes an exclusive metadata lock briefly, so a short lock_wait_timeout
 * keeps a long open transaction from stalling the table behind the ALTER.
 *
 * `SqlConnection` is the part of mysql2/promise's `Connection` this code uses.
 */
export interface SqlConnection {
  query<T = unknown>(sql: string, values?: readonly unknown[]): Promise<[T, unknown]>;
}

/** ER_ALTER_OPERATION_NOT_SUPPORTED: e.g. "ALGORITHM=INSTANT is not supported for this operation." */
export const ER_ALTER_OPERATION_NOT_SUPPORTED = 1845;
/** ER_ALTER_OPERATION_NOT_SUPPORTED_REASON: e.g. "ALGORITHM=INPLACE is not supported. Reason: ..." */
export const ER_ALTER_OPERATION_NOT_SUPPORTED_REASON = 1846;

export type Algorithm = "INSTANT" | "INPLACE" | "COPY";

/** The ALTER clauses for each algorithm, least blocking first. */
export const CLAUSES: Record<Algorithm, string> = {
  INSTANT: "ALGORITHM=INSTANT",
  INPLACE: "ALGORITHM=INPLACE, LOCK=NONE",
  COPY: "ALGORITHM=COPY, LOCK=SHARED",
};

export function isNotSupported(error: unknown): boolean {
  const errno = (error as { errno?: unknown } | null)?.errno;
  return (
    errno === ER_ALTER_OPERATION_NOT_SUPPORTED || errno === ER_ALTER_OPERATION_NOT_SUPPORTED_REASON
  );
}

export class CopyRequired extends Error {
  readonly reason: string;

  constructor(statement: string, reason: string) {
    super(`${statement} would copy the table and block writes: ${reason}`);
    this.name = "CopyRequired";
    this.reason = reason;
  }
}

export interface AlterOptions {
  /** Allow ALGORITHM=COPY when nothing else is supported (writes wait for the copy). */
  readonly allowCopy?: boolean;
  /** Seconds the ALTER may wait for its metadata lock (lock_wait_timeout). */
  readonly lockWaitTimeoutSeconds?: number;
}

/**
 * Runs `ALTER TABLE <table> <change>, ALGORITHM=...` with INSTANT first, then INPLACE with
 * LOCK=NONE, then COPY only when `allowCopy` is set. Returns the algorithm that ran. `table` and
 * `change` are SQL written by the developer, not user input.
 */
export async function alterOnline(
  conn: SqlConnection,
  table: string,
  change: string,
  { allowCopy = false, lockWaitTimeoutSeconds = 5 }: AlterOptions = {},
): Promise<Algorithm> {
  await conn.query(
    `SET SESSION lock_wait_timeout = ${Math.max(1, Math.trunc(lockWaitTimeoutSeconds))}`,
  );
  try {
    let reason = "";
    for (const algorithm of ["INSTANT", "INPLACE", "COPY"] as const) {
      const statement = `ALTER TABLE ${table} ${change}, ${CLAUSES[algorithm]}`;
      if (algorithm === "COPY" && !allowCopy) throw new CopyRequired(statement, reason);
      try {
        await conn.query(statement);
        return algorithm;
      } catch (error) {
        if (!isNotSupported(error)) throw error;
        reason = (error as Error).message;
      }
    }
    throw new Error("unreachable: ALGORITHM=COPY supports every change");
  } finally {
    await conn.query("SET SESSION lock_wait_timeout = DEFAULT");
  }
}
