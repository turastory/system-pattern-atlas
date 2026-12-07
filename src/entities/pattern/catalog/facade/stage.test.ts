import { describe, expect, it } from "vitest";

import { cellTone, litCount, rowY } from "@/entities/pattern/catalog/facade/stage";

describe("facade stage", () => {
  it("lights no cell before the change and every cell by the end", () => {
    expect(litCount(4, 0.1)).toBe(0);
    expect(litCount(4, 0.15)).toBe(1);
    expect(litCount(4, 0.8)).toBe(4);
  });

  it("turns touched cells red and untouched ones blue once lit", () => {
    expect(cellTone(true, true)).toBe("fail");
    expect(cellTone(false, true)).toBe("probe");
    expect(cellTone(true, false)).toBeUndefined();
  });

  it("spreads rows evenly", () => {
    expect(rowY(0, 4, 0, 80)).toBe(10);
    expect(rowY(3, 4, 0, 80)).toBe(70);
  });
});
