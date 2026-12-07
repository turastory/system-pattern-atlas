import { describe, expect, it } from "vitest";

import { SO_FAR, THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/sli-slo/simulation";
import { count, ms1, pct, THUMB } from "@/entities/pattern/catalog/sli-slo/stage";

describe("sli-slo stage", () => {
  it("keeps the thumbnail's lines equal to the recorded run", () => {
    for (const place of ["nginx", "app"] as const) {
      const every10 = SO_FAR[place].filter((p) => p.s % THUMB.stepS === 0);
      expect([...THUMB[place]], place).toEqual(every10.map((p) => Number(p.v.toFixed(5))));
    }
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(6_200);
  });

  it("formats labels", () => {
    expect(pct(0.997966)).toBe("99.80%");
    expect(pct(0.997966, 3)).toBe("99.797%");
    expect(ms1(0.05853)).toBe("58.5ms");
    expect(count(29441)).toBe("29,441");
  });
});
