import { describe, expect, it } from "vitest";

import { landed, landedCount, logX } from "@/entities/pattern/catalog/hyrums-law/stage";

describe("hyrums-law stage", () => {
  it("lands the changes one at a time", () => {
    expect(landedCount(0.1)).toBe(0);
    expect(landed("error-text", 0.15)).toBe(true);
    expect(landed("tie-order", 0.15)).toBe(false);
    expect(landedCount(0.7)).toBe(5);
  });

  it("puts users on a log axis", () => {
    expect(logX(1, 40, 340)).toBe(40);
    expect(logX(1000, 40, 340)).toBeCloseTo(220, 9);
    expect(logX(100000, 40, 340)).toBe(340);
  });
});
