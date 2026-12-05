import { describe, expect, it } from "vitest";

import {
  activeDownIntervalMs,
  activeRouters,
  skewTimeMs,
  takeoverAtMs,
  TrackScript,
} from "@/snippets/virtual-ip-failover/vrrp";

describe("vrrp timers", () => {
  it("computes Skew_Time and Active_Down_Interval from RFC 9568", () => {
    expect(skewTimeMs(100, 1_000)).toBeCloseTo(609.375);
    expect(activeDownIntervalMs(100, 1_000)).toBeCloseTo(3_609.375);
    expect(activeDownIntervalMs(100, 100)).toBeCloseTo(360.9375);
    expect(activeDownIntervalMs(254, 1_000)).toBeLessThan(activeDownIntervalMs(100, 1_000));
    expect(() => skewTimeMs(0, 1_000)).toThrow();
  });

  it("takes over within one interval of Active_Down_Interval after the link goes down", () => {
    expect(takeoverAtMs(100, 1_000, 0)).toBeCloseTo(3_609.375);
    expect(takeoverAtMs(100, 1_000, 1_000)).toBeCloseTo(2_609.375);
  });

  it("elects one router per group that can hear each other", () => {
    const routers = [
      { name: "lb1", priority: 150, ok: true },
      { name: "lb2", priority: 100, ok: true },
    ];
    expect(activeRouters(routers, () => true)).toEqual(["lb1"]);
    expect(activeRouters(routers, () => false)).toEqual(["lb1", "lb2"]);
    expect(activeRouters([{ ...routers[0]!, ok: false }, routers[1]!], () => true)).toEqual([
      "lb2",
    ]);
  });
});

describe("track script", () => {
  it("faults after fall failures and recovers after rise passes", () => {
    const script = new TrackScript(2, 2);
    expect([true, false, false, true, true].map((ok) => script.record(ok))).toEqual([
      true,
      true,
      false,
      false,
      true,
    ]);
  });
});
