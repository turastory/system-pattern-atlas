/**
 * Reading related rows without read skew on PostgreSQL. Two ways:
 * - `readBalances`: several SELECTs in one REPEATABLE READ READ ONLY transaction, so every
 *   SELECT sees the snapshot taken at the first one.
 * - `totalBalance`: one SELECT, which sees one snapshot even at READ COMMITTED.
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

/**
 * A read-only snapshot transaction. PostgreSQL's docs: read-only transactions at REPEATABLE READ
 * never have serialization conflicts, so this needs no retry.
 */
export const SNAPSHOT_BEGIN = "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY";

/** Runs `work` in one snapshot and ends the transaction either way. */
export async function inSnapshot<T>(
  client: SqlClient,
  work: (tx: SqlClient) => Promise<T>,
): Promise<T> {
  await client.query(SNAPSHOT_BEGIN);
  try {
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  }
}

/** Balances read one query per account, all from the same snapshot. */
export function readBalances(
  client: SqlClient,
  ids: readonly string[],
): Promise<Record<string, number>> {
  return inSnapshot(client, async (tx) => {
    const balances: Record<string, number> = {};
    for (const id of ids) {
      const { rows } = await tx.query<{ balance: number }>(
        "SELECT balance FROM accounts WHERE id = $1",
        [id],
      );
      const row = rows[0];
      if (!row) throw new Error(`no account ${id}`);
      balances[id] = Number(row.balance);
    }
    return balances;
  });
}

/** The total in one statement: one statement reads one snapshot at every isolation level. */
export async function totalBalance(client: SqlClient, ids: readonly string[]): Promise<number> {
  const { rows } = await client.query<{ total: number | null }>(
    "SELECT sum(balance)::int AS total FROM accounts WHERE id = ANY($1)",
    [ids],
  );
  return Number(rows[0]?.total ?? 0);
}
