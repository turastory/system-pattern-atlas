import { describe, expect, it } from "vitest";

import { ENVOY_DEFAULTS, OutlierDetector } from "@/snippets/outlier-detection/outlierDetector";

const HOSTS = ["a", "b", "c", "d", "e"];
const fail = (d: OutlierDetector, host: string, n: number, at: number) => {
  for (let i = 0; i < n; i++) d.record(host, 503, at);
};

describe("OutlierDetector (Envoy v1.36 rules)", () => {
  it("ejects at consecutive_5xx errors in a row and resets on a success", () => {
    const d = new OutlierDetector(HOSTS, { maxEjectionPercent: 20 });
    fail(d, "b", 4, 0);
    d.record("b", 200, 0);
    fail(d, "b", 4, 0);
    expect(d.isEjected("b")).toBe(false);
    d.record("b", 503, 0);
    expect(d.isEjected("b")).toBe(true);
    expect(d.available()).toEqual(["a", "c", "d", "e"]);
  });

  it("ejects nobody in five hosts with the default max_ejection_percent of 10", () => {
    const d = new OutlierDetector(HOSTS);
    expect(ENVOY_DEFAULTS.maxEjectionPercent).toBe(10);
    fail(d, "b", 20, 0);
    expect(d.events).toEqual([]);
  });

  it("caps ejections when every host fails", () => {
    const d = new OutlierDetector(HOSTS, { maxEjectionPercent: 20 });
    for (const host of HOSTS) fail(d, host, 5, 0);
    expect(d.available()).toHaveLength(4);
  });

  it("keeps a host out for base_ejection_time times its ejections, checked on the sweep", () => {
    const d = new OutlierDetector(HOSTS, {
      intervalMs: 1_000,
      baseEjectionTimeMs: 2_000,
      maxEjectionPercent: 20,
    });
    fail(d, "b", 5, 400);
    d.sweep(2_000);
    expect(d.isEjected("b")).toBe(true);
    d.sweep(3_000);
    expect(d.isEjected("b")).toBe(false);
    fail(d, "b", 5, 3_400);
    d.sweep(7_000);
    expect(d.isEjected("b")).toBe(true);
    d.sweep(8_000);
    expect(d.isEjected("b")).toBe(false);
  });

  it("lowers the multiplier for a host that stays in", () => {
    const d = new OutlierDetector(HOSTS, {
      intervalMs: 1_000,
      baseEjectionTimeMs: 2_000,
      maxEjectionPercent: 20,
    });
    fail(d, "b", 5, 0);
    d.sweep(2_000);
    for (let at = 3_000; at <= 6_000; at += 1_000) d.sweep(at);
    fail(d, "b", 5, 6_500);
    d.sweep(8_000);
    expect(d.isEjected("b")).toBe(true);
    d.sweep(9_000);
    expect(d.isEjected("b")).toBe(false);
  });

  it("ejects by failure percentage on the sweep when enforced", () => {
    const options = {
      maxEjectionPercent: 20,
      failurePercentageThreshold: 20,
      failurePercentageRequestVolume: 8,
    };
    const run = (enforcing: number) => {
      const d = new OutlierDetector(HOSTS, { ...options, enforcingFailurePercentage: enforcing });
      for (const host of HOSTS)
        for (let i = 1; i <= 10; i++) d.record(host, host === "b" && i % 3 === 1 ? 503 : 200, 0);
      d.sweep(1_000);
      return d.isEjected("b");
    };
    expect(run(0)).toBe(false);
    expect(run(100)).toBe(true);
  });

  it("unejects on a passing health check unless told not to", () => {
    for (const uneject of [true, false]) {
      const d = new OutlierDetector(HOSTS, {
        maxEjectionPercent: 20,
        successfulActiveHealthCheckUnejectHost: uneject,
      });
      fail(d, "b", 5, 0);
      d.healthCheckPassed("b", 100);
      expect(d.isEjected("b")).toBe(!uneject);
    }
  });
});
