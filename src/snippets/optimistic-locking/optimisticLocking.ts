/**
 * Optimistic locking with a version column, for PostgreSQL (node-postgres) or any store that
 * can compare and set. Nothing is locked between the read and the write: the write succeeds only
 * if the version is still the one that was read, and a loser reads again and retries after a
 * jittered backoff.
 *
 * `applyIfVersion` and `retryDelayMs` are the rules the simulation on this page runs.
 */

export interface Versioned<T> {
  readonly value: T;
  readonly version: number;
}

/**
 * Compare-and-set: the new state if `expectedVersion` is still current, or null when another
 * writer got there first. The version goes up by one on every successful write.
 */
export function applyIfVersion<T>(
  current: Versioned<T>,
  expectedVersion: number,
  change: (value: T) => T,
): Versioned<T> | null {
  if (current.version !== expectedVersion) return null;
  return { value: change(current.value), version: current.version + 1 };
}

export interface RetryOptions {
  /** Attempts in total, the first one included. */
  readonly maxAttempts?: number;
  /** Backoff cap for the first retry; doubles per retry up to maxDelayMs ("Full Jitter"). */
  readonly baseDelayMs?: number;
  readonly maxDelayMs?: number;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly random?: () => number;
}

/** Wait before the retry that follows the `failures`-th conflict: random in [0, cap). */
export function retryDelayMs(
  failures: number,
  { baseDelayMs = 20, maxDelayMs = 1000 }: Pick<RetryOptions, "baseDelayMs" | "maxDelayMs"> = {},
  random: () => number = Math.random,
): number {
  const cap = Math.min(maxDelayMs, baseDelayMs * 2 ** (failures - 1));
  return Math.floor(random() * cap);
}

export class ConflictError extends Error {
  readonly id: number;
  readonly attempts: number;

  constructor(id: number, attempts: number) {
    super(`document ${id} kept changing; gave up after ${attempts} attempts`);
    this.name = "ConflictError";
    this.id = id;
    this.attempts = attempts;
  }
}

/** The part of node-postgres' `Pool` or `PoolClient` this code uses. */
export interface SqlClient {
  query<Row = Record<string, unknown>>(
    text: string,
    values?: readonly unknown[],
  ): Promise<{ readonly rows: Row[]; readonly rowCount: number | null }>;
}

/**
 * Reads a JSON document with its version, applies `change` and writes it back only if the version
 * has not moved. Each statement runs on its own (autocommit), so no lock or transaction is held
 * while `change` runs. Zero affected rows is a conflict, not an error: read again and retry.
 * Returns the new version.
 */
export async function updateDocument<T>(
  client: SqlClient,
  id: number,
  change: (body: T) => T,
  { maxAttempts = 5, sleep = defaultSleep, random = Math.random, ...backoff }: RetryOptions = {},
): Promise<number> {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const { rows } = await client.query<{ body: T; version: number }>(
      "SELECT body, version FROM documents WHERE id = $1",
      [id],
    );
    const row = rows[0];
    if (!row) throw new Error(`document ${id} not found`);
    const { rowCount } = await client.query(
      "UPDATE documents SET body = $2, version = version + 1 WHERE id = $1 AND version = $3",
      [id, JSON.stringify(change(row.body)), row.version],
    );
    if (rowCount === 1) return row.version + 1;
    if (attempt < maxAttempts) await sleep(retryDelayMs(attempt, backoff, random));
  }
  throw new ConflictError(id, maxAttempts);
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
