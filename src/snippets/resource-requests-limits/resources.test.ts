import { describe, expect, it } from "vitest";

import {
  bytes,
  cpuMax,
  fits,
  milliCPU,
  oomScoreAdj,
  qosClass,
  throttling,
} from "@/snippets/resource-requests-limits/resources";

describe("resource-requests-limits resources.ts", () => {
  it("reads quantities", () => {
    expect(milliCPU("500m")).toBe(500);
    expect(milliCPU("1.5")).toBe(1500);
    expect(milliCPU("2")).toBe(2000);
    expect(bytes("64Mi")).toBe(67_108_864);
    expect(bytes("1Gi")).toBe(2 ** 30);
    expect(() => milliCPU("half")).toThrow();
    expect(() => bytes("64MB")).toThrow();
  });

  it("turns a CPU limit into a quota per 100 ms period", () => {
    expect(cpuMax("500m")).toBe("50000 100000");
    expect(cpuMax("1.5")).toBe("150000 100000");
    // Below 10m the quota would be under 1 ms; the kubelet keeps 1 ms.
    expect(cpuMax("5m")).toBe("1000 100000");
    expect(cpuMax()).toBe("max 100000");
  });

  it("classifies Pods by requests and limits", () => {
    const equal = {
      requests: { cpu: "200m", memory: "64Mi" },
      limits: { cpu: "200m", memory: "64Mi" },
    };
    expect(qosClass([equal])).toBe("Guaranteed");
    // Limits alone become the requests at admission.
    expect(qosClass([{ limits: { cpu: "1", memory: "1Gi" } }])).toBe("Guaranteed");
    expect(qosClass([equal, {}])).toBe("Burstable");
    expect(
      qosClass([
        { requests: { cpu: "200m", memory: "32Mi" }, limits: { cpu: "500m", memory: "64Mi" } },
      ]),
    ).toBe("Burstable");
    expect(qosClass([{ requests: { memory: "32Mi" } }])).toBe("Burstable");
    expect(qosClass([{}])).toBe("BestEffort");
  });

  it("ranks containers for the OOM killer", () => {
    const node = 8 * 2 ** 30;
    expect(oomScoreAdj("Guaranteed", bytes("64Mi"), node)).toBe(-997);
    expect(oomScoreAdj("BestEffort", 0, node)).toBe(1000);
    // 32Mi of 8Gi is 3.9 thousandths: 1000 - 3 = 997.
    expect(oomScoreAdj("Burstable", bytes("32Mi"), node)).toBe(997);
    expect(oomScoreAdj("Burstable", 0, node)).toBe(999);
    expect(oomScoreAdj("Burstable", node, node)).toBe(3);
  });

  it("schedules by requests, not by use", () => {
    // 4 CPUs allocatable, 200m already requested: two replicas of 1500m fit, a third does not.
    expect(fits(4000, [200], 1500)).toBe(true);
    expect(fits(4000, [200, 1500], 1500)).toBe(true);
    expect(fits(4000, [200, 1500, 1500], 1500)).toBe(false);
    expect(fits(4000, [2500], 1500)).toBe(true);
  });

  it("measures throttling between two cpu.stat readings", () => {
    const before = { nr_periods: 10, nr_throttled: 0, throttled_usec: 0, usage_usec: 1_000_000 };
    const after = {
      nr_periods: 610,
      nr_throttled: 60,
      throttled_usec: 3_000_000,
      usage_usec: 13_000_000,
    };
    expect(throttling(before, after, 60_000_000)).toEqual({
      cpus: 0.2,
      periods: 600,
      throttled: 60,
      throttledShare: 0.1,
      throttledMs: 3000,
    });
    expect(throttling(before, before, 1).throttledShare).toBe(0);
  });
});
