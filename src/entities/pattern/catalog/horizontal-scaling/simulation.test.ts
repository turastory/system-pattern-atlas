import { describe, expect, it } from "vitest";

import {
  FIT_SCALE,
  FIT_SHARED,
  HOST_CORES,
  NGINX_CHECK,
  SCALE,
  SESSIONS,
  SHARED,
  VERTICAL,
  VM_CPUS,
} from "@/entities/pattern/catalog/horizontal-scaling/simulation";
import { fitUsl } from "@/snippets/horizontal-scaling/usl";

const session = (name: string) => SESSIONS.find((run) => run.name === name)!;

describe("horizontal-scaling recorded runs", () => {
  it("recorded the machine the runs shared", () => {
    expect(HOST_CORES).toBe(14);
    expect(VM_CPUS).toBe(4);
    expect(NGINX_CHECK).toContain("test is successful");
  });

  it("grew about linearly with vCPUs and with instances", () => {
    for (const runs of [VERTICAL, SCALE]) {
      expect(runs[1]!.rps / runs[0]!.rps).toBeGreaterThan(1.9);
      expect(runs[2]!.rps / runs[0]!.rps).toBeGreaterThan(2.8);
      expect(runs[2]!.p50Ms).toBeLessThan(runs[0]!.p50Ms / 2.5);
    }
    // Round robin spread the three instances' answers within 2%.
    const spread = SCALE[2]!.byInstance;
    expect(spread).toHaveLength(3);
    expect(Math.max(...spread) / Math.min(...spread)).toBeLessThan(1.02);
  });

  it("stopped growing at the shared database", () => {
    expect(SHARED[2]!.rps / SHARED[1]!.rps).toBeLessThan(1.05);
    expect(SHARED[2]!.rps).toBeLessThan(SCALE[2]!.rps / 2);
  });

  it("stores fits that usl.ts reproduces from the recorded rates", () => {
    for (const [runs, stored] of [
      [SCALE, FIT_SCALE],
      [SHARED, FIT_SHARED],
    ] as const) {
      const fit = fitUsl(runs.map((run) => ({ instances: run.size, throughput: run.rps })));
      // The stored rates are rounded to 0.1 req/s, so allow a little slack.
      expect(fit.alpha).toBeCloseTo(stored.alpha, 2);
      expect(fit.beta).toBeCloseTo(stored.beta, 2);
    }
    expect(FIT_SHARED.peak).toBeLessThan(3);
  });

  it("lost sessions in memory behind round robin and kept them with ip_hash or a shared store", () => {
    expect(session("memory-1").unauthorized).toBe(0);
    expect(session("memory-2").unauthorized / 2_000).toBeGreaterThan(0.45);
    expect(session("memory-3").unauthorized / 2_000).toBeGreaterThan(0.6);
    expect(session("iphash-3")).toMatchObject({ unauthorized: 0, okByInstance: [2_000] });
    expect(session("pg-3").unauthorized).toBe(0);
    expect(session("pg-3").okByInstance).toHaveLength(3);
  });
});
