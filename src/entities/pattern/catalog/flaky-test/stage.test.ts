import { describe, expect, it } from "vitest";

import { cellAt, litCount, percent, spread } from "@/entities/pattern/catalog/flaky-test/stage";

describe("flaky-test stage", () => {
  it("lights no run before the start and every run by the end", () => {
    expect(litCount(200, 0.05)).toBe(0);
    expect(litCount(200, 0.08)).toBe(1);
    expect(litCount(200, 0.8)).toBe(200);
  });

  it("spreads the failed runs evenly and keeps their count", () => {
    expect(spread(0, 200).size).toBe(0);
    expect(spread(11, 200).size).toBe(11);
    expect([...spread(2, 200)]).toEqual([50, 150]);
  });

  it("lays runs out in rows of 40", () => {
    expect(cellAt(41, 0, 0, 3, 1)).toEqual({ x: 4, y: 4 });
  });

  it("prints a percent with one decimal", () => {
    expect(percent(11, 200)).toBe("5.5%");
  });
});
