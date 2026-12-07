import { describe, expect, it } from "vitest";

import {
  BUDGET,
  SECONDS,
  SO_FAR,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/error-budget/simulation";
import { minutes, pct0, THUMB } from "@/entities/pattern/catalog/error-budget/stage";

describe("error-budget stage", () => {
  it("keeps the thumbnail's line equal to the recorded run", () => {
    expect([...THUMB.bad]).toEqual(SO_FAR.filter((p) => p.s % THUMB.stepS === 0).map((p) => p.bad));
    expect(THUMB.budget).toBe(BUDGET.requests);
    for (const [from, rps] of THUMB.traffic)
      expect(SECONDS[from + 10]!.requests, `${from}`).toBeCloseTo(rps, -1);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(6_200);
  });

  it("formats labels", () => {
    expect(pct0(0.717832)).toBe("72%");
    expect(minutes(43.2)).toBe("43.2");
    expect(minutes(4.32)).toBe("4.32");
  });
});
