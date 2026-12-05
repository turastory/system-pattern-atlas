import { describe, expect, it } from "vitest";

import { seconds, shown, stripX } from "@/entities/pattern/catalog/liveness-readiness/stage";

describe("liveness-readiness stage helpers", () => {
  const strip = { x: 10, w: 200, from: 0, to: 2_000 };

  it("places recorded ms on the strip window and clamps past its ends", () => {
    expect(stripX(strip, 0)).toBe(10);
    expect(stripX(strip, 1_000)).toBe(110);
    expect(stripX(strip, 9_000)).toBe(210);
  });

  it("shows the items recorded so far inside the window", () => {
    const items = [
      [-5, 0],
      [500, 0],
      [1_500, 1],
    ] as const;
    expect(shown(items, strip, 1_000)).toEqual([items[1]]);
  });

  it("formats seconds", () => {
    expect(seconds(20_669)).toBe("20.67s");
  });
});
