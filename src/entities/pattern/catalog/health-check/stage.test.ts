import { describe, expect, it } from "vitest";

import { seconds, shownRequests, stripX } from "@/entities/pattern/catalog/health-check/stage";

describe("health check stage helpers", () => {
  const strip = { x: 10, w: 200, from: -1_000, to: 1_000 };

  it("places recorded ms on the strip window and clamps past its ends", () => {
    expect(stripX(strip, -1_000)).toBe(10);
    expect(stripX(strip, 0)).toBe(110);
    expect(stripX(strip, 5_000)).toBe(210);
  });

  it("shows the requests sent so far inside the window", () => {
    const requests = [
      [-2_000, 0, 0, 200],
      [-500, 1, 0, 200],
      [100, -1, 0, 503],
      [900, 0, 0, 200],
    ] as const;
    expect(shownRequests(requests, strip, 200)).toEqual([requests[1], requests[2]]);
  });

  it("formats seconds", () => {
    expect(seconds(2_962)).toBe("2.96s");
  });
});
