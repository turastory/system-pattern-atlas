import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import sql from "@/snippets/clustered-index/orders.sql?raw";

/**
 * orders.sql ran as written on mysql:8.4.13 in Docker (research/verify/clustered-index/run.sh,
 * case "secondary"); the EXPLAIN results below are from that run.
 */
const statements = sql
  .split("\n")
  .filter((line) => !line.trim().startsWith("--"))
  .join("\n")
  .split(";")
  .map((statement) => statement.replace(/\s+/g, " ").trim())
  .filter(Boolean);

function recorded(key: string) {
  const rows = readFileSync(
    resolve(process.cwd(), "evidence/verify/clustered-index/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return rows.find((cells) => cells[0] === "secondary" && cells[6] === key)?.[8];
}

describe("orders.sql", () => {
  it("creates an InnoDB table with a short primary key and one secondary index, then two queries", () => {
    expect(statements).toHaveLength(3);
    expect(statements[0]).toMatch(
      /^CREATE TABLE orders .* PRIMARY KEY \(id\), KEY orders_customer \(customer_id\) \) ENGINE = InnoDB$/,
    );
    expect(statements[1]).toBe("SELECT id FROM orders WHERE customer_id = 42");
    expect(statements[2]).toBe("SELECT amount FROM orders WHERE customer_id = 42");
  });

  it("answered the id query from the secondary index and looked the amount query up by id", () => {
    expect(recorded("id-only-explain")).toBe("type=ref key=orders_customer Extra=Using index");
    expect(recorded("id-only-analyze")).toMatch(
      /^-> Covering index lookup on orders using orders_customer/,
    );
    expect(recorded("amount-explain")).toBe("type=ref key=orders_customer Extra=");
    expect(recorded("amount-analyze")).toMatch(/^-> Index lookup on orders using orders_customer/);
  });
});
