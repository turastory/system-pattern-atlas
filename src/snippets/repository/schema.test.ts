import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { describe, expect, it } from "vitest";

import schema from "@/snippets/repository/schema.sql?raw";

/*
 * The page's schema.sql, applied to SQLite with node:sqlite. research/verify/repository/run.sh
 * applies the same file with lab/tools/applySchema.ts and records the result in results.tsv.
 */
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/repository/results.tsv"),
  "utf8",
);

function open() {
  const db = new DatabaseSync(":memory:");
  db.exec(schema);
  return db;
}

const column = (db: DatabaseSync, table: string) =>
  (db.prepare(`SELECT name FROM pragma_table_info('${table}')`).all() as { name: string }[]).map(
    (row) => row.name,
  );

describe("repository schema.sql", () => {
  it("creates the tables the SQL repositories read", () => {
    const db = open();
    expect(column(db, "customers")).toEqual(["id", "name", "email", "tier"]);
    expect(column(db, "orders")).toEqual(["id", "customer_id", "created_at", "total_cents"]);
  });

  it("serves recentWithCustomer from the created_at index", () => {
    const plan = (
      open()
        .prepare(
          `EXPLAIN QUERY PLAN SELECT o.id FROM orders o JOIN customers c ON c.id = o.customer_id
           ORDER BY o.created_at DESC LIMIT 50`,
        )
        .all() as { detail: string }[]
    ).map((row) => row.detail);
    expect(plan.join(" | ")).toContain("USING INDEX orders_created_at");
    expect(plan.join(" | ")).not.toContain("TEMP B-TREE");
  });

  it("keeps email unique and takes the rename migration", () => {
    const db = open();
    db.exec("INSERT INTO customers (name, email) VALUES ('Ann', 'ann@example.com')");
    expect(() =>
      db.exec("INSERT INTO customers (name, email) VALUES ('Bo', 'ann@example.com')"),
    ).toThrow(/UNIQUE/);
    db.exec("ALTER TABLE customers RENAME COLUMN email TO email_address");
    expect(column(db, "customers")).toContain("email_address");
  });

  it("matches the recorded run", () => {
    expect(results).toContain(
      "schema_apply\ttables=customers,orders indexes=orders_created_at plan=SCAN_o_USING_INDEX_orders_created_at",
    );
    expect(results).toContain("rename_columns=id,name,email_address,tier");
  });
});
