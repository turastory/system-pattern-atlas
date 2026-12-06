import { describe, expect, it } from "vitest";

import { FIRST, THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/canary-release/simulation";
import { count, seconds, THUMB_RUN, timeX } from "@/entities/pattern/catalog/canary-release/stage";

describe("canary-release stage", () => {
  it("keeps the thumbnail's run equal to the recorded one", () => {
    expect([...THUMB_RUN.perSecond]).toEqual(FIRST[5].perSecond);
    expect([...THUMB_RUN.errorsPerSecond]).toEqual(FIRST[5].errorsPerSecond);
    expect(THUMB_RUN.rollbackMs).toBe(Math.round(FIRST[5].rollbackMs!));
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(5_800);
  });

  it("formats labels and places times", () => {
    expect(count(5000)).toBe("5,000");
    expect(seconds(14001)).toBe("14.0");
    expect(timeX(10_000, 2_500, 0, 100)).toBe(25);
  });
});
