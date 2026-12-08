import { describe, expect, it } from "vitest";

import { bugAt, gridCells, revealed, rowTop } from "@/entities/pattern/catalog/test-pyramid/stage";

const layout = { cx: 100, top: 10, cell: 10, gap: 2, rowGap: 6 };

describe("test-pyramid stage", () => {
  it("puts E2E on top and Unit at the bottom", () => {
    expect(rowTop("E2E", layout)).toBe(10);
    expect(rowTop("Service", layout)).toBe(26);
    expect(rowTop("Unit", layout)).toBe(42);
  });

  it("centres every row on the same axis", () => {
    const cells = gridCells("cone", layout);
    expect(cells).toHaveLength(17);
    const e2e = cells.filter((cell) => cell.test.level === "E2E");
    const left = e2e[0]?.x ?? 0;
    const right = (e2e.at(-1)?.x ?? 0) + layout.cell;
    expect((left + right) / 2).toBeCloseTo(layout.cx);
  });

  it("shows each bug for a quarter of the loop", () => {
    expect(bugAt(0)).toEqual({ bug: "cap", shown: 1 });
    expect(bugAt(0.3)).toEqual({ bug: "boundary", shown: 2 });
    expect(bugAt(0.6)).toEqual({ bug: "wiring", shown: 3 });
    expect(bugAt(1)).toEqual({ bug: "save", shown: 4 });
  });

  it("reveals nothing before the change and everything by the end", () => {
    expect(revealed(12, 0.1)).toBe(0);
    expect(revealed(12, 0.2)).toBe(1);
    expect(revealed(12, 0.85)).toBe(12);
  });
});
