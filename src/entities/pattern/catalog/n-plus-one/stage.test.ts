import { describe, expect, it } from "vitest";

import { queries, RUN, THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/n-plus-one/simulation";
import {
  barWidth,
  bytesLabel,
  durationLabel,
  THUMB_END_MS,
  THUMB_QUERIES,
  timeX,
} from "@/entities/pattern/catalog/n-plus-one/stage";

describe("n-plus-one stage", () => {
  it("keeps the thumbnail's queries equal to the recorded runs", () => {
    const lazy = queries(RUN.rttLazy100).filter((q) => q.start < THUMB_END_MS);
    expect(lazy.map((q) => [q.start, q.to])).toEqual(THUMB_QUERIES.lazy);
    expect(queries(RUN.rttJoin100).map((q) => [q.start, q.to])).toEqual(THUMB_QUERIES.join);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(5_600);
  });

  it("draws bars, time and labels", () => {
    expect(barWidth(1, 1000, 200)).toBe(1.5);
    expect(barWidth(500, 1000, 200)).toBe(100);
    expect(timeX(40, 20, 8, 344)).toBe(176);
    expect(durationLabel(4.53)).toEqual({ value: "4.5", unit: "ms" });
    expect(durationLabel(449.73)).toEqual({ value: "450", unit: "ms" });
    expect(durationLabel(2252.87)).toEqual({ value: "2.3", unit: "s" });
    expect(bytesLabel(1_303_887)).toBe("1.30 MB");
    expect(bytesLabel(83_445)).toBe("83 KB");
  });
});
