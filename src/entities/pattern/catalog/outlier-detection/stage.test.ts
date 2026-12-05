import { describe, expect, it } from "vitest";

import {
  hostYs,
  seconds,
  shownRequests,
  stripX,
} from "@/entities/pattern/catalog/outlier-detection/stage";

describe("outlier detection stage helpers", () => {
  const strip = { x: 10, w: 200, from: -1_000, to: 1_000 };

  it("places recorded ms on the strip window and clamps past its ends", () => {
    expect(stripX(strip, -1_000)).toBe(10);
    expect(stripX(strip, 0)).toBe(110);
    expect(stripX(strip, 5_000)).toBe(210);
  });

  it("shows the requests sent so far inside the window", () => {
    const requests = [
      [-2_000, 0, 200, 1],
      [-500, 1, 200, 1],
      [100, 1, 503, 1],
      [900, 0, 200, 1],
    ] as const;
    expect(shownRequests(requests, strip, 200)).toEqual([requests[1], requests[2]]);
  });

  it("spaces hosts evenly and formats seconds", () => {
    expect(hostYs(5, 20, 100)).toEqual([20, 40, 60, 80, 100]);
    expect(hostYs(1, 20, 100)).toEqual([60]);
    expect(seconds(2_510)).toBe("2.51s");
  });
});
