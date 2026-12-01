/**
 * Pessimistic locking with PostgreSQL (node-postgres): lock the rows before reading what you
 * will change, keep the transaction short, and bound how long a request may wait.
 *
 * `SqlClient` is the part of node-postgres' `PoolClient` this code uses, so a real client
 * (one connection, checked out from a pool) or a test fake both fit. Every function runs one
 * transaction on that connection.
 */
export interface SqlClient {
  query<Row = Record<string, unknown>>(
    text: string,
    values?: readonly unknown[],
  ): Promise<{ readonly rows: Row[] }>;
}

/** lock_not_available: NOWAIT found the row locked, or lock_timeout ran out. */
export const LOCK_NOT_AVAILABLE = "55P03";
/** deadlock_detected: PostgreSQL rolled this transaction back to break a deadlock. */
export const DEADLOCK_DETECTED = "40P01";

export function isLockNotAvailable(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === LOCK_NOT_AVAILABLE;
}

async function inTransaction<T>(client: SqlClient, work: () => Promise<T>): Promise<T> {
  await client.query("BEGIN");
  try {
    const result = await work();
    await client.query("COMMIT");
    return result;
  } catch (error) {
    // After any error PostgreSQL rejects further statements (25P02) until ROLLBACK.
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  }
}

export class InsufficientFunds extends Error {
  readonly accountId: number;

  constructor(accountId: number) {
    super(`account ${accountId} has insufficient funds`);
    this.name = "InsufficientFunds";
    this.accountId = accountId;
  }
}

export interface TransferOptions {
  /** Longest wait for each row lock. The transaction fails with 55P03 after that. */
  readonly lockTimeoutMs?: number;
}

/**
 * Moves `amount` between two accounts. Both rows are locked with FOR UPDATE before the balance
 * check, so a concurrent transfer waits instead of acting on a balance that is about to change.
 * Rows are locked in id order: two transfers A->B and B->A then queue instead of deadlocking.
 */
export function transfer(
  client: SqlClient,
  fromId: number,
  toId: number,
  amount: number,
  { lockTimeoutMs = 2000 }: TransferOptions = {},
): Promise<void> {
  return inTransaction(client, async () => {
    // SET LOCAL lasts until the end of this transaction only.
    await client.query(`SET LOCAL lock_timeout = '${Math.trunc(lockTimeoutMs)}ms'`);
    const { rows } = await client.query<{ id: number; balance: number }>(
      "SELECT id, balance FROM accounts WHERE id = ANY($1) ORDER BY id FOR UPDATE",
      [[fromId, toId]],
    );
    const from = rows.find((row) => row.id === fromId);
    if (!from || from.balance < amount) throw new InsufficientFunds(fromId);
    await client.query("UPDATE accounts SET balance = balance - $2 WHERE id = $1", [
      fromId,
      amount,
    ]);
    await client.query("UPDATE accounts SET balance = balance + $2 WHERE id = $1", [toId, amount]);
  });
}

/**
 * Like `transfer`, but gives up at once when another transaction holds a row (NOWAIT).
 * Returns false instead of waiting, e.g. to answer "try again" to an interactive request.
 */
export async function transferIfFree(
  client: SqlClient,
  fromId: number,
  toId: number,
  amount: number,
): Promise<boolean> {
  try {
    await inTransaction(client, async () => {
      const { rows } = await client.query<{ id: number; balance: number }>(
        "SELECT id, balance FROM accounts WHERE id = ANY($1) ORDER BY id FOR UPDATE NOWAIT",
        [[fromId, toId]],
      );
      const from = rows.find((row) => row.id === fromId);
      if (!from || from.balance < amount) throw new InsufficientFunds(fromId);
      await client.query("UPDATE accounts SET balance = balance - $2 WHERE id = $1", [
        fromId,
        amount,
      ]);
      await client.query("UPDATE accounts SET balance = balance + $2 WHERE id = $1", [
        toId,
        amount,
      ]);
    });
    return true;
  } catch (error) {
    if (isLockNotAvailable(error)) return false;
    throw error;
  }
}

export interface Job {
  readonly id: number;
  readonly payload: unknown;
}

/**
 * Takes the oldest queued job that no other worker holds (FOR UPDATE SKIP LOCKED), runs
 * `handle` and marks the job done in the same transaction. If `handle` throws, the rollback
 * releases the row and the job is queued again. Returns null when no free job is left.
 *
 * The row stays locked while `handle` runs, so keep `handle` short or record a "running"
 * state and commit before the long work.
 */
export function claimNextJob(
  client: SqlClient,
  handle: (job: Job) => Promise<void>,
): Promise<Job | null> {
  return inTransaction(client, async () => {
    const { rows } = await client.query<Job>(
      `SELECT id, payload FROM jobs
        WHERE status = 'queued'
        ORDER BY id
        LIMIT 1
        FOR UPDATE SKIP LOCKED`,
    );
    const job = rows[0];
    if (!job) return null;
    await handle(job);
    await client.query("UPDATE jobs SET status = 'done' WHERE id = $1", [job.id]);
    return job;
  });
}
