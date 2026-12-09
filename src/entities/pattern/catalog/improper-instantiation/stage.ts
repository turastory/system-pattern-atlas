import { FAINT, STATE } from "@/shared/sim/palette";

import type { CellState } from "@/entities/pattern/catalog/improper-instantiation/simulation";

/** Cell colours: amber for a new connection, blue for reuse, grey for a closed one. */
export const CELL_FILL: Record<Exclude<CellState, "pending">, string> = {
  new: STATE.block.strong,
  reused: STATE.probe.strong,
  closed: FAINT,
};

/** Top-left corner of cell `index` in a grid of `columns` cells of `size` with `gap` between. */
export function cellXY(
  index: number,
  columns: number,
  size: number,
  gap: number,
): { readonly x: number; readonly y: number } {
  return { x: (index % columns) * (size + gap), y: Math.floor(index / columns) * (size + gap) };
}

/** How many of `total` cells are filled at `share` of the loop. */
export const filledCells = (total: number, share: number): number =>
  Math.floor(Math.min(1, Math.max(0, share)) * total + 1e-9);

/** 1523590 ns becomes "1.52 ms"; 50663 ns becomes "51 µs". */
export function nsLabel(ns: number): string {
  if (ns >= 1_000_000) return `${(ns / 1_000_000).toFixed(2)} ms`;
  return `${Math.round(ns / 1000)} µs`;
}

/** 1000 becomes "1,000". */
export const grouped = (value: number): string => value.toLocaleString("en-US");
