import { describe, expect, it } from "vitest";

import {
  OUTCOME,
  RATIO,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/burn-rate-alert/simulation";
import { clip, hms, pct, THUMB } from "@/entities/pattern/catalog/burn-rate-alert/stage";

describe("burn-rate-alert stage", () => {
  it("keeps the thumbnail equal to the recorded run", () => {
    const to = THUMB.fromS + (THUMB.ratio5m.length - 1) * THUMB.stepS;
    const every = RATIO.sharp["5m"].filter(
      (p) => p.s >= THUMB.fromS && p.s <= to && (p.s - THUMB.fromS) % THUMB.stepS === 0,
    );
    expect([...THUMB.ratio5m]).toEqual(every.map((p) => p.v));
    expect([...THUMB.single]).toEqual([...OUTCOME.single.sharp.firing[0]!]);
    expect([...THUMB.fastpair]).toEqual([...OUTCOME.fastpair.sharp.firing[0]!]);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(6_200);
  });

  it("clips intervals to the axis", () => {
    expect(clip([255, 22770], -1800, 5400)).toEqual([255, 5400]);
    expect(clip([6000, 7000], -1800, 5400)).toBeNull();
  });

  it("formats labels", () => {
    expect(pct(0.01967)).toBe("1.97%");
    expect(pct(0.2)).toBe("20%");
    expect(hms(20970)).toEqual({ h: 5, m: 49, s: 30 });
  });
});
