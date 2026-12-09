import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  type K,
  RECORDED,
  type ShapeName,
} from "@/entities/pattern/catalog/synchronous-chain/recordedRuns";
import { replay } from "@/entities/pattern/catalog/synchronous-chain/simulation";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/synchronous-chain/results.tsv"), "utf8")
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
/** "a=1 b=2" as numbers by name. */
const fields = (key: string): Record<string, number> =>
  Object.fromEntries(
    value(key)
      .split(" ")
      .map((pair) => pair.split("="))
      .map(([name, number]) => [name!, Number(number)]),
  );

const SHAPES = Object.keys(RECORDED.runs) as ShapeName[];
const RUNS = SHAPES.flatMap((shape) => RECORDED.ks.map((k) => [shape, k] as const));
const two = (ms: number) => Number(ms.toFixed(2));

describe("synchronous-chain recorded runs match results.tsv", () => {
  it("records the date, versions, checks and configuration", () => {
    expect(value("date")).toBe(RECORDED.date);
    expect(value("go")).toBe(RECORDED.go);
    expect(value("promtool")).toContain(`version ${RECORDED.promtool}`);
    expect(value("lab_test")).toBe("PASS");
    expect(value("lab_same_on_cpu4")).toBe("true");
    expect(value("lab_deterministic")).toBe("count=10 cpu=1,2,4 PASS");
    expect(value("snippet_go_test")).toBe("count=10 cpu=1,2,4 PASS");
    const config = fields("config");
    const s = RECORDED.service;
    expect(config).toEqual({
      requests: RECORDED.requests,
      seed: RECORDED.seed,
      availability: s.availability,
      base_ms: s.baseMs,
      jitter_ms: s.jitterMs,
      slow_rate: s.slowRate,
      slow_ms: s.slowMs,
      retry_delay_ms: RECORDED.retryDelayMs,
    });
    for (const k of RECORDED.ks) {
      expect(fields(`expected_${k}`).availability_pow_k).toBe(RECORDED.expected[k]);
      expect(Number((s.availability ** k).toFixed(6))).toBe(RECORDED.expected[k]);
    }
  });

  it.each(RUNS)("copies run %s with k=%i", (shape, k: K) => {
    const got = fields(`run_${shape}_${k}`);
    const run = RECORDED.runs[shape][k];
    const lag = "lagP50Ms" in run ? run : { lagP50Ms: 0, lagP99Ms: 0, retried: 0, maxLagMs: 0 };
    expect(got).toEqual({
      requests: RECORDED.requests,
      ok: run.ok,
      p50_ms: run.p50Ms,
      p99_ms: run.p99Ms,
      lag_p50_ms: lag.lagP50Ms,
      lag_p99_ms: lag.lagP99Ms,
      retried: lag.retried,
      max_lag_ms: lag.maxLagMs,
    });
  });

  it.each(RUNS)("replays run %s with k=%i with the TypeScript snippet", (shape, k: K) => {
    const r = replay(shape, k);
    const run = RECORDED.runs[shape][k];
    expect([r.ok, two(r.p50Ms), two(r.p99Ms)]).toEqual([run.ok, run.p50Ms, run.p99Ms]);
    if ("lagP50Ms" in run)
      expect([two(r.lagP50Ms), two(r.lagP99Ms), r.retried, two(r.maxLagMs)]).toEqual([
        run.lagP50Ms,
        run.lagP99Ms,
        run.retried,
        run.maxLagMs,
      ]);
  });

  it("records that promtool checked and tested prometheus-rules.yml", () => {
    expect(value("promtool_check")).toBe("SUCCESS: 3 rules found");
    expect(value("promtool_test")).toBe("SUCCESS");
  });
});
