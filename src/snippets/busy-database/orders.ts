import { readFileSync } from "node:fs";
import type { DatabaseSync, SQLOutputValue } from "node:sqlite";

/**
 * One request answered three ways from SQLite (node:sqlite): the 20 most valuable orders of a
 * territory as a JSON document. `inDatabase` lets SQL format and assemble the document (Busy
 * Database), `inApplication` asks only for the rows and formats them here, and `fetchAll` takes
 * every order of the territory and also sorts and picks here (Extraneous Fetching). Each returns
 * the document and what the database spent and sent, so callers can compare. The recorded runs
 * ran these functions.
 */

type Row = Record<string, SQLOutputValue>;

/** The named queries of busy-database.sql. */
export function loadQueries(path: string): { schema: string; queries: Record<string, string> } {
  const [schema, ...named] = readFileSync(path, "utf8").split(/^-- name: /m);
  const queries = Object.fromEntries(
    named.map((part) => {
      const [name, ...lines] = part.split("\n");
      return [name!.trim(), lines.join("\n").trim()];
    }),
  );
  return { schema: schema!, queries };
}

/** 123456 cents become "$1,234.56", as printf('%,d.%02d') does in the SQL. */
export function money(cents: number): string {
  const whole = Math.trunc(cents / 100).toLocaleString("en-US");
  return `$${whole}.${String(cents % 100).padStart(2, "0")}`;
}

/** Title, first, middle, last and suffix joined, double spaces removed once, trimmed, upper case. */
export function fullName(row: Row): string {
  return [row.title, row.first_name, row.middle_name, row.last_name, row.suffix]
    .join(" ")
    .replaceAll("  ", " ")
    .trim()
    .toUpperCase();
}

/** The document for rows ordered by order (one row per line item), same keys as the SQL. */
export function formatOrders(rows: readonly Row[]): string {
  const orders: Record<string, unknown>[] = [];
  let lineItems: Record<string, unknown>[] = [];
  let last: SQLOutputValue = null;
  for (const row of rows) {
    if (row.order_id !== last) {
      last = row.order_id!;
      lineItems = [];
      const orderDate = String(row.order_date);
      const total = Number(row.total_cents);
      orders.push({
        orderNumber: `SO${String(row.order_id).padStart(6, "0")}`,
        status: Number(row.status),
        shipDate: row.ship_date,
        orderDateYear: Number(orderDate.slice(0, 4)),
        orderDateMonth: Number(orderDate.slice(5, 7)),
        dueDate: row.due_date,
        subTotal: money(Number(row.subtotal_cents)),
        taxAmt: money(Number(row.tax_cents)),
        totalDue: money(total),
        reviewRequired: total > 500_000 ? "Y" : "N",
        customer: { accountNumber: row.account_number, fullName: fullName(row) },
        lineItems,
      });
    }
    const productId = Number(row.product_id);
    const quantity = Number(row.quantity);
    lineItems.push({
      quantity,
      unitPrice: money(Number(row.unit_price_cents)),
      lineTotal: money(Number(row.line_total_cents)),
      productId,
      inventoryCheckRequired: productId >= 710 && productId <= 720 && quantity >= 5 ? "Y" : "N",
    });
  }
  return JSON.stringify(orders);
}

/** Bytes of the values in `rows`: UTF-8 text, 8 per number, BLOB length, 0 for NULL. */
export function resultBytes(rows: readonly Row[]): number {
  let bytes = 0;
  for (const row of rows)
    for (const value of Object.values(row)) {
      if (typeof value === "string") bytes += Buffer.byteLength(value);
      else if (typeof value === "number" || typeof value === "bigint") bytes += 8;
      else if (value instanceof Uint8Array) bytes += value.byteLength;
    }
  return bytes;
}

export interface Answer {
  readonly document: string;
  /** Rows the database returned. */
  readonly rows: number;
  /** Bytes of the values the database returned. */
  readonly bytes: number;
  /** Time inside the database call (prepare excluded), in ms. */
  readonly dbMs: number;
  /** Time spent in this file after the rows arrived, in ms. */
  readonly appMs: number;
}

function timed<T>(work: () => T): [T, number] {
  const start = performance.now();
  const value = work();
  return [value, performance.now() - start];
}

/** Busy Database: SQL formats every field and builds the JSON; the application passes it on. */
export function inDatabase(
  db: DatabaseSync,
  queries: Record<string, string>,
  territory: number,
  limit = 20,
): Answer {
  const statement = db.prepare(queries.top_orders_document!);
  const [rows, dbMs] = timed(() => statement.all(territory, limit));
  const [document, appMs] = timed(() => String(rows[0]!.document));
  return { document, rows: rows.length, bytes: resultBytes(rows), dbMs, appMs };
}

/** The fix: SQL picks the top orders and joins; the application formats. */
export function inApplication(
  db: DatabaseSync,
  queries: Record<string, string>,
  territory: number,
  limit = 20,
): Answer {
  const statement = db.prepare(queries.top_orders_rows!);
  const [rows, dbMs] = timed(() => statement.all(territory, limit));
  const [document, appMs] = timed(() => formatOrders(rows));
  return { document, rows: rows.length, bytes: resultBytes(rows), dbMs, appMs };
}

/** Too far: every order of the territory comes back; the application sorts, picks and formats. */
export function fetchAll(
  db: DatabaseSync,
  queries: Record<string, string>,
  territory: number,
  limit = 20,
): Answer {
  const statement = db.prepare(queries.territory_rows!);
  const [rows, dbMs] = timed(() => statement.all(territory));
  const [document, appMs] = timed(() => {
    const byOrder = new Map<number, Row[]>();
    for (const row of rows) {
      const id = Number(row.order_id);
      const group = byOrder.get(id);
      if (group) group.push(row);
      else byOrder.set(id, [row]);
    }
    const top = [...byOrder.values()]
      .sort(
        (a, b) =>
          Number(b[0]!.total_cents) - Number(a[0]!.total_cents) ||
          Number(a[0]!.order_id) - Number(b[0]!.order_id),
      )
      .slice(0, limit);
    return formatOrders(top.flat());
  });
  return { document, rows: rows.length, bytes: resultBytes(rows), dbMs, appMs };
}
