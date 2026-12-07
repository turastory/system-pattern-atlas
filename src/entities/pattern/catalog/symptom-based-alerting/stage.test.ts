import { describe, expect, it } from "vitest";

import {
  PAGES,
  SERIES,
  THUMBNAIL_SCENARIO,
  WINDOW,
} from "@/entities/pattern/catalog/symptom-based-alerting/simulation";
import { ms1, pct, THUMB } from "@/entities/pattern/catalog/symptom-based-alerting/stage";

describe("symptom-based-alerting stage", () => {
  it("keeps the thumbnail equal to the recorded run", () => {
    const every = SERIES.errorRatio.filter((p) => (p.s - THUMB.firstS) % THUMB.stepS === 0);
    expect([...THUMB.errorRatio]).toEqual(every.map((p) => p.v));
    const spans = (kind: string) =>
      PAGES.filter((page) => page.kind === kind).map((page) => [page.from, page.to]);
    expect(THUMB.cause.map((span) => [...span])).toEqual(spans("cause"));
    expect(THUMB.symptom.map((span) => [...span])).toEqual(spans("symptom"));
    expect(THUMB.windows.map((span) => [...span])).toEqual(
      Object.values(WINDOW).map((span) => [...span]),
    );
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(6_200);
  });

  it("formats labels", () => {
    expect(pct(0.3091)).toBe("30.9%");
    expect(ms1(0.0632)).toBe("63.2ms");
  });
});
