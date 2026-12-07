import { describe, expect, it } from "vitest";

import { desiredHealthy, disruptionsAllowed, evict } from "@/snippets/pod-disruption-budget/budget";

describe("pod disruption budget", () => {
  it("allows one eviction of three Pods with minAvailable 2 or maxUnavailable 1", () => {
    expect(disruptionsAllowed({ minAvailable: 2 }, 3, 3)).toBe(1);
    expect(disruptionsAllowed({ maxUnavailable: 1 }, 3, 3)).toBe(1);
    // One Pod is being deleted and its replacement is not Ready yet.
    expect(disruptionsAllowed({ minAvailable: 2 }, 3, 2)).toBe(0);
  });

  it("rounds percentages up, as the Kubernetes docs describe", () => {
    // 7 Pods, minAvailable 50%: 4 must stay.
    expect(desiredHealthy({ minAvailable: "50%" }, 7)).toBe(4);
    // maxUnavailable 30% of one replica rounds up to 1, so the only Pod can go.
    expect(disruptionsAllowed({ maxUnavailable: "30%" }, 1, 1)).toBe(1);
  });

  it("allows no eviction when the budget keeps every replica", () => {
    expect(disruptionsAllowed({ minAvailable: 3 }, 3, 3)).toBe(0);
    expect(disruptionsAllowed({ maxUnavailable: 0 }, 3, 3)).toBe(0);
    expect(disruptionsAllowed({ minAvailable: "100%" }, 3, 3)).toBe(0);
  });

  it("answers 429 when no disruption is left and 201 otherwise", () => {
    const ready = { phase: "Running", ready: true } as const;
    expect(evict(ready, { currentHealthy: 3, desiredHealthy: 2, disruptionsAllowed: 1 })).toBe(201);
    expect(evict(ready, { currentHealthy: 2, desiredHealthy: 2, disruptionsAllowed: 0 })).toBe(429);
    expect(
      evict(
        { phase: "Pending", ready: false },
        { currentHealthy: 0, desiredHealthy: 2, disruptionsAllowed: 0 },
      ),
    ).toBe(201);
  });

  it("keeps not-Ready Pods of a disrupted app unless the policy is AlwaysAllow", () => {
    const stuck = { phase: "Running", ready: false } as const;
    const none = { currentHealthy: 0, desiredHealthy: 2, disruptionsAllowed: 0 };
    expect(evict(stuck, none)).toBe(429);
    expect(evict(stuck, none, "AlwaysAllow")).toBe(201);
    // The app still has its healthy Pods, so a not-Ready one may go under the default too.
    expect(evict(stuck, { currentHealthy: 2, desiredHealthy: 2, disruptionsAllowed: 0 })).toBe(201);
  });
});
