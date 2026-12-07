import { describe, expect, it } from "vitest";

import { barWidth, litCount } from "@/entities/pattern/catalog/builder/stage";

describe("builder stage", () => {
  it("lights no cell before the event and every cell by the end", () => {
    expect(litCount(12, 0.1)).toBe(0);
    expect(litCount(12, 0.15)).toBe(1);
    expect(litCount(12, 0.8)).toBe(12);
  });

  it("grows bars to their share of the largest", () => {
    expect(barWidth(1, 2, 100, 0.1)).toBe(0);
    expect(barWidth(1, 2, 100, 1)).toBe(50);
  });
});
