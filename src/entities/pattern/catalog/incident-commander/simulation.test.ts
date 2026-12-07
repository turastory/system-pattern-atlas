import { describe, expect, it } from "vitest";

import {
  AXIS_MIN,
  frameAt,
  runOf,
  RUNS,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/incident-commander/simulation";

describe("incident commander model runs", () => {
  it("fits every run on the shared axis", () => {
    for (const name of Object.keys(RUNS) as (keyof typeof RUNS)[]) {
      const at = runOf(name).mitigatedAt;
      expect(at, name).not.toBeNull();
      expect(at ?? Infinity, name).toBeLessThanOrEqual(AXIS_MIN);
    }
  });

  it("clips segments to the frame and counts what happened so far", () => {
    const result = runOf("freelance");
    const early = frameAt(result, 9);
    expect(early.segments.every((segment) => segment.to <= 9)).toBe(true);
    expect(early.conflicts).toBe(0);
    expect(early.mitigated).toBe(false);
    const end = frameAt(result, 23);
    expect(end.conflicts).toBe(3);
    expect(end.duplicateMinutes).toBe(31);
    expect(end.mitigated).toBe(true);
    expect(end.last?.kind).toBe("mitigated");
  });

  it("loops the thumbnail over both runs: freelancers collide, the commander's run lands early", () => {
    const [top, bottom] = THUMBNAIL_SCENARIO.runs.map(runOf);
    expect(top?.conflicts).toBe(3);
    expect(bottom?.conflicts).toBe(0);
    const stillMinute = (THUMBNAIL_SCENARIO.stillAtMs / 1000) * THUMBNAIL_SCENARIO.minutesPerSecond;
    expect(stillMinute).toBeGreaterThanOrEqual(top?.mitigatedAt ?? Infinity);
    const lastMinute = (THUMBNAIL_SCENARIO.periodMs / 1000) * THUMBNAIL_SCENARIO.minutesPerSecond;
    expect(lastMinute).toBeGreaterThanOrEqual(AXIS_MIN);
  });
});
