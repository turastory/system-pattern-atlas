import { describe, expect, it } from "vitest";

import {
  seconds,
  shownRequests,
  stripX,
} from "@/entities/pattern/catalog/virtual-ip-failover/stage";

describe("virtual ip failover stage helpers", () => {
  const strip = { x: 10, w: 200, from: -1_000, to: 1_000 };

  it("places recorded ms on the strip window and clamps past its ends", () => {
    expect(stripX(strip, -1_000)).toBe(10);
    expect(stripX(strip, 0)).toBe(110);
    expect(stripX(strip, 5_000)).toBe(210);
  });

  it("shows the requests sent so far inside the window", () => {
    const requests = [
      [-2_000, 0],
      [-500, 0],
      [100, -1],
      [900, 1],
    ] as const;
    expect(shownRequests(requests, strip, 200)).toEqual([requests[1], requests[2]]);
  });

  it("formats seconds", () => {
    expect(seconds(3_001)).toBe("3.00s");
  });
});
