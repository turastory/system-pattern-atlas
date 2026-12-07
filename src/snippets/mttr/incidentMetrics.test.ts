import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  byQuarter,
  durations,
  type Incident,
  mean,
  percentile,
  resampleDifference,
  seeded,
  summarize,
} from "@/snippets/mttr/incidentMetrics";

const T0 = Date.UTC(2025, 6, 1, 9);
const MIN = 60_000;
const incident = (
  cause: Incident["cause"],
  [detected, acknowledged, mitigated, recovered, resolved]: readonly number[],
  start = T0,
): Incident => ({
  id: "x",
  cause,
  start,
  detected: start + detected! * MIN,
  acknowledged: start + acknowledged! * MIN,
  mitigated: start + mitigated! * MIN,
  recovered: start + recovered! * MIN,
  resolved: start + resolved! * MIN,
});

describe("incidentMetrics", () => {
  it("spans different timestamps for each definition", () => {
    const log = [incident("deploy", [5, 8, 40, 60, 3000])];
    expect(durations(log, "ttd")).toEqual([5]);
    expect(durations(log, "tta")).toEqual([3]);
    expect(durations(log, "ttm")).toEqual([40]);
    expect(durations(log, "recovery")).toEqual([60]);
    expect(durations(log, "repair")).toEqual([52]);
    expect(durations(log, "respond")).toEqual([55]);
    expect(durations(log, "resolve")).toEqual([3000]);
    expect(durations([...log, incident("other", [1, 2, 3, 4, 5])], "recovery", "deploy")).toEqual([
      60,
    ]);
  });

  it("interpolates percentiles like percentile_cont", () => {
    expect(percentile([10, 1, 3, 2, 4], 0.9)).toBeCloseTo(7.6);
    expect(percentile([10, 1, 3, 2, 4], 0.5)).toBe(3);
    expect(percentile([], 0.5)).toBeNaN();
  });

  it("lets one long incident move the mean far more than the median", () => {
    const short = [20, 30, 40, 50, 60].map((m) => incident("other", [1, 2, m, m, m + 100]));
    const before = summarize(durations(short, "recovery"));
    const after = summarize(
      durations([...short, incident("other", [1, 2, 3600, 3600, 3700])], "recovery"),
    );
    expect(before).toMatchObject({ mean: 40, median: 40 });
    expect(after.mean).toBeCloseTo(633.33, 2);
    expect(after.median).toBe(45);
  });

  it("groups by calendar quarter in UTC", () => {
    const log = [
      incident("other", [1, 2, 3, 4, 5], Date.UTC(2025, 2, 31, 23, 59)),
      incident("other", [1, 2, 3, 6, 7], Date.UTC(2025, 3, 1)),
    ];
    expect(byQuarter(log, "recovery").map((q) => [q.quarter, q.summary.mean])).toEqual([
      ["2025-Q1", 4],
      ["2025-Q2", 6],
    ]);
  });

  it("sees no change half the time when nothing changed", () => {
    const random = seeded(1);
    const population = Array.from({ length: 5000 }, () => Math.exp(4 + 1.2 * (random() - 0.5)));
    const same = resampleDifference(population, 60, 2000, seeded(2));
    expect(same.shareWorse).toBeGreaterThan(0.45);
    expect(same.shareWorse).toBeLessThan(0.55);
    expect(same.low).toBeLessThan(0);
    expect(same.high).toBeGreaterThan(0);
    const better = resampleDifference(population, 60, 2000, seeded(2), { improvement: 0.5 });
    expect(better.shareWorse).toBeLessThan(same.shareWorse);
    expect(mean([1, 2, 3])).toBe(2);
  });

  it("gives the recorded numbers again from the recorded log", () => {
    const csv = readFileSync(resolve(process.cwd(), "evidence/verify/mttr/incidents.csv"), "utf8");
    const [, ...lines] = csv.trim().split("\n");
    const log: Incident[] = lines.map((line) => {
      const [id, cause, ...stamps] = line.split(",");
      const [start, detected, acknowledged, mitigated, recovered, resolved] = stamps.map((s) =>
        Date.parse(s),
      );
      return {
        id: id!,
        cause: cause as Incident["cause"],
        start: start!,
        detected: detected!,
        acknowledged: acknowledged!,
        mitigated: mitigated!,
        recovered: recovered!,
        resolved: resolved!,
      };
    });
    const rows = readFileSync(resolve(process.cwd(), "evidence/verify/mttr/results.tsv"), "utf8")
      .trim()
      .split("\n")
      .map((line) => line.split("\t"));
    const recorded = rows.find(
      (cells) => cells[0] === "mttr/definitions" && cells[5] === "recovery",
    )?.[7];
    const s = summarize(durations(log, "recovery"));
    expect(recorded).toBe(
      `n=${s.n} mean=${+s.mean.toFixed(3)} median=${+s.median.toFixed(3)} p90=${+s.p90.toFixed(3)} max=${+s.max.toFixed(3)}`,
    );
  });
});
