import { describe, expect, it } from "vitest";

import {
  DIST,
  perBucket,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/metric-types/simulation";
import { axisX, count, ms, ms1, rebin, THUMB } from "@/entities/pattern/catalog/metric-types/stage";

describe("metric-types stage", () => {
  it("keeps the thumbnail's bins and lines equal to the recorded run", () => {
    for (const i of ["a", "b", "c"] as const)
      expect([...THUMB[i]]).toEqual(rebin(perBucket(DIST.fineBuckets[i]), THUMB.binS, 1));
    expect(THUMB.trueP99).toBe(DIST.allTrue.p99);
    expect(THUMB.summaryAvgP99).toBe(DIST.summaryAvg.p99);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(5_800);
  });

  it("formats labels and places values", () => {
    expect(ms(0.5463)).toBe("546ms");
    expect(ms1(0.5457)).toBe("545.7ms");
    expect(count(3898)).toBe("3,898");
    expect(axisX(0.5, 0, 1, 0, 100)).toBe(50);
    expect(axisX(2, 0, 1, 0, 100)).toBe(100);
  });
});
