import { readFileSync } from "node:fs";
import type { DatabaseSync, SQLOutputValue } from "node:sqlite";

/**
 * The same three answers fetched two ways from SQLite (node:sqlite): the extraneous way fetches
 * every column or every row and filters, projects or sums in application memory; the fix asks
 * the database for the answer. `resultBytes` counts what crossed from the database into the
 * application. The recorded runs ran these functions.
 */

type Row = Record<string, SQLOutputValue>;

/** The named queries of extraneous-fetching.sql. */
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

export interface ProductName {
  readonly id: number;
  readonly name: string;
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

export interface Fetched<T> {
  readonly value: T;
  /** Rows the database returned. */
  readonly rows: number;
  /** Bytes of the values the database returned. */
  readonly bytes: number;
}

const fetched = <T>(rows: Row[], value: T): Fetched<T> => ({
  value,
  rows: rows.length,
  bytes: resultBytes(rows),
});

/** Extraneous: every product with every column, then the category filter and the projection here. */
export function namesInCategoryOnClient(
  db: DatabaseSync,
  queries: Record<string, string>,
  category: number,
): Fetched<ProductName[]> {
  const rows = db.prepare(queries.all_products!).all();
  const value = rows
    .filter((row) => row.category === category)
    .map((row) => ({ id: Number(row.id), name: String(row.name) }));
  return fetched(rows, value);
}

/** Extraneous: the category's rows with every column, then the projection here. */
export function namesInCategoryAllColumns(
  db: DatabaseSync,
  queries: Record<string, string>,
  category: number,
): Fetched<ProductName[]> {
  const rows = db.prepare(queries.all_in_category!).all(category);
  return fetched(
    rows,
    rows.map((row) => ({ id: Number(row.id), name: String(row.name) })),
  );
}

/** The fix: the database filters and returns only id and name. */
export function namesInCategory(
  db: DatabaseSync,
  queries: Record<string, string>,
  category: number,
): Fetched<ProductName[]> {
  const rows = db.prepare(queries.names_in_category!).all(category);
  return fetched(
    rows,
    rows.map((row) => ({ id: Number(row.id), name: String(row.name) })),
  );
}

/** Extraneous: every order total, summed here. */
export function totalDueOnClient(
  db: DatabaseSync,
  queries: Record<string, string>,
): Fetched<number> {
  const rows = db.prepare(queries.all_totals!).all();
  return fetched(
    rows,
    rows.reduce((sum, row) => sum + Number(row.total_due_cents), 0),
  );
}

/** The fix: the database sums. */
export function totalDue(db: DatabaseSync, queries: Record<string, string>): Fetched<number> {
  const rows = db.prepare(queries.total_due!).all();
  return fetched(rows, Number(rows[0]!.total));
}
