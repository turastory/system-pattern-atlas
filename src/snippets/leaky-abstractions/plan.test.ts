import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { describe, expect, it } from "vitest";

// Vitest runs from site/. node:sqlite is the SQLite library built into Node.js.
const sql = readFileSync(
  resolve(process.cwd(), "src/snippets/leaky-abstractions/plan.sql"),
  "utf8",
);
const [schema, ...named] = sql.split(/^-- name: /m);
const queries = Object.fromEntries(
  named.map((part) => {
    const [name, ...lines] = part.split("\n");
    return [name!.trim(), lines.join("\n").trim()];
  }),
);

const ROWS = 100_000;
const CUSTOMERS = 1_000;

/** The schema of plan.sql with ROWS orders spread over CUSTOMERS customers. */
function openOrders(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec(schema!);
  const insert = db.prepare("INSERT INTO orders (customer_id, total_cents) VALUES (?, ?)");
  db.exec("BEGIN");
  for (let i = 0; i < ROWS; i += 1) insert.run(i % CUSTOMERS, (i * 37) % 10_000);
  db.exec("COMMIT");
  db.exec("ANALYZE");
  return db;
}

const plan = (db: DatabaseSync, query: string) =>
  db
    .prepare(`EXPLAIN QUERY PLAN ${query}`)
    .all(42)
    .map((row) => String(row.detail));

describe("leaky-abstractions plan.sql on SQLite", () => {
  const db = openOrders();

  it("defines the two queries", () => {
    expect(Object.keys(queries)).toEqual(["by_customer", "by_customer_plus"]);
  });

  it("returns the same rows for both queries", () => {
    const a = db.prepare(queries.by_customer!).all(42);
    const b = db.prepare(queries.by_customer_plus!).all(42);
    expect(a).toHaveLength(ROWS / CUSTOMERS);
    expect(b).toEqual(a);
  });

  it("searches the index for the plain term and scans the table for the unary +", () => {
    expect(plan(db, queries.by_customer!)).toEqual([
      "SEARCH orders USING INDEX orders_customer (customer_id=?)",
    ]);
    expect(plan(db, queries.by_customer_plus!)).toEqual(["SCAN orders"]);
  });

  it.runIf(process.env.LA_RECORD)("records the SQLite version and both queries' times", () => {
    const version = db.prepare("SELECT sqlite_version() AS v").get()!.v;
    console.log(`RECORD sqlite\t${String(version)}`);
    console.log(`RECORD sql_rows\trows=${ROWS} customers=${CUSTOMERS}`);
    for (const name of ["by_customer", "by_customer_plus"] as const) {
      const statement = db.prepare(queries[name]!);
      const samples: number[] = [];
      for (let rep = 0; rep < 5; rep += 1) {
        const start = performance.now();
        for (let i = 0; i < 50; i += 1) statement.all(i % CUSTOMERS);
        samples.push((performance.now() - start) / 50);
      }
      samples.sort((x, y) => x - y);
      console.log(
        `RECORD sql_${name}\tplan=${plan(db, queries[name]!).join("; ")} median_ms=${samples[2]!.toFixed(4)} samples_ms=${samples.map((s) => s.toFixed(4)).join(",")}`,
      );
    }
  });
});
