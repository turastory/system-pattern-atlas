import { describe, expect, it } from "vitest";

import {
  OVERLOAD,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/horizontal-pod-autoscaler/simulation";
import {
  count,
  latencyHeight,
  seconds,
  THUMB,
  timeX,
} from "@/entities/pattern/catalog/horizontal-pod-autoscaler/stage";

describe("horizontal-pod-autoscaler stage", () => {
  it("keeps the thumbnail's buckets equal to the recorded run", () => {
    expect(THUMB.sent).toEqual(OVERLOAD.sent);
    expect(THUMB.ready).toEqual(OVERLOAD.ready);
    expect(THUMB.pods).toEqual(OVERLOAD.pods);
    expect(Math.max(...THUMB.ready)).toBeGreaterThan(1);
    expect(THUMB.ready.at(-1)).toBeLessThan(Math.max(...THUMB.ready));
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(6_800);
  });

  it("formats labels and places times", () => {
    expect(count(4816)).toBe("4,816");
    expect(seconds(61_234)).toBe("61");
    expect(timeX(10_000, 5_000, 0, 100)).toBe(50);
    expect(latencyHeight(10, 30)).toBe(0);
    expect(latencyHeight(100, 30)).toBeCloseTo(10);
    expect(latencyHeight(60_000, 30)).toBe(30);
  });
});
