/**
 * Write skew guard for PostgreSQL: run the check and the write in one SERIALIZABLE transaction
 * and retry the whole transaction when PostgreSQL rejects it.
 *
 * `SqlClient` is the part of node-postgres' `PoolClient` this code uses, so a real client
 * (one connection, checked out from a pool) or a test fake both fit.
 */
export interface SqlClient {
  query<Row = Record<string, unknown>>(
    text: string,
    values?: readonly unknown[],
  ): Promise<{ readonly rows: Row[] }>;
}

/** serialization_failure: the error PostgreSQL SERIALIZABLE (SSI) uses to stop write skew. */
export const SERIALIZATION_FAILURE = "40001";
/** deadlock_detected: PostgreSQL's docs say retrying it may also be advisable. */
export const DEADLOCK_DETECTED = "40P01";

export function isRetryable(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === SERIALIZATION_FAILURE || code === DEADLOCK_DETECTED;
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
 * Runs `work` in a SERIALIZABLE transaction. On 40001 or 40P01 it rolls back and runs `work`
 * again from the start, because the decision `work` made from its reads is no longer valid.
 */
export async function inSerializableTransaction<T>(
  client: SqlClient,
  work: (tx: SqlClient) => Promise<T>,
  { maxAttempts = 5, backoffMs = defaultBackoff, sleep = defaultSleep }: RetryOptions = {},
): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    if (attempt > 1) await sleep(backoffMs(attempt));
    await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
    try {
      const result = await work(client);
      // SSI can reject the transaction at COMMIT, so COMMIT is inside the retry.
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      if (!isRetryable(error) || attempt >= maxAttempts) throw error;
    }
  }
}

/**
 * The on-call doctors check: a doctor may go off call only while at least two are on call.
 * Returns false when the doctor has to stay.
 */
export function goOffCall(client: SqlClient, doctor: string, shiftId: number): Promise<boolean> {
  return inSerializableTransaction(client, async (tx) => {
    const { rows } = await tx.query<{ on_call: number }>(
      "SELECT count(*)::int AS on_call FROM doctors WHERE on_call = true AND shift_id = $1",
      [shiftId],
    );
    if ((rows[0]?.on_call ?? 0) < 2) return false;
    await tx.query("UPDATE doctors SET on_call = false WHERE name = $1 AND shift_id = $2", [
      doctor,
      shiftId,
    ]);
    return true;
  });
}
