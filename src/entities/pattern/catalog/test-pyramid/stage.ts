/*
 * Layout and timing shared by the chapter scenes and the card thumbnail: one row of cells per
 * test level, E2E on top, each row centred on the same axis; bug scenes give each bug an equal
 * slice of the loop.
 */
import {
  BUGS,
  LEVELS,
  RECORDED,
  type Bug,
  type Level,
  type Suite,
  type TestFn,
} from "@/entities/pattern/catalog/test-pyramid/recordedRuns";

export interface Cell {
  readonly test: TestFn;
  readonly x: number;
  readonly y: number;
}

export interface GridLayout {
  readonly cx: number;
  readonly top: number;
  readonly cell: number;
  readonly gap: number;
  readonly rowGap: number;
  readonly cellH?: number;
}

/** Top edge of a level's row. */
export function rowTop(level: Level, layout: GridLayout): number {
  return layout.top + LEVELS.indexOf(level) * ((layout.cellH ?? layout.cell) + layout.rowGap);
}

/** Cells of a suite, one row per level, centred on `cx`. */
export function gridCells(suite: Suite, layout: GridLayout): Cell[] {
  const cells: Cell[] = [];
  for (const level of LEVELS) {
    const row = RECORDED.tests[suite].filter((test) => test.level === level);
    const width = row.length * (layout.cell + layout.gap) - layout.gap;
    row.forEach((test, index) =>
      cells.push({
        test,
        x: layout.cx - width / 2 + index * (layout.cell + layout.gap),
        y: rowTop(level, layout),
      }),
    );
  }
  return cells;
}

/** Which bug a bug scene shows at `share` (0 to 1) of its loop, and how many it has shown. */
export function bugAt(share: number): { readonly bug: Bug; readonly shown: number } {
  const index = Math.min(BUGS.length - 1, Math.floor(share * BUGS.length));
  return { bug: BUGS[index] ?? "cap", shown: index + 1 };
}

/** Share of the loop before a change lands; cells react after it. */
export const CHANGE_AT = 0.2;

/** How many of `count` items have appeared at `share`, from CHANGE_AT to 0.85 of the loop. */
export function revealed(count: number, share: number): number {
  if (share < CHANGE_AT) return 0;
  return Math.min(count, Math.floor(((share - CHANGE_AT) / (0.85 - CHANGE_AT)) * count) + 1);
}
