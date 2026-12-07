import { describe, expect, it } from "vitest";

import { cellTone, historyAt, litCount, rowY } from "@/entities/pattern/catalog/command/stage";

describe("command stage", () => {
  it("lights no cell before the change and every cell by the end", () => {
    expect(litCount(3, 0.1)).toBe(0);
    expect(litCount(3, 0.15)).toBe(1);
    expect(litCount(3, 0.8)).toBe(3);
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

  it("executes every command before undoing them all", () => {
    expect(historyAt(4, 0)).toEqual({ executed: 0, undone: 0 });
    expect(historyAt(4, 0.2)).toEqual({ executed: 2, undone: 0 });
    expect(historyAt(4, 0.44)).toEqual({ executed: 4, undone: 0 });
    expect(historyAt(4, 0.45)).toEqual({ executed: 4, undone: 1 });
    expect(historyAt(4, 1)).toEqual({ executed: 4, undone: 4 });
  });
});
