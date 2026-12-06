import { describe, expect, it } from "vitest";

import {
  bounds,
  CONTROL,
  DEFAULT,
  HOST_CORES,
  K8S_VERSION,
  MIXED,
  NO_READY,
  RECREATE,
  S0U1,
  S100U0,
  S1U0,
  S2U0,
  TERM,
  VM_CPUS,
} from "@/entities/pattern/catalog/rolling-update/simulation";

describe("rolling-update recorded runs", () => {
  it("recorded the machine and versions", () => {
    expect(HOST_CORES).toBe(14);
    expect(VM_CPUS).toBe(4);
    expect(K8S_VERSION).toMatch(/^v1\.34\./);
  });

  it("kept the Pod counts within the bounds rolloutBounds gave", () => {
    for (const [run, name] of [
      [S0U1, "ru/s0u1"],
      [S1U0, "ru/s1u0"],
      [S2U0, "ru/s2u0"],
      [S100U0, "ru/s100u0"],
      [DEFAULT, "ru/default"],
    ] as const) {
      const b = bounds(name);
      expect(run.maxPods, name).toBeLessThanOrEqual(b.maxPods);
      expect(run.minReady, name).toBeGreaterThanOrEqual(b.minAvailable);
    }
  });

  it("dropped to zero ready Pods with Recreate and refused connections meanwhile", () => {
    expect(RECREATE.minReady).toBe(0);
    expect(RECREATE.errorKinds.refused).toBeGreaterThan(RECREATE.errors / 2);
  });

  it("finished sooner with a larger surge and failed nothing but timeouts", () => {
    expect(S1U0.tookMs).toBeGreaterThan(S2U0.tookMs);
    expect(S2U0.tookMs).toBeGreaterThan(S100U0.tookMs);
    expect(S100U0.maxPods).toBe(8);
    for (const run of [S1U0, S2U0, S100U0]) expect(run.errors).toBe(0);
    // maxUnavailable 1 kept 3 Pods for 325 req/s and queued: higher p99, some 503s.
    expect(S0U1.p99RolloutMs).toBeGreaterThan(S0U1.p99BeforeMs * 3);
    expect(S0U1.errorKinds["503"]).toBeGreaterThan(0);
  });

  it("sent warm-up 503s only without the readiness probe", () => {
    expect(NO_READY.errorKinds["503"]).toBeGreaterThan(100);
    expect(NO_READY.tookMs).toBeLessThan(S1U0.tookMs);
  });

  it("lost requests at SIGTERM unless preStop waited for the endpoints", () => {
    expect(TERM.exit.errorKinds.reset).toBeGreaterThan(0);
    expect(TERM.drain.errorKinds.reset ?? 0).toBe(0);
    expect(TERM.drain.errorKinds.refused).toBeGreaterThan(0);
    expect(TERM.prestop.errors).toBe(0);
    expect(Math.min(...TERM.exit.inFlight)).toBeGreaterThan(0);
  });

  it("rejected v2 tokens on v1 while both versions ran", () => {
    expect(MIXED.failedV2ToV1).toBeGreaterThan(0);
    expect(MIXED.windowMs).toBeGreaterThan(5_000);
  });

  it("timed out without a rollout too, so timeouts are counted apart", () => {
    expect(Object.keys(CONTROL.errorKinds)).toEqual(["timeout"]);
    expect(CONTROL.timedOut.reduce((a, b) => a + b, 0)).toBe(CONTROL.errorKinds.timeout);
  });
});
