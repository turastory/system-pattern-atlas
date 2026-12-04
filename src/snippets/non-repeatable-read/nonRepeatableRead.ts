/**
 * Charging the price a customer saw, not a price that changed in between, in PostgreSQL
 * (node-postgres).
 *
 * At READ COMMITTED (the PostgreSQL default) each SELECT sees data committed before it began,
 * so a price read for the page and read again at checkout can differ. Instead of trusting an
 * earlier read, checkout reads the row once more with FOR UPDATE: the row stays locked until
 * COMMIT, so the price it compares is the one the order is written with.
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

/** The price changed (or the product disappeared) after the customer saw it. */
export class PriceChangedError extends Error {
  readonly shownPrice: number;
  /** The locked price, or null when the product no longer exists. */
  readonly currentPrice: number | null;

  constructor(shownPrice: number, currentPrice: number | null) {
    super(`price changed from ${shownPrice} to ${currentPrice ?? "no product"}`);
    this.name = "PriceChangedError";
    this.shownPrice = shownPrice;
    this.currentPrice = currentPrice;
  }
}

/** Places an order at `shownPrice` if that is still the price; returns the order id. */
export async function checkoutAtShownPrice(
  client: SqlClient,
  productId: number,
  shownPrice: number,
): Promise<number> {
  await client.query("BEGIN ISOLATION LEVEL READ COMMITTED");
  try {
    const { rows } = await client.query<{ price: number }>(
      "SELECT price FROM products WHERE id = $1 FOR UPDATE",
      [productId],
    );
    const current = rows[0]?.price ?? null;
    if (current !== shownPrice) throw new PriceChangedError(shownPrice, current);
    const order = await client.query<{ id: number }>(
      "INSERT INTO orders (product_id, price) VALUES ($1, $2) RETURNING id",
      [productId, current],
    );
    await client.query("COMMIT");
    return order.rows[0]?.id ?? 0;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  }
}
