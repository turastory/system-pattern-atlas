import { describe, expect, it } from "vitest";

import {
  SIGNAL_SERIES,
  SIGNALS,
  THRESHOLD,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/golden-signals/simulation";
import { ms, ms1, pct, segments, THUMB } from "@/entities/pattern/catalog/golden-signals/stage";

describe("golden-signals stage", () => {
  it("keeps the thumbnail's rows equal to the recorded run", () => {
    for (const signal of SIGNALS) {
      const every4 = SIGNAL_SERIES[signal].filter((p) => p.s % THUMB.stepS === THUMB.firstS);
      expect([...THUMB[signal]], signal).toEqual(every4.map((p) => p.v));
      expect(THUMB.threshold[signal]).toBe(THRESHOLD[signal]);
    }
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(6_200);
  });

  it("marks the segments that end over the threshold", () => {
    const points = [
      { s: 0, v: 1 },
      { s: 1, v: 3 },
      { s: 2, v: NaN },
      { s: 3, v: 1 },
    ];
    expect(segments(points, 2).map((seg) => [seg.from.s, seg.to.s, seg.isOver])).toEqual([
      [0, 1, true],
      [1, 3, false],
    ]);
  });

  it("formats labels", () => {
    expect(ms1(0.0224)).toBe("22.4ms");
    expect(ms(0.1987)).toBe("199ms");
    expect(pct(0.4373)).toBe("43.7%");
  });
});
