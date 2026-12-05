import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import sql from "@/snippets/composite-index-order/orders.sql?raw";

/**
 * orders.sql ran as written on mysql:8.4.13 in Docker, with 1,000,000 rows loaded after the
 * CREATE TABLE (research/verify/composite-index-order/run.sh, case "snippet").
 */
const statements = sql
  .split("\n")
  .filter((line) => !line.trim().startsWith("--"))
  .join("\n")
  .split(";")
  .map((statement) => statement.replace(/\s+/g, " ").trim())
  .filter(Boolean);

function recordedExplain() {
  return readFileSync(
    resolve(process.cwd(), "evidence/verify/composite-index-order/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"))
    .find((cells) => cells[0] === "snippet" && cells[6] === "explain")?.[8];
}

/** MySQL 8.4 storage sizes: INT 4, TINYINT 1, DATETIME 5 bytes (no fractional seconds). */
const KEY_BYTES = { customer_id: 4, status: 1, created_at: 5 } as const;

describe("orders.sql", () => {
  it("creates the table, the index with equality columns first, then explains the query", () => {
    expect(statements.map((statement) => statement.split(" (")[0])).toEqual([
      "CREATE TABLE orders",
      "CREATE INDEX orders_customer_status_created ON orders",
      "EXPLAIN SELECT * FROM orders WHERE customer_id = 42 AND status = 2 AND created_at >= '2026-10-01 00:00:00' ORDER BY created_at DESC LIMIT 10",
    ]);
    expect(statements[1]).toBe(
      "CREATE INDEX orders_customer_status_created ON orders (customer_id, status, created_at)",
    );
  });

  it("ran as a range scan over all three columns without a filesort", () => {
    const explain = recordedExplain() ?? "";
    const keyLen = Number(/key_len=(\d+)/.exec(explain)?.[1]);
    expect(explain).toMatch(/^type=range key=orders_customer_status_created /);
    expect(keyLen).toBe(KEY_BYTES.customer_id + KEY_BYTES.status + KEY_BYTES.created_at);
    expect(explain).not.toContain("Using filesort");
    expect(explain).toContain("Backward index scan");
  });
});
