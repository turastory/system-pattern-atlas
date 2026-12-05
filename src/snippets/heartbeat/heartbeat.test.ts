import { describe, expect, it } from "vitest";

import {
  erfc,
  PhiAccrualDetector,
  phiOf,
  replay,
  TimeoutDetector,
} from "@/snippets/heartbeat/heartbeat";

describe("TimeoutDetector", () => {
  it("trusts until the timeout passes without a heartbeat", () => {
    const detector = new TimeoutDetector(300);
    expect(detector.isAvailable(0)).toBe(true);
    detector.heartbeat(0);
    expect(detector.isAvailable(300)).toBe(true);
    expect(detector.isAvailable(301)).toBe(false);
    detector.heartbeat(400);
    expect(detector.isAvailable(500)).toBe(true);
    expect(() => new TimeoutDetector(0)).toThrow();
  });
});

describe("phi", () => {
  it("is -log10 of the normal tail, so 1, 2 and 3 are 10%, 1% and 0.1%", () => {
    expect(erfc(0)).toBeCloseTo(1, 6);
    expect(phiOf(110, 100, 10)).toBeCloseTo(0.7995, 3);
    expect(phiOf(100 + 1.2816 * 10, 100, 10)).toBeCloseTo(1, 2);
    expect(phiOf(100 + 2.3263 * 10, 100, 10)).toBeCloseTo(2, 2);
    expect(phiOf(100 + 3.0902 * 10, 100, 10)).toBeCloseTo(3, 2);
  });

  it("widens its tolerance on a jittery link and keeps it narrow on a steady one", () => {
    const options = { threshold: 8, windowSize: 100, minStdDeviationMs: 10 };
    const steady = new PhiAccrualDetector(options);
    const jittery = new PhiAccrualDetector(options);
    for (let i = 0; i <= 100; i += 1) {
      steady.heartbeat(i * 100);
      jittery.heartbeat(i * 100 + ([0, 60, -40, 30, -50][i % 5] ?? 0));
    }
    expect(steady.isAvailable(10_200)).toBe(false);
    expect(jittery.isAvailable(10_200)).toBe(true);
    expect(steady.phi(10_000)).toBeCloseTo(0, 6);
  });

  it("uses the floor on the standard deviation and drops old intervals", () => {
    const detector = new PhiAccrualDetector({ threshold: 8, windowSize: 2, minStdDeviationMs: 10 });
    expect(detector.phi(0)).toBe(0);
    [0, 500, 600, 700].forEach((at) => detector.heartbeat(at));
    expect(detector.stats()).toEqual({ mean: 100, std: 0 });
    expect(detector.phi(800)).toBeCloseTo(phiOf(100, 100, 10), 6);
  });
});

describe("replay", () => {
  it("counts gaps the detector suspected and finds when it suspects after the last heartbeat", () => {
    const arrivals = [0, 100, 200, 650, 750, 850];
    expect(replay(arrivals, new TimeoutDetector(300))).toEqual({
      suspicions: 1,
      suspectedAt: 1_151,
    });
    expect(replay([], new TimeoutDetector(300))).toEqual({ suspicions: 0, suspectedAt: null });
    expect(replay([0, 100], new TimeoutDetector(300), 100).suspectedAt).toBeNull();
  });
});
