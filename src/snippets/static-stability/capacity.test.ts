import { describe, expect, it } from "vitest";

import { carriesLoad, extraForLoss, provisionFor } from "@/snippets/static-stability/capacity";

describe("pre-provisioning for a zone loss", () => {
  it("runs 9 replicas over 3 zones when the load needs 6: 50% more", () => {
    expect(provisionFor(6, 3)).toEqual({ perZone: 3, total: 9, extra: 0.5, utilization: 6 / 9 });
  });

  it("needs twice the load over 2 zones and less extra with more zones", () => {
    expect(extraForLoss(2)).toBe(1);
    expect(extraForLoss(3)).toBe(0.5);
    expect(extraForLoss(4)).toBeCloseTo(1 / 3);
    expect(extraForLoss(6)).toBeCloseTo(0.2);
  });

  it("rounds up to whole replicas per zone", () => {
    expect(provisionFor(5, 3).perZone).toBe(3);
    expect(provisionFor(5, 3).total).toBe(9);
  });

  it("matches the recorded lab: 2 per zone falls short after a zone loss, 3 per zone does not", () => {
    // research/verify/static-stability: 12 requests a second per pod, 60 a second of load.
    expect(carriesLoad([2, 2, 2], [], 12, 60)).toBe(true);
    expect(carriesLoad([2, 2, 2], [0], 12, 60)).toBe(false);
    expect(carriesLoad([3, 3, 3], [0], 12, 60)).toBe(true);
  });

  it("refuses to plan for losing every zone", () => {
    expect(() => provisionFor(6, 1)).toThrow();
  });
});
