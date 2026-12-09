import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { describe, expect, it } from "vitest";

import {
  loadQueries,
  namesInCategory,
  namesInCategoryAllColumns,
  namesInCategoryOnClient,
  resultBytes,
  totalDue,
  totalDueOnClient,
} from "@/snippets/extraneous-fetching/products";

// Vitest runs from site/. node:sqlite is the SQLite library built into Node.js.
const { schema, queries } = loadQueries(
  resolve(process.cwd(), "src/snippets/extraneous-fetching/extraneous-fetching.sql"),
);

const PRODUCTS = 10_000;
const CATEGORIES = 100;
const DESCRIPTION = 1_000;
const ORDERS = 100_000;
const CATEGORY = 42;

/** PRODUCTS products in CATEGORIES categories with a DESCRIPTION-character text, and ORDERS orders. */
function openShop(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec(schema);
  const product = db.prepare(
    "INSERT INTO products (id, category, name, price_cents, sell_start, description) VALUES (?, ?, ?, ?, ?, ?)",
  );
  const order = db.prepare("INSERT INTO orders (id, product_id, total_due_cents) VALUES (?, ?, ?)");
  db.exec("BEGIN");
  for (let id = 1; id <= PRODUCTS; id += 1)
    product.run(
      id,
      id % CATEGORIES,
      `product ${id}`,
      (id * 37) % 100_000,
      "2026-01-01",
      "x".repeat(DESCRIPTION),
    );
  for (let id = 1; id <= ORDERS; id += 1)
    order.run(id, 1 + (id % PRODUCTS), 100 + ((id * 7919) % 50_000));
  db.exec("COMMIT");
  db.exec("ANALYZE");
  return db;
}

const plan = (db: DatabaseSync, query: string, ...args: number[]) =>
  db
    .prepare(`EXPLAIN QUERY PLAN ${query}`)
    .all(...args)
    .map((row) => String(row.detail));

const byId = (rows: readonly { id: number }[]) => [...rows].sort((a, b) => a.id - b.id);

describe("extraneous-fetching products.ts on SQLite", () => {
  const db = openShop();

  it("counts bytes per value type", () => {
    expect(resultBytes([{ a: "héllo", b: 1, c: null, d: new Uint8Array(3) }])).toBe(6 + 8 + 3);
  });

  it("gets the same names three ways, moving very different amounts", () => {
    const client = namesInCategoryOnClient(db, queries, CATEGORY);
    const wide = namesInCategoryAllColumns(db, queries, CATEGORY);
    const fixed = namesInCategory(db, queries, CATEGORY);
    expect(byId(client.value)).toEqual(byId(fixed.value));
    expect(byId(wide.value)).toEqual(byId(fixed.value));
    expect(fixed.rows).toBe(PRODUCTS / CATEGORIES);
    expect(client.rows).toBe(PRODUCTS);
    expect(wide.rows).toBe(fixed.rows);
    expect(client.bytes).toBeGreaterThan(wide.bytes * 50);
    expect(wide.bytes).toBeGreaterThan(fixed.bytes * 20);
  });

  it("gets the same total both ways, from 100,000 values or one", () => {
    const client = totalDueOnClient(db, queries);
    const fixed = totalDue(db, queries);
    expect(client.value).toBe(fixed.value);
    expect([client.rows, fixed.rows]).toEqual([ORDERS, 1]);
    expect(fixed.bytes).toBe(8);
  });

  it("reads only the index for the needed columns, and the table too for every column", () => {
    expect(plan(db, queries.all_products!)).toEqual(["SCAN products"]);
    expect(plan(db, queries.names_in_category!, CATEGORY)).toEqual([
      "SEARCH products USING COVERING INDEX products_category_name (category=?)",
    ]);
    expect(plan(db, queries.all_in_category!, CATEGORY)).toEqual([
      "SEARCH products USING INDEX products_category_name (category=?)",
    ]);
  });

  it.runIf(process.env.EF_RECORD)(
    "records rows, bytes and times of each way",
    () => {
      const version = db.prepare("SELECT sqlite_version() AS v").get()!.v;
      console.log(`RECORD sqlite\t${String(version)}`);
      console.log(
        `RECORD sql_data\tproducts=${PRODUCTS} categories=${CATEGORIES} description_chars=${DESCRIPTION} orders=${ORDERS}`,
      );
      const runs = [
        [
          "names_on_client",
          () => namesInCategoryOnClient(db, queries, CATEGORY),
          queries.all_products!,
          [],
        ],
        [
          "names_all_columns",
          () => namesInCategoryAllColumns(db, queries, CATEGORY),
          queries.all_in_category!,
          [CATEGORY],
        ],
        [
          "names_in_category",
          () => namesInCategory(db, queries, CATEGORY),
          queries.names_in_category!,
          [CATEGORY],
        ],
        ["total_on_client", () => totalDueOnClient(db, queries), queries.all_totals!, []],
        ["total_due", () => totalDue(db, queries), queries.total_due!, []],
      ] as const;
      for (const [name, run, query, args] of runs) {
        const once = run();
        const samples: number[] = [];
        for (let rep = 0; rep < 5; rep += 1) {
          const start = performance.now();
          for (let i = 0; i < 20; i += 1) run();
          samples.push((performance.now() - start) / 20);
        }
        samples.sort((x, y) => x - y);
        console.log(
          `RECORD sql_${name}\trows=${once.rows} bytes=${once.bytes} json_bytes=${Buffer.byteLength(JSON.stringify(once.value))} plan=${plan(db, query, ...args).join("; ")} median_ms=${samples[2]!.toFixed(4)} samples_ms=${samples.map((s) => s.toFixed(4)).join(",")}`,
        );
      }
    },
    60_000,
  );
});
