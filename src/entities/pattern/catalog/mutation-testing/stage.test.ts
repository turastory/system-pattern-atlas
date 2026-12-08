import { describe, expect, it } from "vitest";

import {
  cellX,
  litCount,
  mutantTone,
  shortCode,
} from "@/entities/pattern/catalog/mutation-testing/stage";

describe("mutation-testing stage", () => {
  it("lights no mutant before the start and every mutant by the end", () => {
    expect(litCount(29, 0.05)).toBe(0);
    expect(litCount(29, 0.1)).toBe(1);
    expect(litCount(29, 0.8)).toBe(29);
  });

  it("colours survivors red and killed mutants grey", () => {
    expect(mutantTone("Survived")).toBe("fail");
    expect(mutantTone("Killed")).toBe("on");
  });

  it("keeps a row of ten cells inside the scene", () => {
    expect(cellX(228, 9, 10, 346) + 9).toBeLessThanOrEqual(346);
    expect(cellX(228, 1, 2, 346)).toBe(240);
  });

  it("cuts long code lines", () => {
    expect(shortCode("a".repeat(50))).toHaveLength(38);
    expect(shortCode("short")).toBe("short");
  });
});
