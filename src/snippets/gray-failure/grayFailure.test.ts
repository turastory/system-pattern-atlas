import { describe, expect, it } from "vitest";

import { ActiveHealthCheck, OutlierDetector } from "@/snippets/gray-failure/grayFailure";

describe("ActiveHealthCheck", () => {
  it("leaves after 3 failed probes and returns after 2 good ones", () => {
    const check = new ActiveHealthCheck(3, 2);
    check.record(false);
    check.record(false);
    expect(check.healthy).toBe(true);
    check.record(false);
    expect(check.healthy).toBe(false);
    check.record(true);
    expect(check.healthy).toBe(false);
    check.record(true);
    expect(check.healthy).toBe(true);
  });
});

describe("OutlierDetector", () => {
  const config = { consecutive5xx: 3, baseEjectionTimeMs: 30_000, maxEjectionPercent: 50 };

  it("ejects after 3 server errors in a row, and a success resets the count", () => {
    const detector = new OutlierDetector(["a", "b", "c"], config);
    detector.record("b", 503, 0);
    detector.record("b", 503, 1);
    detector.record("b", 200, 2);
    detector.record("b", 503, 3);
    detector.record("b", 503, 4);
    expect(detector.isEjected("b", 4)).toBe(false);
    expect(detector.record("b", 503, 5)).toBe(true);
    expect(detector.isEjected("b", 5)).toBe(true);
    expect(detector.isEjected("b", 30_005)).toBe(false);
  });

  it("ejects longer each time and keeps the share of ejected hosts under the cap", () => {
    const detector = new OutlierDetector(["a", "b", "c"], config);
    for (let i = 0; i < 3; i += 1) detector.record("b", 503, 0);
    for (let i = 0; i < 3; i += 1) detector.record("b", 503, 40_000);
    expect(detector.isEjected("b", 40_000 + 59_999)).toBe(true);
    for (let i = 0; i < 3; i += 1) detector.record("a", 503, 40_001);
    expect(detector.isEjected("a", 40_001)).toBe(false);
  });

  it("ignores client errors", () => {
    const detector = new OutlierDetector(["a"], { ...config, maxEjectionPercent: 100 });
    for (let i = 0; i < 5; i += 1) detector.record("a", 404, i);
    expect(detector.isEjected("a", 5)).toBe(false);
  });
});

describe("OutlierDetector with Envoy's default cap", () => {
  it("ejects no host of three, because one is already 33%", () => {
    const detector = new OutlierDetector(["a", "b", "c"], {
      consecutive5xx: 3,
      baseEjectionTimeMs: 30_000,
      maxEjectionPercent: 10,
    });
    for (let i = 0; i < 3; i += 1) detector.record("b", 503, i);
    expect(detector.isEjected("b", 3)).toBe(false);
  });
});
