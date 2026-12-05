import { describe, expect, it } from "vitest";

import {
  entriesOf,
  GOOD,
  RANGE_FIRST,
  run,
  stepMsOf,
  THUMBNAIL_SCENARIO,
  type Scenario,
} from "@/entities/pattern/catalog/composite-index-order/simulation";

const label = (scenario: Scenario) => {
  const trace = run(scenario);
  return trace.steps.map((step) => {
    if (step.kind === "sort") return `sort:${step.rows}`;
    const row = trace.entries[step.entry]!;
    const key = trace.index.map((column) => row[column]).join(",");
    return step.kind === "seek" ? `seek:${key}` : `${step.isMatch ? "hit" : "skip"}:${key}`;
  });
};

describe("composite index order simulation", () => {
  it("sorts entries by the index columns in order", () => {
    expect(
      entriesOf(GOOD)
        .slice(8, 12)
        .map((row) => `${row.customer_id}${row.status}${row.created_at}`),
    ).toEqual(["212", "213", "215", "218"]);
    expect(entriesOf(RANGE_FIRST)[8]).toEqual({ customer_id: 2, status: 2, created_at: 1 });
  });

  it("reads one contiguous run for a leftmost prefix", () => {
    expect(label("prefix")).toEqual([
      "seek:2,2,1",
      "hit:2,2,1",
      "hit:2,2,4",
      "hit:2,2,6",
      "hit:2,2,7",
    ]);
  });

  it("only filters on the column after a range", () => {
    expect(run("range-first")).toMatchObject({
      accessColumns: ["customer_id", "created_at"],
      filterColumns: ["status"],
      reads: 4,
      matches: 2,
    });
    expect(label("range-first")).toEqual([
      "seek:2,5,1",
      "skip:2,5,1",
      "hit:2,6,2",
      "hit:2,7,2",
      "skip:2,8,1",
    ]);
  });

  it("reads only matching entries with equality columns first", () => {
    expect(run("eq-first")).toMatchObject({ accessColumns: GOOD, reads: 2, matches: 2, seeks: 1 });
  });

  it("serves ORDER BY ... DESC LIMIT 2 backwards without a sort", () => {
    expect(label("order")).toEqual(["seek:2,2,7", "hit:2,2,7", "hit:2,2,6"]);
    expect(run("order").isSorted).toBe(false);
  });

  it("reads every entry without the leading column, and seeks per value with skip scan", () => {
    expect(run("full-scan")).toMatchObject({ seeks: 0, reads: 24, matches: 6 });
    expect(run("skip-scan")).toMatchObject({ seeks: 3, reads: 6, matches: 6 });
    expect(label("skip-scan").filter((step) => step.startsWith("seek"))).toEqual([
      "seek:1,2,5",
      "seek:2,2,6",
      "seek:3,2,5",
    ]);
  });

  it("keeps every scene loop within 9 s and the thumbnail on the longer run", () => {
    for (const scenario of [
      "prefix",
      "range-first",
      "eq-first",
      "order",
      "full-scan",
      "skip-scan",
    ] as const) {
      const trace = run(scenario);
      expect(trace.steps.length * stepMsOf(trace)).toBeLessThanOrEqual(6_000);
    }
    expect(THUMBNAIL_SCENARIO.steps).toBe(run("range-first").steps.length);
  });
});
