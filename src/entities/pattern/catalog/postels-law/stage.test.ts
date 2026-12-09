import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/postels-law/recordedRuns";
import { THUMB } from "@/entities/pattern/catalog/postels-law/stage";

describe("postels-law stage", () => {
  it("loops the recorded lenient and strict worlds on the thumbnail", () => {
    expect(THUMB.lenient).toEqual(RECORDED.worlds.lenient.quirky);
    expect(THUMB.strict).toEqual(RECORDED.worlds.strict.quirky);
    expect(THUMB.senders).toBe(RECORDED.worlds.lenient.senders);
  });
});
