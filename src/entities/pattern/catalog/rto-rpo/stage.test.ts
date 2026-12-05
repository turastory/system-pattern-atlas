import { describe, expect, it } from "vitest";

import type { RecordedRequest } from "@/entities/pattern/catalog/rto-rpo/simulation";
import { binWrites, duration, stripX } from "@/entities/pattern/catalog/rto-rpo/stage";

describe("rto-rpo stage helpers", () => {
  it("places recorded ms on the strip window and clamps past its ends", () => {
    const strip = { x: 10, w: 200, from: -1_000, to: 1_000 };
    expect(stripX(strip, -1_000)).toBe(10);
    expect(stripX(strip, 0)).toBe(110);
    expect(stripX(strip, 5_000)).toBe(210);
  });

  it("bins writes sent so far into kept, lost and failed, leaving reads out", () => {
    const requests: RecordedRequest[] = [
      [-900, 0, 0, 1, 3, 0, 1],
      [-400, 0, 0, 1, 3, 1, 2],
      [-300, 1, 0, 1, 2, 0, 5],
      [100, 0, 0, 0, 500, 0, 1],
      [200, 0, 1, 1, 4, 0, 2],
    ];
    expect(binWrites(requests, { from: -1_000, to: 1_000 }, 1_000, 1_000)).toEqual([
      { from: -1_000, kept: 1, lost: 1, failed: 0 },
      { from: 0, kept: 1, lost: 0, failed: 1 },
    ]);
    expect(binWrites(requests, { from: -1_000, to: 1_000 }, 150, 1_000)).toHaveLength(2);
  });

  it("formats durations", () => {
    expect(duration(7_036)).toBe("7.0s");
    expect(duration(92.4)).toBe("92ms");
    expect(duration(3.74)).toBe("3.7ms");
    expect(duration(0)).toBe("0ms");
  });
});
