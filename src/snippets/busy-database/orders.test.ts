import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { describe, expect, it } from "vitest";

import {
  fetchAll,
  formatOrders,
  inApplication,
  inDatabase,
  loadQueries,
  money,
  type Answer,
} from "@/snippets/busy-database/orders";

// Vitest runs from site/. node:sqlite is the SQLite library built into Node.js.
const here = resolve(process.cwd(), "src/snippets/busy-database");
const { schema, queries } = loadQueries(resolve(here, "busy-database.sql"));
/** Shared with orders_test.go: a few rows and the document every way must return. */
const fixture = JSON.parse(readFileSync(resolve(here, "fixture.json"), "utf8")) as {
  customers: (string | number)[][];
  orders: (string | number)[][];
  lineItems: number[][];
  territory: number;
  limit: number;
  expected: string;
};

const TERRITORIES = 10;
const ORDERS = 50_000;
const ITEMS_PER_ORDER = 4;
const CUSTOMERS = 20_000;
const TERRITORY = 3;

function open(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec(schema);
  return db;
}

const insert = (db: DatabaseSync) => ({
  customer: db.prepare("INSERT INTO customers VALUES (?, ?, ?, ?, ?, ?, ?)"),
  order: db.prepare("INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"),
  item: db.prepare("INSERT INTO line_items VALUES (?, ?, ?, ?, ?, ?)"),
});

function openFixture(): DatabaseSync {
  const db = open();
  const put = insert(db);
  for (const row of fixture.customers) put.customer.run(...row);
  for (const row of fixture.orders) put.order.run(...row);
  for (const row of fixture.lineItems) put.item.run(...row);
  return db;
}

/** ORDERS orders over TERRITORIES territories, ITEMS_PER_ORDER items each, from a fixed LCG. */
function openShop(): DatabaseSync {
  const db = open();
  const put = insert(db);
  let seed = 7;
  const next = (n: number) => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
    return seed % n;
  };
  const titles = ["Mr.", "Ms.", "Dr.", ""];
  const suffixes = ["", "", "Jr.", "III"];
  db.exec("BEGIN");
  for (let id = 1; id <= CUSTOMERS; id += 1)
    put.customer.run(
      id,
      `AW${String(id).padStart(8, "0")}`,
      titles[next(4)]!,
      `First${next(500)}`,
      next(3) === 0 ? "" : String.fromCharCode(65 + next(26)),
      `Last${next(2000)}`,
      suffixes[next(4)]!,
    );
  let itemId = 1;
  for (let id = 1; id <= ORDERS; id += 1) {
    const items: number[][] = [];
    let subtotal = 0;
    for (let k = 0; k < ITEMS_PER_ORDER; k += 1) {
      const quantity = 1 + next(8);
      const unit = 100 + next(250_000);
      subtotal += quantity * unit;
      items.push([itemId, id, 700 + next(40), quantity, unit, quantity * unit]);
      itemId += 1;
    }
    const tax = Math.round(subtotal * 0.08);
    const month = 1 + next(12);
    const day = 1 + next(28);
    const date = (d: number) =>
      `2026-${String(month).padStart(2, "0")}-${String(Math.min(28, d)).padStart(2, "0")}`;
    put.order.run(
      id,
      1 + (id % TERRITORIES),
      1 + next(CUSTOMERS),
      1 + next(5),
      date(day),
      date(day + 12),
      date(day + 7),
      subtotal,
      tax,
      subtotal + tax,
    );
    for (const item of items) put.item.run(...item);
  }
  db.exec("COMMIT");
  db.exec("ANALYZE");
  return db;
}

const plan = (db: DatabaseSync, query: string, ...args: number[]) =>
  db
    .prepare(`EXPLAIN QUERY PLAN ${query}`)
    .all(...args)
    .map((row) => String(row.detail));

const ROW_COLUMNS = [
  "order_id",
  "status",
  "order_date",
  "due_date",
  "ship_date",
  "subtotal_cents",
  "tax_cents",
  "total_cents",
  "account_number",
  "title",
  "first_name",
  "middle_name",
  "last_name",
  "suffix",
  "quantity",
  "unit_price_cents",
  "line_total_cents",
  "product_id",
];

/**
 * The query run to the end inside SQLite with its result reduced to one number, the summed length
 * of every column, so no row becomes a JavaScript object. Its time is the database engine's work
 * for the request; the extra length() calls make the row queries slightly slower, not faster.
 */
const engineOnly = (query: string, columns: readonly string[]) =>
  `SELECT sum(${columns.map((column) => `length(${column})`).join(" + ")}) AS n FROM (${query.trim().replace(/;$/, "")})`;

describe("busy-database orders.ts on SQLite", () => {
  it("formats money as SQLite printf('%,d.%02d') does", () => {
    const db = open();
    for (const cents of [0, 5, 99, 100, 123_456, 100_000_000, 987_654_321]) {
      const sql = db
        .prepare("SELECT '$' || printf('%,d.%02d', ?1 / 100, ?1 % 100) AS m")
        .get(cents)!.m;
      expect(money(cents), String(cents)).toBe(sql);
    }
  });

  it("returns the fixture's document from SQL, from orders.ts, and after fetching all", () => {
    const db = openFixture();
    const { territory, limit, expected } = fixture;
    expect(inDatabase(db, queries, territory, limit).document).toBe(expected);
    expect(inApplication(db, queries, territory, limit).document).toBe(expected);
    expect(fetchAll(db, queries, territory, limit).document).toBe(expected);
    expect(formatOrders([])).toBe("[]");
  });

  describe("on 50,000 orders", () => {
    const db = openShop();

    it("returns the same document all three ways, from very different row counts", () => {
      const sql = inDatabase(db, queries, TERRITORY);
      const app = inApplication(db, queries, TERRITORY);
      const all = fetchAll(db, queries, TERRITORY);
      expect(app.document).toBe(sql.document);
      expect(all.document).toBe(sql.document);
      expect(JSON.parse(sql.document)).toHaveLength(20);
      expect([sql.rows, app.rows, all.rows]).toEqual([
        1,
        20 * ITEMS_PER_ORDER,
        (ORDERS / TERRITORIES) * ITEMS_PER_ORDER,
      ]);
    });

    it("finds the territory's orders through the index in every way", () => {
      for (const name of ["top_orders_document", "top_orders_rows", "territory_rows"]) {
        const args = name === "territory_rows" ? [TERRITORY] : [TERRITORY, 20];
        const detail = plan(db, queries[name]!, ...args).join("; ");
        expect(detail, name).toMatch(/SEARCH (orders|o) USING INDEX orders_territory_total/);
      }
    });

    it("measures engine time on one number per query, with every column computed", () => {
      const doc = db
        .prepare(engineOnly(queries.top_orders_document!, ["document"]))
        .get(TERRITORY, 20)!;
      expect(doc.n).toBe(Buffer.byteLength(inDatabase(db, queries, TERRITORY).document));
      const rows = db
        .prepare(engineOnly(queries.top_orders_rows!, ROW_COLUMNS))
        .get(TERRITORY, 20)!;
      expect(Number(rows.n)).toBeGreaterThan(0);
    });

    it.runIf(process.env.BD_RECORD)(
      "records rows, bytes, engine time, call time and application time of each way",
      () => {
        const version = db.prepare("SELECT sqlite_version() AS v").get()!.v;
        console.log(`RECORD sqlite\t${String(version)}`);
        console.log(
          `RECORD sql_data\torders=${ORDERS} territories=${TERRITORIES} items_per_order=${ITEMS_PER_ORDER} customers=${CUSTOMERS} top=20`,
        );
        const ways: [string, () => Answer, string, string[]][] = [
          [
            "in_database",
            () => inDatabase(db, queries, TERRITORY),
            queries.top_orders_document!,
            ["document"],
          ],
          [
            "in_application",
            () => inApplication(db, queries, TERRITORY),
            queries.top_orders_rows!,
            ROW_COLUMNS,
          ],
          [
            "fetch_all",
            () => fetchAll(db, queries, TERRITORY),
            queries.territory_rows!,
            ROW_COLUMNS,
          ],
        ];
        const median = (values: number[]) => values.toSorted((x, y) => x - y)[2]!;
        const fmt = (values: number[]) => values.map((v) => v.toFixed(4)).join(",");
        for (const [name, run, query, columns] of ways) {
          const once = run();
          const args = name === "fetch_all" ? [TERRITORY] : [TERRITORY, 20];
          const engine = db.prepare(engineOnly(query, columns));
          engine.get(...args);
          const engine5: number[] = [];
          const call5: number[] = [];
          const app5: number[] = [];
          for (let rep = 0; rep < 5; rep += 1) {
            const start = performance.now();
            for (let i = 0; i < 20; i += 1) engine.get(...args);
            engine5.push((performance.now() - start) / 20);
            let callSum = 0;
            let appSum = 0;
            for (let i = 0; i < 20; i += 1) {
              const answer = run();
              callSum += answer.dbMs;
              appSum += answer.appMs;
            }
            call5.push(callSum / 20);
            app5.push(appSum / 20);
          }
          console.log(
            `RECORD sql_${name}\trows=${once.rows} bytes=${once.bytes} document_bytes=${Buffer.byteLength(once.document)} engine_median_ms=${median(engine5).toFixed(4)} call_median_ms=${median(call5).toFixed(4)} app_median_ms=${median(app5).toFixed(4)} engine_samples_ms=${fmt(engine5)} call_samples_ms=${fmt(call5)} app_samples_ms=${fmt(app5)}`,
          );
        }
      },
      120_000,
    );
  });
});
