import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { afterAll, describe, expect, it } from "vitest";

import { createCustomerService, createOrderService } from "@/snippets/shared-database/customerApi";

// Vitest runs from site/. node:sqlite is the SQLite library built into Node.js.
const sql = readFileSync(
  resolve(process.cwd(), "src/snippets/shared-database/shared-schema.sql"),
  "utf8",
);
const [schema, ...parts] = sql.split(/^-- (?=name: |migration: )/m);
const named = (kind: "name" | "migration") =>
  Object.fromEntries(
    parts
      .filter((part) => part.startsWith(`${kind}: `))
      .map((part) => {
        const [head, ...lines] = part.split("\n");
        return [head!.slice(kind.length + 2).trim(), lines.join("\n").trim()];
      }),
  );
const QUERIES = named("name");
const MIGRATIONS = named("migration");

const CUSTOMERS = 200;
const ORDERS = 1_000;
/** Values for the named parameters; each query takes the ones it names. */
const PARAMS = { customer: 5, order: 42, cents: 250_000 };

function seed(db: DatabaseSync) {
  const customer = db.prepare("INSERT INTO customers VALUES (?, ?, ?, ?)");
  const order = db.prepare("INSERT INTO orders VALUES (?, ?, ?)");
  db.exec("BEGIN");
  for (let id = 1; id <= CUSTOMERS; id += 1)
    customer.run(id, `customer ${id}`, `c${id}@example.com`, ((id * 7_919) % 500) * 1_000);
  for (let id = 1; id <= ORDERS; id += 1)
    order.run(id, ((id * 31) % CUSTOMERS) + 1, ((id * 977) % 900) * 100 + 500);
  db.exec("COMMIT");
}

function openShared(path = ":memory:", timeout = 0): DatabaseSync {
  const db = new DatabaseSync(path, { timeout });
  db.exec(schema!);
  seed(db);
  return db;
}

type Outcome =
  { readonly ok: true; readonly rows: unknown[] } | { readonly ok: false; readonly error: string };

function runAll(db: DatabaseSync): Record<string, Outcome> {
  return Object.fromEntries(
    Object.entries(QUERIES).map(([name, query]) => {
      const params = Object.fromEntries(
        Object.entries(PARAMS).filter(([key]) => query.includes(`:${key}`)),
      );
      try {
        return [name, { ok: true, rows: db.prepare(query).all(params) }];
      } catch (error) {
        return [name, { ok: false, error: (error as Error).message }];
      }
    }),
  );
}

const team = (name: string) => name.split(".")[0]!;
const before = runAll(openShared());

/** Queries of other teams than the customer team that fail or return different rows. */
function compare(after: Record<string, Outcome>) {
  const failed = Object.keys(after).filter((name) => !after[name]!.ok);
  const changed = Object.keys(after).filter((name) => {
    const a = before[name]!;
    const b = after[name]!;
    return b.ok && a.ok && JSON.stringify(a.rows) !== JSON.stringify(b.rows);
  });
  const wrongRows = changed.reduce((sum, name) => {
    const a = (before[name] as { rows: unknown[] }).rows.map((row) => JSON.stringify(row));
    const b = (after[name] as { rows: unknown[] }).rows.map((row) => JSON.stringify(row));
    const missing = a.filter((row) => !b.includes(row)).length;
    const extra = b.filter((row) => !a.includes(row)).length;
    return sum + missing + extra;
  }, 0);
  return { failed, changed, wrongRows, others: failed.filter((name) => team(name) !== "customer") };
}

const record = (key: string, value: string) => {
  if (process.env.SD_RECORD) console.log(`RECORD ${key}\t${value}`);
};

describe("shared-database shared-schema.sql on SQLite", () => {
  it("defines three teams' queries and two migrations", () => {
    expect(Object.keys(QUERIES)).toEqual([
      "customer.profile",
      "customer.over_limit",
      "order.receipt",
      "order.credit_check",
      "order.history",
      "billing.dunning",
      "billing.big_accounts",
    ]);
    expect(Object.keys(MIGRATIONS)).toEqual(["rename_email", "credit_limit_as_decimal"]);
    for (const outcome of Object.values(before)) expect(outcome.ok).toBe(true);
  });

  it("breaks the order and billing queries that read the renamed column", () => {
    const db = openShared();
    db.exec(MIGRATIONS.rename_email!);
    const result = compare(runAll(db));
    expect(result.failed).toEqual(["customer.profile", "order.receipt", "billing.dunning"]);
    expect(result.others).toEqual(["order.receipt", "billing.dunning"]);
    const after = runAll(db)["order.receipt"] as { error: string };
    expect(after.error).toBe("no such column: c.email");
    record(
      "sd_rename",
      `queries=${Object.keys(QUERIES).length} failed=${result.failed.length} other_teams_failed=${result.others.length} error=${after.error}`,
    );
  });

  it("keeps every query running after the type change but changes their rows", () => {
    const db = openShared();
    db.exec(MIGRATIONS.credit_limit_as_decimal!);
    const result = compare(runAll(db));
    expect(result.failed).toEqual([]);
    expect(result.changed).toEqual([
      "customer.over_limit",
      "order.credit_check",
      "billing.big_accounts",
    ]);
    const overLimit = before["billing.big_accounts"] as { rows: unknown[] };
    const after = runAll(db)["billing.big_accounts"] as { rows: unknown[] };
    // Customer 5 has a $950.00 limit: the check refused 250,000 cents before and passes after.
    expect((before["order.credit_check"] as { rows: unknown[] }).rows).toHaveLength(0);
    expect((runAll(db)["order.credit_check"] as { rows: unknown[] }).rows).toHaveLength(1);
    record(
      "sd_credit_check",
      "customer=5 limit_cents=95000 cents=250000 rows_before=0 rows_after=1",
    );
    record(
      "sd_type_change",
      `failed=${result.failed.length} changed=${result.changed.length} other_teams_changed=${result.changed.filter((n) => team(n) !== "customer").length} wrong_rows=${result.wrongRows} big_accounts_before=${overLimit.rows.length} big_accounts_after=${after.rows.length}`,
    );
    // Text against a number: '1250.00' >= 250000 compares as text once the column is TEXT.
    expect(overLimit.rows.length).toBeGreaterThan(0);
    expect(after.rows.length).not.toBe(overLimit.rows.length);
  });

  describe("lock contention in one database file", () => {
    const dir = mkdtempSync(join(tmpdir(), "shared-database-"));
    afterAll(() => rmSync(dir, { recursive: true, force: true }));
    const ATTEMPTS = 20;

    function attempts(orderDb: DatabaseSync): number {
      let busy = 0;
      for (let i = 0; i < ATTEMPTS; i += 1) {
        try {
          orderDb.prepare("INSERT INTO orders VALUES (?, 1, 500)").run(10_000 + i);
        } catch (error) {
          if ((error as Error).message === "database is locked") busy += 1;
          else throw error;
        }
      }
      return busy;
    }

    it("blocks writes to orders while the customer team's transaction holds the file", () => {
      const path = join(dir, "shared.db");
      const customerDb = openShared(path);
      const orderDb = new DatabaseSync(path, { timeout: 0 });
      customerDb.exec("BEGIN IMMEDIATE");
      customerDb.exec("UPDATE customers SET credit_limit = credit_limit + 100");
      const busy = attempts(orderDb);
      const waiting = new DatabaseSync(path, { timeout: 50 });
      const waits: number[] = [];
      for (let i = 0; i < 5; i += 1) {
        const start = performance.now();
        expect(() => waiting.prepare("INSERT INTO orders VALUES (20000, 1, 500)").run()).toThrow(
          "database is locked",
        );
        waits.push(performance.now() - start);
      }
      customerDb.exec("COMMIT");
      expect(busy).toBe(ATTEMPTS);
      expect(attempts(orderDb)).toBe(0);
      waits.sort((a, b) => a - b);
      record(
        "sd_lock_shared",
        `attempts=${ATTEMPTS} busy=${busy} busy_after_commit=0 timeout50_median_wait_ms=${waits[2]!.toFixed(1)}`,
      );
    });

    it("lets orders commit when the order service has its own database file", () => {
      const customerDb = new DatabaseSync(join(dir, "customer.db"), { timeout: 0 });
      createCustomerService(customerDb).add(1, "a", "a@example.com", 1_000);
      const orderDb = new DatabaseSync(join(dir, "order.db"), { timeout: 0 });
      createOrderService(orderDb, { contact: () => undefined });
      customerDb.exec("BEGIN IMMEDIATE");
      customerDb.exec("UPDATE customers SET credit_limit = credit_limit + 100");
      const busy = attempts(orderDb);
      customerDb.exec("COMMIT");
      expect(busy).toBe(0);
      record("sd_lock_per_service", `attempts=${ATTEMPTS} busy=${busy}`);
    });
  });

  it.runIf(process.env.SD_RECORD)("records the SQLite version and data size", () => {
    const db = new DatabaseSync(":memory:");
    record("sqlite", String(db.prepare("SELECT sqlite_version() AS v").get()!.v));
    record("sd_data", `customers=${CUSTOMERS} orders=${ORDERS} cents_param=${PARAMS.cents}`);
  });
});

describe("shared-database customerApi.ts (database per service)", () => {
  function services() {
    const customers = createCustomerService(new DatabaseSync(":memory:"));
    const orders = createOrderService(new DatabaseSync(":memory:"), customers.api);
    for (let id = 1; id <= CUSTOMERS; id += 1)
      customers.add(id, `customer ${id}`, `c${id}@example.com`, ((id * 7_919) % 500) * 1_000);
    for (let id = 1; id <= ORDERS; id += 1)
      orders.place(id, ((id * 31) % CUSTOMERS) + 1, ((id * 977) % 900) * 100 + 500);
    return { customers, orders };
  }
  const answers = (orders: ReturnType<typeof services>["orders"]) => ({
    receipts: Array.from({ length: ORDERS }, (_, i) => orders.receipt(i + 1)),
    credit: Array.from({ length: CUSTOMERS }, (_, i) => orders.canSpend(i + 1, PARAMS.cents)),
  });

  it("answers the order service the same before and after both migrations", () => {
    const { customers, orders } = services();
    const start = answers(orders);
    customers.renameEmail();
    const renamed = answers(orders);
    customers.storeLimitAsDecimal();
    const decimal = answers(orders);
    expect(renamed).toEqual(start);
    expect(decimal).toEqual(start);
    expect(start.receipts[41]?.email).toBe("c103@example.com");
    const changed = [renamed, decimal].filter(
      (after) => JSON.stringify(after) !== JSON.stringify(start),
    ).length;
    record(
      "sd_per_service",
      `receipts=${ORDERS} credit_checks=${CUSTOMERS} migrations=2 order_service_failed=0 order_service_changed=${changed}`,
    );
  });
});
