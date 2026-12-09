/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: the nine functions in a grid
 * (columns are domains, rows are layers), team bands behind them, and dependencies as lines that
 * bend around a node they would cross.
 */
import {
  DOMAINS,
  LAYERS,
  domainOf,
  layerOf,
  type Dep,
  type Fn,
} from "@/entities/pattern/catalog/conways-law/recordedRuns";
import type { EdgeKind } from "@/entities/pattern/catalog/conways-law/simulation";
import type { Tone } from "@/shared/sim/palette";

export interface Grid {
  /** Centre of the first column and row, and the spacing between centres. */
  readonly x0: number;
  readonly y0: number;
  readonly dx: number;
  readonly dy: number;
  /** Node size. */
  readonly w: number;
  readonly h: number;
}

export const SCENE_GRID: Grid = { x0: 52, y0: 58, dx: 82, dy: 52, w: 58, h: 24 };
export const THUMB_GRID: Grid = { x0: 40, y0: 22, dx: 48, dy: 34, w: 34, h: 16 };

export function center(grid: Grid, fn: Fn): { readonly x: number; readonly y: number } {
  return {
    x: grid.x0 + DOMAINS.indexOf(domainOf(fn)) * grid.dx,
    y: grid.y0 + LAYERS.indexOf(layerOf(fn)) * grid.dy,
  };
}

/** SVG path of a dependency, from the edge of one node to the edge of the other. */
export function edgePath(grid: Grid, [from, to]: Dep): string {
  const a = center(grid, from);
  const b = center(grid, to);
  const cols = Math.round((b.x - a.x) / grid.dx);
  const rows = Math.round((b.y - a.y) / grid.dy);
  if (rows === 0) {
    const sx = Math.sign(cols);
    if (Math.abs(cols) === 1)
      return `M${a.x + (sx * grid.w) / 2} ${a.y} L${b.x - (sx * grid.w) / 2} ${b.y}`;
    // Skips a column: bend below the row, between it and the next one.
    const cy = a.y + grid.dy * 0.7;
    return `M${a.x} ${a.y + grid.h / 2} Q${(a.x + b.x) / 2} ${cy} ${b.x} ${b.y + grid.h / 2}`;
  }
  if (cols === 0) {
    const sy = Math.sign(rows);
    if (Math.abs(rows) === 1)
      return `M${a.x} ${a.y + (sy * grid.h) / 2} L${b.x} ${b.y - (sy * grid.h) / 2}`;
    // Skips a row: bend to the right of the column.
    const cx = a.x + grid.w + 16;
    return `M${a.x + grid.w / 2} ${a.y} Q${cx} ${(a.y + b.y) / 2} ${b.x + grid.w / 2} ${b.y}`;
  }
  return `M${a.x} ${a.y} L${b.x} ${b.y}`;
}

/** End point of a dependency (the callee side), for the dot that marks the direction. */
export function edgeEnd(grid: Grid, [from, to]: Dep): { readonly x: number; readonly y: number } {
  const path = edgePath(grid, [from, to]);
  const nums = path.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [0, 0];
  return { x: nums[nums.length - 2] ?? 0, y: nums[nums.length - 1] ?? 0 };
}

export const KIND_TONE: Record<EdgeKind, Tone> = {
  internal: "idle",
  interface: "probe",
  detour: "block",
  mismatch: "block",
  violation: "fail",
};

/** How many of `count` edges have appeared at `share` (0 to 1) of the loop. */
export function shownCount(count: number, share: number, start = 0.15, end = 0.75): number {
  if (share < start) return 0;
  return Math.min(count, Math.floor(((share - start) / (end - start)) * count) + 1);
}
