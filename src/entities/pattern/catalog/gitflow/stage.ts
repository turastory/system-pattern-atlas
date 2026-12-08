import type { GraphStep, Lane } from "@/entities/pattern/catalog/gitflow/simulation";

/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: steps run left to right at
 * equal spacing, each lane is a row, a commit off another lane starts with a diagonal from that
 * lane, and a merge is a diagonal from the source lane's last point to the target lane.
 */

export interface Point {
  readonly x: number;
  readonly y: number;
}
export interface Placed {
  readonly step: GraphStep;
  readonly index: number;
  readonly at: Point;
  /** Where the connector into this step starts, when it comes from another lane. */
  readonly from?: Point;
}

export function layout(
  steps: readonly GraphStep[],
  laneY: (lane: Lane) => number,
  x0: number,
  x1: number,
): Placed[] {
  const dx = (x1 - x0) / Math.max(1, steps.length - 1);
  const last: Partial<Record<Lane, Point>> = {};
  return steps.map((step, index) => {
    const at = { x: x0 + dx * index, y: laneY(step.lane) };
    let from: Point | undefined;
    if (step.from && step.kind === "merge") from = last[step.from];
    else if (step.from) from = { x: at.x - dx * 0.7, y: laneY(step.from) };
    last[step.lane] = at;
    return { step, index, at, from };
  });
}

/** How many steps of `count` are drawn at `share` of the play time (all of them at the end). */
export function shownAt(share: number, count: number): number {
  return Math.min(count, Math.floor(share * count) + 1);
}
