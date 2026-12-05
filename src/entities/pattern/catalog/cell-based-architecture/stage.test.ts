import { describe, expect, it } from "vitest";

import {
  chipAt,
  failingTenants,
  shownRequests,
  stripX,
} from "@/entities/pattern/catalog/cell-based-architecture/stage";

describe("cell-based architecture stage helpers", () => {
  const strip = { x: 10, w: 200, from: -1_000, to: 1_000 };

  it("places recorded ms on the strip window and clamps past its ends", () => {
    expect(stripX(strip, -1_000)).toBe(10);
    expect(stripX(strip, 0)).toBe(110);
    expect(stripX(strip, 5_000)).toBe(210);
  });

  it("shows the requests sent so far inside the window", () => {
    const requests = [
      [-2_000, 1, 0, 200],
      [-500, 2, 0, 200],
      [100, 7, -1, 503],
    ] as const;
    expect(shownRequests(requests, strip, 200)).toEqual([requests[1], requests[2]]);
  });

  it("marks a tenant failing by its latest request in the window", () => {
    const requests = [
      [0, 1, 0, 503],
      [100, 1, 0, 200],
      [100, 2, 2, 503],
      [-900, 3, 0, 503],
    ] as const;
    expect([...failingTenants(requests, 200)]).toEqual([2]);
  });

  it("lays chips out two to a row", () => {
    const size = { w: 30, h: 10, gap: 2 };
    expect(chipAt({ x: 0, y: 0 }, 0, size)).toEqual({ x: 0, y: 0 });
    expect(chipAt({ x: 0, y: 0 }, 3, size)).toEqual({ x: 32, y: 12 });
  });
});
