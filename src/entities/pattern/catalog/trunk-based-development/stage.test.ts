import { describe, expect, it } from "vitest";

import { dayAt, dayX, markHeight } from "@/entities/pattern/catalog/trunk-based-development/stage";

describe("trunk-based-development stage", () => {
  it("puts the five days evenly across the axis", () => {
    expect(dayX(1, 0, 100)).toBe(10);
    expect(dayX(5, 0, 100)).toBe(90);
  });

  it("walks through the days and then holds", () => {
    expect(dayAt(0)).toBe(1);
    expect(dayAt(0.5)).toBe(3);
    expect(dayAt(1)).toBe(6);
  });

  it("draws no mark for a clean merge", () => {
    expect(markHeight(0, 2)).toBe(0);
    expect(markHeight(1, 1)).toBe(2);
    expect(markHeight(7, 2)).toBe(14);
  });
});
