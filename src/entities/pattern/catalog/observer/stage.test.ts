import { describe, expect, it } from "vitest";

import { litCount, rowY } from "@/entities/pattern/catalog/observer/stage";

describe("observer stage", () => {
  it("lights no mark before the event and every mark by the end", () => {
    expect(litCount(3, 0.1)).toBe(0);
    expect(litCount(3, 0.15)).toBe(1);
    expect(litCount(3, 0.8)).toBe(3);
  });

  it("spreads rows evenly", () => {
    expect(rowY(0, 3, 0, 90)).toBe(15);
    expect(rowY(2, 3, 0, 90)).toBe(75);
  });
});
