/**
 * Three ways to change a counter without losing a concurrent update, for PostgreSQL
 * (node-postgres). Each one replaces "SELECT the value, compute in the app, UPDATE with the
 * result", which loses one of two concurrent changes at READ COMMITTED.
 *
 * `SqlClient` is the part of node-postgres' `PoolClient` this code uses, so a real client
 * (one connection, checked out from a pool) or a test fake both fit.
 */
export interface SqlClient {
  query<Row = Record<string, unknown>>(
    text: string,
    values?: readonly unknown[],
  ): Promise<{ readonly rows: Row[]; readonly rowCount: number | null }>;
}

/**
 * 1. Atomic UPDATE: the database computes the new value from the row it is about to change.
 * At READ COMMITTED a second UPDATE waits for the first to commit and then adds to its result.
 * Works only when the new value can be written as an expression of the old one.
 */
export async function addAtomically(client: SqlClient, id: number, delta: number): Promise<number> {
  const { rows } = await client.query<{ value: number }>(
    "UPDATE counters SET value = value + $2 WHERE id = $1 RETURNING value",
    [id, delta],
  );
  if (!rows[0]) throw new Error(`counter ${id} not found`);
  return rows[0].value;
}

/**
 * 2. SELECT ... FOR UPDATE: lock the row before reading it, so a second reader waits until the
 * first transaction commits and then reads the new value. Runs at READ COMMITTED: at
 * REPEATABLE READ PostgreSQL would answer the waiting FOR UPDATE with 40001 instead.
 */
export async function updateLocked(
  client: SqlClient,
  id: number,
  change: (value: number) => number,
): Promise<number> {
  await client.query("BEGIN ISOLATION LEVEL READ COMMITTED");
  try {
    const { rows } = await client.query<{ value: number }>(
      "SELECT value FROM counters WHERE id = $1 FOR UPDATE",
      [id],
    );
    if (!rows[0]) throw new Error(`counter ${id} not found`);
    const next = change(rows[0].value);
    await client.query("UPDATE counters SET value = $2 WHERE id = $1", [id, next]);
    await client.query("COMMIT");
    return next;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  }
}

export class VersionConflictError extends Error {
  readonly id: number;
  readonly attempts: number;

  constructor(id: number, attempts: number) {
    super(`counter ${id} kept changing; gave up after ${attempts} attempts`);
    this.name = "VersionConflictError";
    this.id = id;
    this.attempts = attempts;
  }
}

/**
 * 3. Version column (compare-and-set): write only if the version is still the one read. Zero
 * affected rows means another writer got there first, so read again and recompute. No lock is
 * held between the read and the write, so the read can happen in an earlier request.
 */
export async function updateWithVersion(
  client: SqlClient,
  id: number,
  change: (value: number) => number,
  maxAttempts = 5,
): Promise<number> {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const { rows } = await client.query<{ value: number; version: number }>(
      "SELECT value, version FROM counters WHERE id = $1",
      [id],
    );
    const row = rows[0];
    if (!row) throw new Error(`counter ${id} not found`);
    const next = change(row.value);
    const { rowCount } = await client.query(
      "UPDATE counters SET value = $2, version = version + 1 WHERE id = $1 AND version = $3",
      [id, next, row.version],
    );
    if (rowCount === 1) return next;
  }
  throw new VersionConflictError(id, maxAttempts);
}
