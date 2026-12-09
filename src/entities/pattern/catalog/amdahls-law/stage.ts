/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: speedup charts with
 * processors on x and speedup on y, revealed from left to right over the first part of the loop.
 */
import type { Point } from "@/snippets/amdahls-law/amdahl";

export interface ChartFrame {
  readonly x0: number;
  readonly x1: number;
  /** Bottom of the plot (speedup 0). */
  readonly y0: number;
  /** Top of the plot (speedup maxY). */
  readonly y1: number;
  readonly maxN: number;
  readonly maxY: number;
}

/** x of n processors; n runs from 1 at x0 to maxN at x1. */
export const chartX = (n: number, frame: ChartFrame): number =>
  frame.x0 + ((frame.x1 - frame.x0) * (n - 1)) / (frame.maxN - 1);

/** y of a speedup, capped at maxY. */
export const chartY = (value: number, frame: ChartFrame): number =>
  frame.y0 - ((frame.y0 - frame.y1) * Math.min(value, frame.maxY)) / frame.maxY;

export function linePath(points: readonly Point[], frame: ChartFrame): string {
  return points
    .map(
      (point, index) =>
        `${index === 0 ? "M" : "L"}${chartX(point.n, frame)},${chartY(point.speedup, frame)}`,
    )
    .join(" ");
}

/** Share of the loop by which the whole chart is drawn. */
export const REVEAL_UNTIL = 0.5;

/** The largest n drawn at `share` of the loop: 1 at the start, maxN by REVEAL_UNTIL. */
export function revealed(share: number, maxN: number): number {
  return 1 + (maxN - 1) * Math.min(1, Math.max(0, share / REVEAL_UNTIL));
}
