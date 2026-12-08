import { describe, expect, it } from "vitest";

import {
  cellWidth,
  cellX,
  litCount,
  PHASE_TONE,
} from "@/entities/pattern/catalog/test-driven-development/stage";

describe("test-driven-development stage", () => {
  it("lights no cell at the start and every cell by the end", () => {
    expect(litCount(17, 0)).toBe(0);
    expect(litCount(17, 0.01)).toBe(1);
    expect(litCount(17, 1)).toBe(17);
  });

  it("tones red, green and refactor commits apart", () => {
    expect(new Set([PHASE_TONE.red, PHASE_TONE.green, PHASE_TONE.refactor]).size).toBe(3);
  });

  it("spreads cells from edge to edge", () => {
    expect(cellX(0, 4, 0, 100, 4)).toBe(0);
    expect(cellX(3, 4, 0, 100, 4) + cellWidth(4, 0, 100, 4)).toBe(100);
  });
});
