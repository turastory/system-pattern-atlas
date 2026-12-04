/**
 * Reading only committed data in MySQL (InnoDB), whatever isolation level the connection has.
 *
 * READ UNCOMMITTED can be set for a session (SET SESSION TRANSACTION ISOLATION LEVEL) or for
 * every new session (SET GLOBAL, or transaction_isolation in my.cnf). At that level InnoDB
 * runs SELECT without locks and can return a row another transaction changed but has not
 * committed. A pooled connection keeps whatever its last user set.
 *
 * `MysqlConnection` is the part of a mysql2/promise `Connection` (or `PoolConnection`) this code
 * uses, so a real connection or a test fake both fit.
 */
export interface MysqlConnection {
  query(sql: string, values?: readonly unknown[]): Promise<[unknown, unknown]>;
}

/** The isolation level the next transaction on this connection would use, e.g. `REPEATABLE-READ`. */
export async function sessionIsolation(connection: MysqlConnection): Promise<string> {
  const [rows] = await connection.query("SELECT @@transaction_isolation AS level");
  return (rows as { level: string }[])[0]?.level ?? "";
}

/** Fails fast when a connection would read uncommitted rows, e.g. before a batch that copies data. */
export async function assertNoDirtyReads(connection: MysqlConnection): Promise<void> {
  const level = await sessionIsolation(connection);
  if (level === "READ-UNCOMMITTED") {
    throw new Error("transaction_isolation is READ-UNCOMMITTED: reads may return uncommitted rows");
  }
}

/**
 * Reads the stock of one product from committed data only. SET TRANSACTION without SESSION or
 * GLOBAL applies to the next transaction alone, so the connection's own setting is left as it
 * was. Returns null when the product does not exist.
 */
export async function readCommittedStock(
  connection: MysqlConnection,
  productId: number,
): Promise<number | null> {
  await connection.query("SET TRANSACTION ISOLATION LEVEL READ COMMITTED");
  await connection.query("START TRANSACTION READ ONLY");
  try {
    const [rows] = await connection.query("SELECT stock FROM products WHERE id = ?", [productId]);
    await connection.query("COMMIT");
    return (rows as { stock: number }[])[0]?.stock ?? null;
  } catch (error) {
    await connection.query("ROLLBACK").catch(() => undefined);
    throw error;
  }
}
