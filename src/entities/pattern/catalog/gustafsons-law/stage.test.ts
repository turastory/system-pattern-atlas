import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/gustafsons-law/recordedRuns";
import { THUMB } from "@/entities/pattern/catalog/gustafsons-law/stage";

describe("gustafsons-law stage", () => {
  it("loops the recorded speedups on the thumbnail", () => {
    expect(THUMB.workers).toEqual(RECORDED.workers);
    expect(THUMB.fixed).toEqual(RECORDED.fixed.speedup);
    expect(THUMB.scaled).toEqual(RECORDED.scaled.speedup);
    expect(THUMB.serialFraction).toBe(RECORDED.fixed.serialFraction);
  });
});
