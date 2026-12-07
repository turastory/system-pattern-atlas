import { describe, expect, it } from "vitest";

import { cellTone, litCount, rowY } from "@/entities/pattern/catalog/law-of-demeter/stage";

describe("law-of-demeter stage", () => {
  it("lights no cell before the change and every cell by the end", () => {
    expect(litCount(5, 0.1)).toBe(0);
    expect(litCount(5, 0.15)).toBe(1);
    expect(litCount(5, 0.8)).toBe(5);
  });

  it("turns touched cells red and untouched ones blue once lit", () => {
    expect(cellTone(true, true)).toBe("fail");
    expect(cellTone(false, true)).toBe("probe");
    expect(cellTone(true, false)).toBeUndefined();
  });

  it("spreads rows evenly", () => {
    expect(rowY(0, 5, 0, 100)).toBe(10);
    expect(rowY(4, 5, 0, 100)).toBe(90);
  });
});
