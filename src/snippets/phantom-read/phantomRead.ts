/**
 * Two ways to keep a range query from changing under you in PostgreSQL (node-postgres), on an
 * orders table with a created_at range per day.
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

export interface DayRange {
  /** Inclusive start, e.g. "2026-12-01 00:00". */
  readonly from: string;
  /** Exclusive end, e.g. "2026-12-02 00:00". */
  readonly to: string;
}

export interface DailyReport {
  readonly count: number;
  readonly total: number;
  readonly largest: readonly { readonly id: number; readonly amount: number }[];
}

/**
 * 1. A report made of several range queries reads one snapshot. At REPEATABLE READ every query
 * in the transaction sees the database as of the first one, so an order committed in between
 * can't show up in the list but not in the count. READ ONLY keeps the snapshot free of locks.
 */
export async function dailyReport(client: SqlClient, day: DayRange): Promise<DailyReport> {
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  try {
    const { rows } = await client.query<{ count: number; total: number }>(
      "SELECT count(*)::int AS count, coalesce(sum(amount), 0)::int AS total FROM orders WHERE created_at >= $1 AND created_at < $2",
      [day.from, day.to],
    );
    const largest = await client.query<{ id: number; amount: number }>(
      "SELECT id, amount FROM orders WHERE created_at >= $1 AND created_at < $2 ORDER BY amount DESC LIMIT 3",
      [day.from, day.to],
    );
    await client.query("COMMIT");
    return { count: rows[0]?.count ?? 0, total: rows[0]?.total ?? 0, largest: largest.rows };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  }
}

export interface Settlement {
  readonly ids: readonly number[];
  readonly total: number;
}

/**
 * 2. A batch that sums a range and then marks it settled changes exactly the rows it summed:
 * the UPDATE names the ids it read instead of repeating the range condition. Repeating the
 * condition would also settle an order inserted after the read (at READ COMMITTED in
 * PostgreSQL, and at any level in MySQL InnoDB, whose UPDATE reads the latest rows).
 * FOR UPDATE keeps the summed rows from changing before the UPDATE. An order that arrives
 * later stays unsettled and is picked up by the next run.
 */
export async function settleDay(client: SqlClient, day: DayRange): Promise<Settlement> {
  await client.query("BEGIN ISOLATION LEVEL READ COMMITTED");
  try {
    const { rows } = await client.query<{ id: number; amount: number }>(
      "SELECT id, amount FROM orders WHERE created_at >= $1 AND created_at < $2 AND NOT settled ORDER BY id FOR UPDATE",
      [day.from, day.to],
    );
    const ids = rows.map((row) => row.id);
    if (ids.length > 0) {
      await client.query("UPDATE orders SET settled = true WHERE id = ANY($1::int[])", [ids]);
    }
    await client.query("COMMIT");
    return { ids, total: rows.reduce((sum, row) => sum + row.amount, 0) };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  }
}
