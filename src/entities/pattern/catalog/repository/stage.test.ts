import { describe, expect, it } from "vitest";

import { cellTone, gridAt, litCount } from "@/entities/pattern/catalog/repository/stage";

describe("repository stage", () => {
  it("lights no cell before the change and every cell by the end", () => {
    expect(litCount(6, 0.1)).toBe(0);
    expect(litCount(6, 0.15)).toBe(1);
    expect(litCount(51, 0.8)).toBe(51);
  });

  it("turns touched cells red and untouched ones blue once lit", () => {
    expect(cellTone(true, true)).toBe("fail");
    expect(cellTone(false, true)).toBe("probe");
    expect(cellTone(true, false)).toBeUndefined();
  });

  it("lays statement cells out in rows", () => {
    expect(gridAt(0, 17, [10, 20], 6)).toEqual([10, 20]);
    expect(gridAt(18, 17, [10, 20], 6)).toEqual([16, 26]);
  });
});
