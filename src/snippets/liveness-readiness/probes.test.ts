import { describe, expect, it } from "vitest";

import {
  ContainerProbes,
  passed,
  startupBudgetSeconds,
} from "@/snippets/liveness-readiness/probes";

describe("kubelet probes", () => {
  it("counts 200 to 399 as success and no answer as failure", () => {
    expect(passed(200)).toBe(true);
    expect(passed(399)).toBe(true);
    expect(passed(503)).toBe(false);
    expect(passed(null)).toBe(false);
  });

  it("restarts after failureThreshold liveness failures in a row", () => {
    const c = new ContainerProbes({ liveness: {}, readiness: {} });
    expect(c.record("liveness", null)).toBe("none");
    expect(c.record("liveness", 200)).toBe("none");
    expect(c.record("liveness", null)).toBe("none");
    expect(c.record("liveness", null)).toBe("none");
    expect(c.record("liveness", null)).toBe("restart");
  });

  it("takes the pod out on readiness failures without restarting it", () => {
    const c = new ContainerProbes({ liveness: {}, readiness: { failureThreshold: 2 } });
    expect(c.record("readiness", 200)).toBe("ready");
    expect(c.record("readiness", 503)).toBe("none");
    expect(c.record("readiness", 503)).toBe("not-ready");
    expect(c.record("readiness", 503)).toBe("none");
    expect(c.record("readiness", 200)).toBe("ready");
  });

  it("needs successThreshold readiness successes to come back", () => {
    const c = new ContainerProbes({ readiness: { failureThreshold: 1, successThreshold: 2 } });
    c.record("readiness", 200);
    c.record("readiness", 200);
    expect(c.record("readiness", 503)).toBe("not-ready");
    expect(c.record("readiness", 200)).toBe("none");
    expect(c.record("readiness", 200)).toBe("ready");
  });

  it("runs no liveness or readiness probe until the startup probe succeeds", () => {
    const c = new ContainerProbes({
      startup: { failureThreshold: 30 },
      liveness: {},
      readiness: {},
    });
    expect(c.runs("liveness")).toBe(false);
    expect(c.record("liveness", null)).toBe("none");
    for (let i = 0; i < 29; i += 1) expect(c.record("startup", 503)).toBe("none");
    expect(c.record("startup", 200)).toBe("started");
    expect(c.runs("startup")).toBe(false);
    expect(c.record("readiness", 200)).toBe("ready");
  });

  it("restarts when the startup probe runs out of budget", () => {
    const c = new ContainerProbes({ startup: { failureThreshold: 2 }, liveness: {} });
    c.record("startup", null);
    expect(c.record("startup", null)).toBe("restart");
    expect(c.isStarted()).toBe(false);
    expect(startupBudgetSeconds(30, 10)).toBe(300);
  });
});
