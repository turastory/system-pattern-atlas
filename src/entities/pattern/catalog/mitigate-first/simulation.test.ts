import { describe, expect, it } from "vitest";

import {
  CAPACITY,
  DEBUG,
  DRAIN_HEAVY,
  DRAIN_LIGHT,
  FLAG,
  GO_VERSION,
  HOST_CORES,
  NGINX_CHECK,
  NGINX_VERSION,
  ROLLBACK,
  UPSIZE,
  V1_START_MS,
  VM_CPUS,
} from "@/entities/pattern/catalog/mitigate-first/simulation";

describe("mitigate-first recorded runs", () => {
  it("recorded the machine and versions", () => {
    expect(HOST_CORES).toBe(14);
    expect(VM_CPUS).toBe(4);
    expect(NGINX_VERSION).toMatch(/^1\.\d+\.\d+$/);
    expect(GO_VERSION).toMatch(/^go1\.26/);
    expect(NGINX_CHECK.plain).toContain("test is successful");
    expect(NGINX_CHECK.drained).toContain("test is successful");
  });

  it("served about 160 requests a second on one instance", () => {
    expect(CAPACITY.okPerSecond).toBeGreaterThan(140);
    expect(CAPACITY.okPerSecond).toBeLessThan(165);
  });

  it("failed the same before the response in all three release runs", () => {
    for (const run of [DEBUG, ROLLBACK, FLAG]) {
      expect(Math.abs(run.releaseMs - 5_000), run.run).toBeLessThan(300);
      expect(run.failedBeforeRespond, run.run).toBe(293);
      expect(Math.abs(run.causeFoundMs - 40_000), run.run).toBeLessThan(50);
    }
  });

  it("stopped the failures at the response only when it mitigated", () => {
    expect(DEBUG.mitigatedMs).toBeUndefined();
    expect(DEBUG.impactMs).toBeGreaterThan(DEBUG.forwardMs - DEBUG.releaseMs - 1_000);
    expect(DEBUG.failedRespondToForward).toBeGreaterThan(800);
    expect(ROLLBACK.failedRespondToForward).toBeLessThan(30);
    expect(FLAG.failedRespondToForward).toBe(0);
    expect(ROLLBACK.impactMs).toBeLessThan(11_000);
    expect(FLAG.impactMs).toBeLessThan(10_500);
    expect(V1_START_MS).toBeLessThan(1_000);
    for (const run of [DEBUG, ROLLBACK, FLAG]) expect(run.buildMs, run.run).toBeLessThan(5_000);
  });

  it("drained safely at light load, overloaded the rest at heavy load, and not after upsizing", () => {
    expect(DRAIN_LIGHT.decision).toEqual(["drain", "investigate"]);
    expect(DRAIN_LIGHT.failedAfterDrain).toBe(0);
    expect(DRAIN_HEAVY.decision).toEqual(["upsize-then-drain:1", "investigate"]);
    expect(DRAIN_HEAVY.utilization).toBeGreaterThan(1);
    expect(DRAIN_HEAVY.failedAfterDrain).toBeGreaterThan(DRAIN_HEAVY.failedBeforeDrain * 3);
    expect(DRAIN_HEAVY.after503PerS).toBeGreaterThan(DRAIN_HEAVY.before500PerS * 1.5);
    expect(UPSIZE.addedMs).toBeLessThan(UPSIZE.drainedMs);
    expect(UPSIZE.failedAfterDrain).toBeLessThan(10);
    expect(UPSIZE.after503PerS).toBe(0);
  });
});
