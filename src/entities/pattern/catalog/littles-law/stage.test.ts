import { describe, expect, it } from "vitest";

import { grown, linearX, logX } from "@/entities/pattern/catalog/littles-law/stage";

describe("littles-law stage", () => {
  it("grows bars from zero to full", () => {
    expect(grown(0)).toBe(0);
    expect(grown(0.275)).toBeCloseTo(0.5);
    expect(grown(0.45)).toBe(1);
    expect(grown(0.45, 0.07)).toBeCloseTo(0.8);
  });

  it("places values on linear and log scales", () => {
    expect(linearX(5, 10, 100, 200)).toBe(200);
    expect(linearX(20, 10, 100, 200)).toBe(300);
    expect(logX(10, 10, 1000, 0, 100)).toBe(0);
    expect(logX(100, 10, 1000, 0, 100)).toBeCloseTo(50);
    expect(logX(5000, 10, 1000, 0, 100)).toBe(100);
  });
});
