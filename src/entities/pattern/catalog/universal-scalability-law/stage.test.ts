import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/universal-scalability-law/recordedRuns";
import { THUMB } from "@/entities/pattern/catalog/universal-scalability-law/stage";

describe("universal-scalability-law stage", () => {
  it("loops the recorded coherent series on the thumbnail", () => {
    const coherent = RECORDED.series.coherent;
    expect(THUMB.relative).toEqual(coherent.relative);
    expect(THUMB.alpha).toBe(coherent.usl.alpha);
    expect(THUMB.beta).toBe(coherent.usl.beta);
  });
});
