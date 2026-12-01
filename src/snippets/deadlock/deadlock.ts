/**
 * Deadlock handling for MySQL (InnoDB) with mysql2/promise: take row locks in one order, and run
 * the whole transaction again when InnoDB picks it as the deadlock victim.
 *
 * Table: accounts (id INT PRIMARY KEY, balance INT NOT NULL).
 *
 * `SqlConnection` is the part of mysql2/promise's `Connection` (or a `PoolConnection`) this code
 * uses, so a real connection or a test fake both fit. Every function runs on one connection.
 */
export interface SqlConnection {
  query<T = unknown>(sql: string, values?: readonly unknown[]): Promise<[T, unknown]>;
}

/** ER_LOCK_DEADLOCK (SQLSTATE 40001): InnoDB rolled the whole transaction back. */
export const ER_LOCK_DEADLOCK = 1213;

export function isDeadlock(error: unknown): boolean {
  return (error as { errno?: unknown } | null)?.errno === ER_LOCK_DEADLOCK;
}

export interface RetryOptions {
  readonly maxAttempts?: number;
  /** Wait before attempt `n` (n >= 2). Jitter keeps the two transactions from meeting again. */
  readonly backoffMs?: (attempt: number) => number;
  readonly sleep?: (ms: number) => Promise<void>;
}

const defaultBackoff = (attempt: number) => Math.random() * 20 * 2 ** (attempt - 2);
const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Runs `work` in a transaction and runs it again from START TRANSACTION when it ends in a
 * deadlock. InnoDB has already rolled the transaction back by then, so every read `work` made
 * is gone and `work` must decide again. ROLLBACK is still sent so the connection is clean.
 *
 * ER_LOCK_WAIT_TIMEOUT (1205) is not retried here: InnoDB rolls back only the statement that
 * timed out by default, and this function rolls back the rest and rethrows.
 */
export async function inTransactionWithRetry<T>(
  conn: SqlConnection,
  work: (tx: SqlConnection) => Promise<T>,
  { maxAttempts = 5, backoffMs = defaultBackoff, sleep = defaultSleep }: RetryOptions = {},
): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    if (attempt > 1) await sleep(backoffMs(attempt));
    await conn.query("START TRANSACTION");
    try {
      const result = await work(conn);
      await conn.query("COMMIT");
      return result;
    } catch (error) {
      await conn.query("ROLLBACK").catch(() => undefined);
      if (!isDeadlock(error) || attempt >= maxAttempts) throw error;
    }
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

/**
 * Moves `amount` between two accounts. Both rows are locked in ascending id order before either
 * is changed, so a transfer from 1 to 2 and one from 2 to 1 queue on row 1 instead of each
 * holding one row and waiting for the other. The retry covers deadlocks with other code paths.
 */
export function transfer(
  conn: SqlConnection,
  fromId: number,
  toId: number,
  amount: number,
): Promise<void> {
  return inTransactionWithRetry(conn, async (tx) => {
    const balances = new Map<number, number>();
    for (const id of [fromId, toId].sort((a, b) => a - b)) {
      const [rows] = await tx.query<{ balance: number }[]>(
        "SELECT balance FROM accounts WHERE id = ? FOR UPDATE",
        [id],
      );
      const row = rows[0];
      if (!row) throw new Error(`account ${id} not found`);
      balances.set(id, row.balance);
    }
    if ((balances.get(fromId) ?? 0) < amount) throw new InsufficientFunds(fromId);
    await tx.query("UPDATE accounts SET balance = balance - ? WHERE id = ?", [amount, fromId]);
    await tx.query("UPDATE accounts SET balance = balance + ? WHERE id = ?", [amount, toId]);
  });
}
