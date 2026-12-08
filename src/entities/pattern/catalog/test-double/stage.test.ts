import { describe, expect, it } from "vitest";

import { cellTone, litCount } from "@/entities/pattern/catalog/test-double/stage";

describe("test-double stage", () => {
  it("lights no cell before the run and every cell by the end", () => {
    expect(litCount(13, 0.1)).toBe(0);
    expect(litCount(13, 0.15)).toBe(1);
    expect(litCount(13, 0.8)).toBe(13);
  });

  it("turns failed cells red and passed ones ink once lit", () => {
    expect(cellTone(true, true)).toBe("fail");
    expect(cellTone(false, true)).toBe("on");
    expect(cellTone(true, false)).toBeUndefined();
  });
});
