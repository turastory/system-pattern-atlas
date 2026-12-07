import { describe, expect, it } from "vitest";

import {
  DEFINITIONS,
  DEPLOY_CAUSED,
  EXAMPLE,
  INCIDENTS,
  LONG,
  POPULATION,
  QUARTERS,
  quarter,
  RESAMPLE,
  SQL,
  WITHOUT_LONG,
} from "@/entities/pattern/catalog/mttr/simulation";

describe("mttr model results", () => {
  it("generated two years of incidents with one planted long one", () => {
    expect(INCIDENTS).toBe(129);
    expect(QUARTERS).toHaveLength(8);
    expect(QUARTERS.reduce((sum, q) => sum + q.summary.n, 0)).toBe(INCIDENTS);
    expect(DEFINITIONS.failed_deployment_recovery.n).toBe(DEPLOY_CAUSED);
    expect(LONG.recoveryMin).toBe(3640);
    expect(quarter(LONG.quarter).values).toContain(LONG.recoveryMin);
  });

  it("orders the example incident's timestamps", () => {
    const stamps = [
      EXAMPLE.detected,
      EXAMPLE.acknowledged,
      EXAMPLE.mitigated,
      EXAMPLE.recovered,
      EXAMPLE.resolved,
    ];
    expect([...stamps].sort((a, b) => a - b)).toEqual(stamps);
  });

  it("moved the planted quarter's mean, not its median", () => {
    const q = quarter(LONG.quarter).summary;
    expect(q.mean).toBeGreaterThan(WITHOUT_LONG.mean * 3);
    expect(Math.abs(q.median - WITHOUT_LONG.median)).toBeLessThan(1);
  });

  it("gives different numbers for each definition of R", () => {
    const { repair, respond, recovery, resolve } = DEFINITIONS;
    expect(repair.mean).toBeLessThan(respond.mean);
    expect(respond.mean).toBeLessThan(recovery.mean);
    expect(resolve.mean).toBeGreaterThan(recovery.mean * 20);
  });

  it("narrows the interval only slowly with more incidents", () => {
    const widths = RESAMPLE.mean.map((r) => r.highPct - r.lowPct);
    for (let i = 1; i < widths.length; i += 1) expect(widths[i]).toBeLessThan(widths[i - 1]!);
    expect(RESAMPLE.mean[0]!.shareWorse).toBeGreaterThan(0.3);
    expect(RESAMPLE.mean.at(-1)!.shareWorse).toBeLessThan(0.1);
    expect(POPULATION.mean).toBeGreaterThan(POPULATION.median);
  });

  it("matched PostgreSQL on every summary", () => {
    expect(SQL.matched).toBe("16/16");
    expect(SQL.version).toMatch(/^17\./);
  });
});
