import { describe, expect, it } from "vitest";

import {
  DETECT,
  FIRST,
  FULL,
  HEALTHY,
  HOST_CORES,
  LATENCY,
  NGINX_VERSION,
  PARAMS,
  PARITY,
  PARITY_USERS,
  RULE,
  STICKY,
  VM_CPUS,
  ZERO_PERCENT,
} from "@/entities/pattern/catalog/canary-release/simulation";
import { variantOf } from "@/snippets/canary-release/split";

describe("canary-release recorded runs", () => {
  it("recorded the machine, versions and the rule", () => {
    expect(HOST_CORES).toBe(14);
    expect(VM_CPUS).toBe(4);
    expect(NGINX_VERSION).toMatch(/^1\.\d+\.\d+$/);
    expect(PARAMS).toContain(`min=${RULE.minRequests} max_err=${RULE.maxErrorRate}`);
    expect(ZERO_PERCENT).toContain('invalid percent value "0%"');
  });

  it("exposed every user at once and a share of them as a canary", () => {
    expect(FULL.rollbackMs).toBeLessThan(RULE.evalMs + 100);
    expect(FULL.canaryUsers).toBeGreaterThan(FIRST[25].canaryUsers * 3);
    expect(FIRST[25].canaryUsers).toBeGreaterThan(FIRST[5].canaryUsers);
    expect(FIRST[5].canaryUsers).toBeGreaterThan(FIRST[1].canaryUsers);
    expect(FIRST[1].rollbackMs!).toBeGreaterThan(FIRST[25].rollbackMs! * 5);
  });

  it("rolled back every bad canary, a small one later and less predictably", () => {
    for (const { runs } of DETECT) for (const run of runs) expect(run.rollbackMs).not.toBeNull();
    const times = (share: number) =>
      DETECT.find((d) => d.share === share)!.runs.map((r) => r.rollbackMs!);
    expect(Math.max(...times(25))).toBeLessThan(RULE.evalMs + 100);
    expect(Math.min(...times(1))).toBeGreaterThan(10_000);
    // At 5% two runs drew few errors by chance and lasted far longer than the rest.
    expect(Math.max(...times(5))).toBeGreaterThan(Math.min(...times(5)) * 3);
  });

  it("rolled back a healthy canary by chance only at the small share", () => {
    const rolled = (share: number) =>
      HEALTHY.find((h) => h.share === share)!.runs.filter((r) => r.rollbackMs !== null).length;
    expect(rolled(1)).toBeGreaterThan(0);
    expect(rolled(25)).toBe(0);
  });

  it("kept users on one version by user id and mixed them per request", () => {
    const [byUser, perRequest] = STICKY;
    expect(byUser.usersOnBoth).toBe(0);
    expect(byUser.usersOnCanary / byUser.users).toBeLessThan(0.1);
    expect(perRequest.usersOnBoth).toBe(perRequest.usersOnCanary);
    expect(perRequest.usersOnCanary / perRequest.users).toBeGreaterThan(0.4);
    expect(Math.abs(perRequest.canaryRequests - byUser.canaryRequests)).toBeLessThan(100);
  });

  it("missed the latency regression with an error-rate rule and caught it with p99", () => {
    const [errOnly, withP99] = LATENCY;
    expect(errOnly.rollbackMs).toBeNull();
    expect(errOnly.canaryP99Ms).toBeGreaterThan(RULE.maxP99Ms);
    expect(withP99.rollbackMs).not.toBeNull();
    expect(withP99.canaryErrors).toBe(0);
  });

  it("matches split.ts on which users nginx sent to the canary", () => {
    const ours = Array.from({ length: PARITY_USERS }, (_, i) => `u${i + 1}`).filter(
      (user) => variantOf(user, 5) === "canary",
    );
    expect(ours).toEqual(PARITY);
  });
});
