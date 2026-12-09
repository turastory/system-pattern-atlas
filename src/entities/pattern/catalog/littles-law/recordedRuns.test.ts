import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/littles-law/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/littles-law/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
);
const fields = (key: string): Record<string, number> =>
  Object.fromEntries(
    (meta[key] ?? "").split(" ").map((pair) => {
      const eq = pair.indexOf("=");
      return [pair.slice(0, eq), Number(pair.slice(eq + 1))];
    }),
  );

describe("littles-law recorded runs match results.tsv", () => {
  it("records the date, versions and checks", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.promtool).toContain(`version ${RECORDED.promtool}`);
    expect(meta.lab_record).toBe("PASS");
    expect(meta.lab_tests).toBe("count=10 cpu=1,2,4 PASS");
    expect(meta.snippet_go_test).toBe("count=10 cpu=1,2,4 PASS");
    expect(meta.promtool_check).toBe("SUCCESS: 5 rules found");
    expect(meta.promtool_test).toBe("SUCCESS");
  });

  it("copies every run", () => {
    for (const [id, run] of Object.entries(RECORDED.runs)) {
      const row = fields(`ll_${id}`);
      expect(row, id).toMatchObject({
        rate: run.rate,
        workers: run.workers,
        service_ms: RECORDED.serviceMs,
        duration_s: RECORDED.durationS,
        arrivals: run.arrivals,
        completed: run.completed,
        lambda: run.lambda,
        throughput: run.throughput,
        L: run.l,
        L_sampled: run.lSampled,
        W_ms: run.wMs,
        lambdaW: run.lambdaW,
        err_pct: run.errPct,
        sampled_err_pct: run.sampledErrPct,
        W_all_ms: run.wAllMs,
        lambdaW_all: run.lambdaWAll,
        p50_ms: run.p50Ms,
        p99_ms: run.p99Ms,
        W_first_ms: run.wFirstMs,
        W_second_ms: run.wSecondMs,
        in_flight_end: run.inFlightEnd,
        service_measured_ms: run.serviceMs,
        errors: 0,
      });
    }
  });

  it("agrees with L = λW within 1.2% wherever the meter's own numbers are used", () => {
    for (const run of Object.values(RECORDED.runs))
      expect(Math.abs(run.lambdaW - run.l) / run.l).toBeLessThan(0.012);
  });
});
