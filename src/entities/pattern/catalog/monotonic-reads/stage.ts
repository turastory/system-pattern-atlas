import type { Read, Run } from "@/entities/pattern/catalog/monotonic-reads/simulation";
import type { Point } from "@/shared/sim/geometry";
import type { Tone } from "@/shared/sim/palette";

/*
 * Drawing helpers shared by the chapter scenes and the card thumbnail. Both plot a recorded case
 * against time: the primary's value as a dashed staircase and the reader's reads as a solid one,
 * with a red dot where a read went back.
 */

export interface PlotRow {
  /** Left end of the time axis and its width. */
  readonly x: number;
  readonly w: number;
  /** y of value 0 (bottom) and the step between values (upwards). */
  readonly base: number;
  readonly step: number;
  /** Recorded ms at the right end of the axis. */
  readonly spanMs: number;
}

export const plotX = (row: PlotRow, ms: number): number =>
  row.x + (Math.max(0, Math.min(ms, row.spanMs)) / row.spanMs) * row.w;
export const plotY = (row: PlotRow, value: number): number => row.base - value * row.step;

export const readTone = (read: Read): Tone => (read.back ? "fail" : "on");

/** Staircase of the primary's committed value from 0 to `ms`. */
export function writeSteps(run: Run, row: PlotRow, ms: number): Point[] {
  const points: Point[] = [[plotX(row, 0), plotY(row, 0)]];
  let value = 0;
  for (const write of run.writes) {
    if (write.at > ms) break;
    const x = plotX(row, write.at);
    points.push([x, plotY(row, value)], [x, plotY(row, write.value)]);
    value = write.value;
  }
  points.push([plotX(row, ms), plotY(row, value)]);
  return points;
}

/** Reads finished by `ms`. */
export const readsDone = (run: Run, ms: number): readonly Read[] =>
  run.reads.filter((read) => read.doneAt <= ms);

/** Staircase through the reader's finished reads, holding each value until the next or `ms`. */
export function readSteps(run: Run, row: PlotRow, ms: number): Point[] {
  const points: Point[] = [];
  for (const read of readsDone(run, ms)) {
    const x = plotX(row, read.doneAt);
    const previous = points.at(-1);
    if (previous) points.push([x, previous[1]]);
    points.push([x, plotY(row, read.value)]);
  }
  const last = points.at(-1);
  if (last) points.push([plotX(row, ms), last[1]]);
  return points;
}

/** Reads that waited for a replica to reach the floor, drawn as bars up to `ms`. */
export function waitBars(
  run: Run,
  ms: number,
): readonly { readonly n: number; readonly from: number; readonly to: number }[] {
  return run.reads
    .filter((read) => read.behindChecks > 0 && read.at <= ms)
    .map((read) => ({ n: read.n, from: read.at, to: Math.min(ms, read.doneAt) }));
}
