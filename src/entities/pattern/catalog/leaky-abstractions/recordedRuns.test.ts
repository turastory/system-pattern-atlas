import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/leaky-abstractions/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/leaky-abstractions/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const [key, ...rest] = line.split("\t");
      return [key!, rest.join("\t")] as const;
    }),
);
const value = (key: string): string => {
  const row = rows.get(key);
  if (row === undefined) throw new Error(`no row ${key}`);
  return row;
};
/** "a=1 b=x" by name, as strings. */
const fields = (key: string): Record<string, string> =>
  Object.fromEntries(
    value(key)
      .split(/ (?=[a-z_]+=)/)
      .map((pair) => {
        const at = pair.indexOf("=");
        return [pair.slice(0, at), pair.slice(at + 1)];
      }),
  );

describe("leaky-abstractions recorded runs match results.tsv", () => {
  it("records the date, versions, machine and checks", () => {
    expect(value("date")).toBe(RECORDED.date);
    expect(value("go")).toBe(RECORDED.go);
    expect(value("node")).toBe(RECORDED.node);
    expect(value("cpu")).toBe(RECORDED.cpu);
    expect(Number(value("load_before").split(" ")[0])).toBe(RECORDED.loadBefore);
    expect(Number(value("load_after").split(" ")[0])).toBe(RECORDED.loadAfter);
    expect(value("lab_deterministic")).toBe("count=10 cpu=1,2,4 PASS");
    expect(value("snippet_go_test")).toBe("count=10 cpu=1,2,4 PASS");
    expect(value("sqlite_plan_test")).toBe("PASS");
  });

  it.each(RECORDED.sums.map((sum) => [sum.n, sum] as const))("copies the n=%i sums", (n, sum) => {
    const got = fields(`sum_n${n}`);
    expect(Number(got.mib)).toBe(sum.mib);
    expect(Number(got.samples)).toBe(RECORDED.samples);
    expect(Number(got.rows_us)).toBe(sum.rowsUs);
    expect(Number(got.columns_us)).toBe(sum.columnsUs);
    expect(Number(got.ratio)).toBe(sum.ratio);
    expect(got.same_sum).toBe("true");
  });

  it("copies the SQLite plans and times", () => {
    expect(value("sqlite")).toBe(RECORDED.sqlite);
    expect(value("sql_rows")).toBe(`rows=${RECORDED.sql.rows} customers=${RECORDED.sql.customers}`);
    for (const [key, recorded] of [
      ["sql_by_customer", RECORDED.sql.byCustomer],
      ["sql_by_customer_plus", RECORDED.sql.byCustomerPlus],
    ] as const) {
      const got = fields(key);
      expect(got.plan).toBe(recorded.plan);
      expect(Number(got.median_ms)).toBe(recorded.medianMs);
    }
  });
});
