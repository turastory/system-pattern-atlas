import { describe, expect, it } from "vitest";

import {
  monthOf,
  pagesUntil,
  runOf,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/on-call/simulation";

describe("on-call model month", () => {
  it("generates the same month every time: 20 problems and 25 blips in 203 alerts", () => {
    const month = monthOf();
    expect(month.incidents).toBe(20);
    expect(month.blips).toBe(25);
    expect(month.alerts).toHaveLength(203);
  });

  it("pages less as grouping, inhibition and `for` are added", () => {
    expect(runOf("noisy").load.pages).toBe(200);
    expect(runOf("grouped").load.pages).toBe(104);
    expect(runOf("tuned").load.pages).toBe(32);
    expect(runOf("followTheSun").load.pages).toBe(32);
  });

  it("reveals pages day by day", () => {
    const run = runOf("noisy");
    expect(pagesUntil(run, 0)).toHaveLength(0);
    expect(pagesUntil(run, 30)).toHaveLength(200);
    expect(pagesUntil(run, 15).length).toBeLessThan(200);
  });

  it("loops the thumbnail over the whole month, noisy on top and quiet below", () => {
    const [top, bottom] = THUMBNAIL_SCENARIO.runs.map(runOf);
    expect(top?.load.nightPages).toBe(89);
    expect(bottom?.load.nightPages).toBe(0);
    expect(
      (THUMBNAIL_SCENARIO.stillAtMs / 1000) * THUMBNAIL_SCENARIO.daysPerSecond,
    ).toBeGreaterThanOrEqual(30);
  });
});
