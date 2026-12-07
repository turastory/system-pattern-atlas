import { describe, expect, it } from "vitest";

import { RUNS, runOf, type RunName } from "@/entities/pattern/catalog/on-call/simulation";
import { cellOf, PAGES_PER_CELL, toneOf } from "@/entities/pattern/catalog/on-call/stage";
import type { Page } from "@/snippets/on-call/oncall";

const page = (over: Partial<Page>): Page => ({
  atMin: 0,
  person: "A1",
  site: "seoul",
  localHour: 9,
  night: false,
  groupKey: "",
  ...over,
});

describe("on-call stage", () => {
  it("places a page at its day and Seoul hour", () => {
    expect(cellOf(page({ atMin: 0 }))).toEqual({ day: 0, hour: 9 });
    expect(cellOf(page({ atMin: 15 * 60 }))).toEqual({ day: 1, hour: 0 });
  });

  it("colours night pages red and the other site's pages blue", () => {
    expect(toneOf(page({ night: true }))).toBe("fail");
    expect(toneOf(page({}))).toBe("on");
    expect(toneOf(page({ site: "sao-paulo" }))).toBe("probe");
  });

  it("fits every page of a cell as its own tick, so the grid shows as many ticks as the counter", () => {
    const most = (name: RunName) => {
      const perCell = new Map<number, number>();
      for (const item of runOf(name).pages) {
        const cell = cellOf(item);
        const key = cell.day * 24 + cell.hour;
        perCell.set(key, (perCell.get(key) ?? 0) + 1);
      }
      return Math.max(...perCell.values());
    };
    for (const name of Object.keys(RUNS) as RunName[])
      expect(most(name), name).toBeLessThanOrEqual(PAGES_PER_CELL);
    expect(most("noisy")).toBe(PAGES_PER_CELL);
  });
});
