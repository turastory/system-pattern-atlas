import { describe, expect, it } from "vitest";

import type { RecordedRequest } from "@/entities/pattern/catalog/disaster-recovery-strategies/simulation";
import {
  binRequests,
  duration,
  stripX,
} from "@/entities/pattern/catalog/disaster-recovery-strategies/stage";

describe("disaster-recovery-strategies stage helpers", () => {
  it("places recorded ms on the strip window and clamps past its ends", () => {
    const strip = { x: 10, w: 200, from: -1_000, to: 1_000 };
    expect(stripX(strip, -2_000)).toBe(10);
    expect(stripX(strip, 0)).toBe(110);
    expect(stripX(strip, 5_000)).toBe(210);
  });

  it("bins one kind of request sent so far into kept, lost and failed", () => {
    const requests: RecordedRequest[] = [
      [-900, 0, 0, 1, 3, 0, 1],
      [-400, 0, 0, 1, 3, 1, 2],
      [-300, 1, 1, 1, 2, 0, 6],
      [100, 0, 0, 0, 500, 0, 1],
      [200, 1, 1, 0, 2, 0, 6],
    ];
    const strip = { from: -1_000, to: 1_000 };
    expect(binRequests(requests, 0, strip, 1_000, 1_000)).toEqual([
      { from: -1_000, kept: 1, lost: 1, failed: 0 },
      { from: 0, kept: 0, lost: 0, failed: 1 },
    ]);
    expect(binRequests(requests, 1, strip, 1_000, 1_000)).toEqual([
      { from: -1_000, kept: 1, lost: 0, failed: 0 },
      { from: 0, kept: 0, lost: 0, failed: 1 },
    ]);
    expect(binRequests(requests, 0, strip, -500, 1_000)).toHaveLength(1);
  });

  it("formats durations", () => {
    expect(duration(1_462.7)).toBe("1.46s");
    expect(duration(86.8)).toBe("87ms");
    expect(duration(0)).toBe("0ms");
  });
});
