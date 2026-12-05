import { describe, expect, it } from "vitest";

import {
  barWidth,
  probeTone,
  seconds,
  stripX,
} from "@/entities/pattern/catalog/active-passive/stage";

describe("active-passive stage helpers", () => {
  it("places recorded ms on the strip window and clamps past its ends", () => {
    const strip = { x: 10, w: 200, from: -1_000, to: 1_000 };
    expect(stripX(strip, -1_000)).toBe(10);
    expect(stripX(strip, 0)).toBe(110);
    expect(stripX(strip, 5_000)).toBe(210);
    expect(stripX(strip, -5_000)).toBe(10);
  });

  it("colours missed probes red and formats seconds", () => {
    expect(probeTone({ at: 0, ok: false })).toBe("fail");
    expect(probeTone({ at: 0, ok: true })).toBe("on");
    expect(seconds(900.7)).toBe("0.90s");
  });

  it("grows bars to their share of the largest value", () => {
    expect(barWidth(50, 100, 200, 1)).toBe(100);
    expect(barWidth(50, 100, 200, 0.5)).toBe(50);
    expect(barWidth(0, 100, 200, 1)).toBe(0);
    expect(barWidth(10, 0, 200, 1)).toBe(0);
  });
});
