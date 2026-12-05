import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { planIndexScan } from "@/snippets/composite-index-order/indexPlan";

/** Runs recorded on mysql:8.4.13, postgres:17.12 and postgres:18 (research/verify/composite-index-order). */
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/composite-index-order/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));

function recorded(kase: string, db: string, key: string): string {
  const value = rows.find((cells) => cells[0] === kase && cells[2] === db && cells[6] === key)?.[8];
  if (value === undefined) throw new Error(`no recorded ${kase}/${db}/${key}`);
  return value;
}

/** Index entries MySQL read (Handler_read_next or _prev) and rows it returned. */
function mysqlReads(key: string) {
  const { rows: returned, handlers } = JSON.parse(recorded("mysql-order", "mysql", key)) as {
    rows: number;
    handlers: Record<string, number>;
  };
  return {
    returned,
    read: (handlers.Handler_read_next ?? 0) + (handlers.Handler_read_prev ?? 0),
  };
}

const GOOD = ["customer_id", "status", "created_at"];
const RANGE_FIRST = ["customer_id", "created_at", "status"];

describe("planIndexScan", () => {
  it("bounds the range by every column when equalities come before the range", () => {
    const plan = planIndexScan(GOOD, { customer_id: "eq", status: "eq", created_at: "range" });
    expect(plan).toMatchObject({ accessColumns: GOOD, filterColumns: [] });
    // Recorded: every entry MySQL read was returned.
    expect(mysqlReads("c-s-d-reads-covered")).toEqual({ read: 214, returned: 214 });
  });

  it("only filters on the column after a range", () => {
    const where = { customer_id: "eq", status: "eq", created_at: "range" } as const;
    expect(planIndexScan(RANGE_FIRST, where)).toMatchObject({
      accessColumns: ["customer_id", "created_at"],
      filterColumns: ["status"],
    });
    expect(mysqlReads("forced-orders_customer_created_status-reads")).toEqual({
      read: 1_069,
      returned: 214,
    });
    // A range on the middle column of the good index does the same to created_at.
    expect(
      planIndexScan(GOOD, { customer_id: "eq", status: "range", created_at: "range" }),
    ).toMatchObject({ accessColumns: ["customer_id", "status"], filterColumns: ["created_at"] });
    expect(mysqlReads("c-srange-d-reads-covered")).toEqual({ read: 3_214, returned: 856 });
  });

  it("flags a missing leading column", () => {
    const plan = planIndexScan(GOOD, { status: "eq", created_at: "range" });
    expect(plan).toMatchObject({ accessColumns: [], isLeadingColumnMissing: true });
    expect(plan.filterColumns).toEqual(["status", "created_at"]);
    expect(recorded("mysql-order", "mysql", "s-d-explain-star")).toMatch(/^type=ALL /);
  });

  it("avoids the sort only when ORDER BY follows the fixed leading columns", () => {
    const sortAvoided = (where: Record<string, "eq" | "in" | "range">, orderBy: string[]) =>
      planIndexScan(GOOD, where, orderBy).isSortAvoided;
    const filesort = (key: string) =>
      recorded("mysql-order", "mysql", key).includes("Using filesort");
    const sortNode = (key: string) => recorded("pg-order", "postgresql-17", key).includes("Sort (");

    const cases = [
      ["eq-eq-order", { customer_id: "eq", status: "eq" }, ["created_at"]],
      ["eq-gap-order", { customer_id: "eq" }, ["created_at"]],
      ["eq-full-order", { customer_id: "eq" }, ["status", "created_at"]],
      ["eq-in-order", { customer_id: "eq", status: "in" }, ["created_at"]],
    ] as const;
    for (const [key, where, orderBy] of cases) {
      const avoided = sortAvoided(where, [...orderBy]);
      expect(filesort(`${key}-explain`), key).toBe(!avoided);
      expect(sortNode(`${key}-plan`), key).toBe(!avoided);
    }
    expect(cases.map(([key, where, orderBy]) => [key, sortAvoided(where, [...orderBy])])).toEqual([
      ["eq-eq-order", true],
      ["eq-gap-order", false],
      ["eq-full-order", true],
      ["eq-in-order", false],
    ]);
  });

  it("sorts on a range column it bounds, as the MySQL manual's example does", () => {
    expect(
      planIndexScan(["key_part1", "key_part2"], { key_part1: "eq", key_part2: "range" }, [
        "key_part2",
      ]).isSortAvoided,
    ).toBe(true);
  });

  it("treats conditions on columns outside the index as filters", () => {
    expect(planIndexScan(GOOD, { customer_id: "eq", amount: "range" }).filterColumns).toEqual([
      "amount",
    ]);
  });
});
