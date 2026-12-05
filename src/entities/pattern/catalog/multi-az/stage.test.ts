import { describe, expect, it } from "vitest";

import { binRequests, podSlot, seconds, stripX } from "@/entities/pattern/catalog/multi-az/stage";

describe("multi-az stage helpers", () => {
  it("places recorded ms on the strip window and clamps past its ends", () => {
    const strip = { x: 10, w: 200, from: -1_000, to: 1_000 };
    expect(stripX(strip, -1_000)).toBe(10);
    expect(stripX(strip, 0)).toBe(110);
    expect(stripX(strip, 5_000)).toBe(210);
  });

  it("bins requests sent so far into fast, slow and failed", () => {
    const requests = [
      [-900, 0, 200, 2],
      [-100, 1, 200, 300],
      [100, -1, 0, 500],
      [200, 2, 200, 1],
      [1_500, 2, 200, 1],
    ] as const;
    expect(binRequests(requests, { from: -1_000, to: 1_000 }, 1_000, 1_000, 250)).toEqual([
      { from: -1_000, ok: 1, slow: 1, failed: 0 },
      { from: 0, ok: 1, slow: 0, failed: 1 },
    ]);
    expect(binRequests(requests, { from: -1_000, to: 1_000 }, 150, 1_000)).toHaveLength(2);
  });

  it("puts three pods in a row, centred", () => {
    expect(podSlot({ x: 0, y: 0, w: 100 }, 1, 20, 10)).toEqual({ x: 50, y: 10 });
    expect(podSlot({ x: 0, y: 0, w: 100 }, 3, 20, 10).y).toBe(40);
  });

  it("formats seconds", () => {
    expect(seconds(16_363)).toBe("16.4s");
  });
});
