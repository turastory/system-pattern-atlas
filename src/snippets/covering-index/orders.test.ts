import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { checkPostgresPlan } from "@/snippets/covering-index/coveringCheck";
import sql from "@/snippets/covering-index/orders.sql?raw";

/**
 * orders.sql ran as written on postgres:17.12 in Docker, with 200,000 rows loaded after the
 * CREATE TABLE (research/verify/covering-index/run.sh, case "snippet").
 */
const statements = sql
  .split("\n")
  .filter((line) => !line.trim().startsWith("--"))
  .join("\n")
  .split(";")
  .map((statement) => statement.replace(/\s+/g, " ").trim())
  .filter(Boolean);

function recordedPlan() {
  return readFileSync(resolve(process.cwd(), "evidence/verify/covering-index/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t"))
    .find((cells) => cells[0] === "snippet" && cells[6] === "explain")?.[8];
}

describe("orders.sql", () => {
  it("creates the table, the INCLUDE index, vacuums, then explains the query", () => {
    expect(statements.map((statement) => statement.split(" (")[0])).toEqual([
      "CREATE TABLE orders",
      "CREATE INDEX orders_customer_amount ON orders",
      "VACUUM orders",
      "EXPLAIN",
    ]);
    expect(statements[1]).toBe(
      "CREATE INDEX orders_customer_amount ON orders (customer_id) INCLUDE (amount)",
    );
    expect(statements[3]).toMatch(/SELECT customer_id, amount FROM orders WHERE customer_id = 42$/);
  });

  it("ran as an Index Only Scan with Heap Fetches: 0", () => {
    const plan = recordedPlan() ?? "";
    expect(plan).toMatch(/^Index Only Scan using orders_customer_amount on orders/);
    expect(checkPostgresPlan(plan)).toMatchObject({ isCovered: true, heapFetches: 0 });
  });
});
