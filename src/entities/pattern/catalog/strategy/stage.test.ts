import { describe, expect, it } from "vitest";

import { editTone, litCount } from "@/entities/pattern/catalog/strategy/stage";

describe("strategy stage", () => {
  it("lights no cell before the change and every cell by the end", () => {
    expect(litCount(3, 0.1)).toBe(0);
    expect(litCount(3, 0.15)).toBe(1);
    expect(litCount(3, 0.8)).toBe(3);
  });

  it("turns edits to existing code red and new code blue once lit", () => {
    expect(editTone(true, true)).toBe("fail");
    expect(editTone(false, true)).toBe("probe");
    expect(editTone(true, false)).toBeUndefined();
  });
});
