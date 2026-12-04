/**
 * Schema changes on MySQL 8.4 that give up quickly instead of stalling the table, with
 * mysql2/promise.
 *
 * An ALTER TABLE has to take an exclusive metadata lock on the table. While a transaction that
 * read or wrote the table is still open, the ALTER waits, and every later query on that table
 * waits behind it. lock_wait_timeout is 31536000 seconds (a year) by default, so the session
 * that runs DDL sets it to a few seconds: the ALTER fails with ER_LOCK_WAIT_TIMEOUT (1205), the
 * queued queries go on, and the ALTER is tried again later.
 *
 * `SqlConnection` is the part of mysql2/promise's `Connection` this code uses, so a real
 * connection or a test fake both fit. Use one dedicated connection: the setting is per session.
 */
export interface SqlConnection {
  query<T = unknown>(sql: string, values?: readonly unknown[]): Promise<[T, unknown]>;
}

/** ER_LOCK_WAIT_TIMEOUT: a metadata lock (or InnoDB row lock) wait passed its timeout. */
export const ER_LOCK_WAIT_TIMEOUT = 1205;

export function isLockWaitTimeout(error: unknown): boolean {
  return (error as { errno?: unknown } | null)?.errno === ER_LOCK_WAIT_TIMEOUT;
}

export interface DdlRetryOptions {
  /** Seconds the ALTER may wait for the metadata lock (lock_wait_timeout, 1 to 31536000). */
  readonly lockWaitTimeoutSeconds?: number;
  readonly maxAttempts?: number;
  /** Wait before attempt `n` (n >= 2), so the transactions in the way can finish. */
  readonly backoffMs?: (attempt: number) => number;
  readonly sleep?: (ms: number) => Promise<void>;
}

const defaultBackoff = (attempt: number) => 1000 * 2 ** (attempt - 2);
const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Runs `ddl` with a short lock_wait_timeout and tries again after ER_LOCK_WAIT_TIMEOUT. Each
 * failed attempt held the queue for at most `lockWaitTimeoutSeconds`. Other errors are thrown at
 * once. Returns the attempt that succeeded.
 */
export async function alterWithShortLockWait(
  conn: SqlConnection,
  ddl: string,
  {
    lockWaitTimeoutSeconds = 2,
    maxAttempts = 5,
    backoffMs = defaultBackoff,
    sleep = defaultSleep,
  }: DdlRetryOptions = {},
): Promise<number> {
  if (!Number.isInteger(lockWaitTimeoutSeconds) || lockWaitTimeoutSeconds < 1) {
    throw new RangeError("lock_wait_timeout must be a whole number of seconds, at least 1");
  }
  await conn.query(`SET SESSION lock_wait_timeout = ${lockWaitTimeoutSeconds}`);
  try {
    for (let attempt = 1; ; attempt += 1) {
      if (attempt > 1) await sleep(backoffMs(attempt));
      try {
        await conn.query(ddl);
        return attempt;
      } catch (error) {
        if (!isLockWaitTimeout(error) || attempt >= maxAttempts) throw error;
      }
    }
  } finally {
    await conn.query("SET SESSION lock_wait_timeout = DEFAULT");
  }
}

/** A session holding a metadata lock that a pending lock request on the same table waits for. */
export interface MetadataLockHolder {
  readonly processlistId: number;
  readonly lockType: string;
  /** Seconds since the holder's current transaction started, or null outside a transaction. */
  readonly trxSeconds: number | null;
}

/**
 * Sessions that hold a granted metadata lock on `schema.table` while another session's request
 * on it is pending and that wait for nothing themselves (so the waiting ALTER is not listed),
 * longest-open transaction first. These are the transactions to finish or kill
 * before retrying the ALTER. Needs the wait/lock/metadata/sql/mdl instrument (on by default).
 */
export async function metadataLockHolders(
  conn: SqlConnection,
  schema: string,
  table: string,
): Promise<MetadataLockHolder[]> {
  const [rows] = await conn.query<
    { processlist_id: number; lock_type: string; trx_seconds: number | null }[]
  >(
    `SELECT t.PROCESSLIST_ID AS processlist_id, g.LOCK_TYPE AS lock_type,
            TIMESTAMPDIFF(SECOND, x.trx_started, NOW()) AS trx_seconds
       FROM performance_schema.metadata_locks g
       JOIN performance_schema.threads t ON t.THREAD_ID = g.OWNER_THREAD_ID
       LEFT JOIN information_schema.INNODB_TRX x ON x.trx_mysql_thread_id = t.PROCESSLIST_ID
      WHERE g.OBJECT_TYPE = 'TABLE' AND g.OBJECT_SCHEMA = ? AND g.OBJECT_NAME = ?
        AND g.LOCK_STATUS = 'GRANTED'
        AND EXISTS (SELECT 1 FROM performance_schema.metadata_locks p
                     WHERE p.OBJECT_TYPE = 'TABLE' AND p.OBJECT_SCHEMA = g.OBJECT_SCHEMA
                       AND p.OBJECT_NAME = g.OBJECT_NAME AND p.LOCK_STATUS = 'PENDING'
                       AND p.OWNER_THREAD_ID <> g.OWNER_THREAD_ID)
        AND NOT EXISTS (SELECT 1 FROM performance_schema.metadata_locks w
                         WHERE w.OWNER_THREAD_ID = g.OWNER_THREAD_ID AND w.LOCK_STATUS = 'PENDING')
      ORDER BY trx_seconds IS NULL, trx_seconds DESC`,
    [schema, table],
  );
  return rows.map((row) => ({
    processlistId: Number(row.processlist_id),
    lockType: row.lock_type,
    trxSeconds: row.trx_seconds === null ? null : Number(row.trx_seconds),
  }));
}
