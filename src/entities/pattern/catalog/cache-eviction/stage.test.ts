import { describe, expect, it } from "vitest";

import { EVICTION_RUNS } from "@/entities/pattern/catalog/cache-eviction/simulation";
import {
  barHeight,
  barX,
  isAfterScan,
  RATIO_CEIL,
  RATIO_FLOOR,
  slotWidth,
} from "@/entities/pattern/catalog/cache-eviction/stage";

describe("cache-eviction stage", () => {
  it("maps hit ratios onto the drawn range and clamps outside it", () => {
    expect(barHeight(RATIO_CEIL, 100)).toBe(100);
    expect(barHeight(RATIO_FLOOR, 100)).toBe(1);
    expect(barHeight(1, 100)).toBe(100);
    expect(barHeight((RATIO_FLOOR + RATIO_CEIL) / 2, 100)).toBeCloseTo(50);
  });

  it("leaves one slot for the scan in scan runs only", () => {
    const lru = EVICTION_RUNS.lru;
    const scan = EVICTION_RUNS.scanLru;
    expect(slotWidth(lru, 0, 200)).toBe(10);
    expect(slotWidth(scan, 0, 210)).toBe(10);
    const after = scan.scanBefore!;
    expect(barX(scan, after, 0, 210) - barX(scan, after - 1, 0, 210)).toBe(20);
    expect(isAfterScan(scan, after)).toBe(true);
    expect(isAfterScan(lru, after)).toBe(false);
  });
});
