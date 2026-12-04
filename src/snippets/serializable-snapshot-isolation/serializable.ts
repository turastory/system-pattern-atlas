/**
 * PostgreSQL SERIALIZABLE (SSI) from node-postgres: read-write work retried on 40001, and
 * read-only reports that wait for a safe snapshot instead of ever failing.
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

/** serialization_failure: how SSI rejects a transaction, at any statement or at COMMIT. */
export const SERIALIZATION_FAILURE = "40001";

export function isSerializationFailure(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === SERIALIZATION_FAILURE;
}

/** A read-write SERIALIZABLE transaction. */
export const BEGIN_SERIALIZABLE = "BEGIN ISOLATION LEVEL SERIALIZABLE";
/**
 * A report: the first statement may wait for a safe snapshot, then the transaction runs without
 * SSI overhead and can neither fail with nor cause a serialization failure.
 */
export const BEGIN_REPORT = "BEGIN ISOLATION LEVEL SERIALIZABLE READ ONLY DEFERRABLE";

export interface RetryOptions {
  readonly maxAttempts?: number;
  /** Wait before attempt `n` (n >= 2). Jitter keeps two retrying clients from colliding again. */
  readonly backoffMs?: (attempt: number) => number;
  readonly sleep?: (ms: number) => Promise<void>;
}

const defaultBackoff = (attempt: number) => Math.random() * 20 * 2 ** (attempt - 2);
const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Runs `work` in a SERIALIZABLE transaction and runs it again from the start on 40001. `work`
 * must redo its reads and decisions on every attempt: the values of a rolled-back attempt are
 * not valid, and PostgreSQL can't retry for you because it doesn't know that logic.
 */
export async function runSerializable<T>(
  client: SqlClient,
  work: (tx: SqlClient) => Promise<T>,
  { maxAttempts = 5, backoffMs = defaultBackoff, sleep = defaultSleep }: RetryOptions = {},
): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    if (attempt > 1) await sleep(backoffMs(attempt));
    await client.query(BEGIN_SERIALIZABLE);
    try {
      const result = await work(client);
      // SSI can reject the transaction at COMMIT, so COMMIT is inside the retry.
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      if (!isSerializationFailure(error) || attempt >= maxAttempts) throw error;
    }
  }
}

/** Runs read-only `work` as SERIALIZABLE READ ONLY DEFERRABLE. No retry: it can't get 40001. */
export async function runReport<T>(
  client: SqlClient,
  work: (tx: SqlClient) => Promise<T>,
): Promise<T> {
  await client.query(BEGIN_REPORT);
  try {
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  }
}
