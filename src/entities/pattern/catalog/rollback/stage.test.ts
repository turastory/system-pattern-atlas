import { describe, expect, it } from "vitest";

import {
  FLAG,
  SWITCH,
  THUMBNAIL_SCENARIO,
  UNDO,
} from "@/entities/pattern/catalog/rollback/simulation";
import { count, seconds, THUMB_FAILED, timeX } from "@/entities/pattern/catalog/rollback/stage";

describe("rollback stage", () => {
  it("keeps the thumbnail's failures equal to the recorded runs", () => {
    const n = THUMB_FAILED.undo.length;
    expect(n).toBe(30);
    expect(THUMB_FAILED.undo).toEqual(UNDO.failed.slice(0, n));
    expect(THUMB_FAILED.switch).toEqual(SWITCH.failed.slice(0, n));
    expect(THUMB_FAILED.flag).toEqual(FLAG.failed.slice(0, n));
    for (const run of [UNDO, SWITCH, FLAG])
      expect(Math.round(run.decisionMs / 100) * 100).toBe(THUMB_FAILED.decisionMs);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(6_000);
  });

  it("formats labels and places times", () => {
    expect(count(18000)).toBe("18,000");
    expect(seconds(7485.0)).toBe("7.5");
    expect(timeX(10_000, 5_000, 0, 100)).toBe(50);
    expect(timeX(10_000, 20_000, 0, 100)).toBe(100);
  });
});
