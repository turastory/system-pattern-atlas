import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/chatty-io/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/chatty-io/results.tsv"), "utf8")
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
      .split(" ")
      .map((pair) => {
        const at = pair.indexOf("=");
        return [pair.slice(0, at), pair.slice(at + 1)];
      }),
  );

describe("chatty-io recorded runs match results.tsv", () => {
  it("records the date, versions, machine and checks", () => {
    expect(value("date")).toBe(RECORDED.date);
    expect(value("go")).toBe(RECORDED.go);
    expect(value("node")).toBe(RECORDED.node);
    expect(value("cpu")).toBe(RECORDED.cpu);
    expect(Number(value("load_before").split(" ")[0])).toBe(RECORDED.loadBefore);
    expect(Number(value("load_after").split(" ")[0])).toBe(RECORDED.loadAfter);
    expect(value("snippet_go_test")).toBe("count=10 cpu=1,2,4 PASS");
    expect(value("sqlite_test")).toBe("PASS");
    expect(value("bench")).toBe(
      `reps=${RECORDED.samples} benchtime=20x one_process_per_rep users=${RECORDED.users}`,
    );
  });

  it.each([
    ["0s", RECORDED.http.noDelay],
    ["1ms", RECORDED.http.delay1ms],
  ] as const)("copies the HTTP runs with delay %s", (delay, runs) => {
    for (const [key, run] of [
      ["one-by-one", runs.oneByOne],
      ["concurrent-10", runs.concurrent10],
      ["batched", runs.batched],
    ] as const) {
      const got = fields(`http_${delay}_${key}`);
      expect(Number(got.median_ms), key).toBe(run.medianMs);
      expect(Number(got.requests_per_op), key).toBe(run.requests);
      expect(got.samples_ms!.split(",")).toHaveLength(RECORDED.samples);
    }
  });

  it("copies the SQLite runs", () => {
    expect(value("sqlite")).toBe(RECORDED.sqlite);
    expect(value("sql_rows")).toBe(`users=${RECORDED.sql.rows}`);
    for (const [n, run] of [
      [100, RECORDED.sql.n100],
      [1000, RECORDED.sql.n1000],
    ] as const) {
      const one = fields(`sql_one_by_one_n${n}`);
      const together = fields(`sql_together_n${n}`);
      expect(Number(one.statements)).toBe(n);
      expect(Number(together.statements)).toBe(1);
      expect(Number(one.median_ms)).toBe(run.oneByOneMs);
      expect(Number(together.median_ms)).toBe(run.togetherMs);
    }
  });
});
