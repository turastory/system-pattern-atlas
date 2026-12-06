/**
 * Shapes of the recorded cache runs and the drawing helpers shared by the story scenes and the
 * card thumbnail. The read-through entry draws its runs with the same shapes and views.
 */

export type MarkTone = "on" | "fail" | "block" | "probe";

/** What a lane stands for; decides its chip colour. */
export type LaneRole = "client" | "cache" | "store";

export interface RunLane {
  /** Node name in the recorded rows (R, W, R1...) or a server (redis, cache, pg). */
  readonly id: string;
  readonly role: LaneRole;
}

/** The value a cache key or a database row holds over a time range. */
export interface ValueSpan {
  readonly lane: string;
  readonly from: number;
  readonly to: number;
  readonly label: string;
  /** on: matches the database. fail: older than the database. probe: the new value. block: a lease. */
  readonly tone: MarkTone;
}

/** A point on a lane: a read, a write, a reply. */
export interface Mark {
  readonly lane: string;
  readonly at: number;
  readonly tone: MarkTone;
  /** Text shown above or below the tick; repeated reads have none. */
  readonly text?: string;
}

/** A run drawn on lanes over time. */
export interface LanesRun {
  readonly kind: "lanes";
  readonly run: string;
  readonly lanes: readonly RunLane[];
  readonly spans: readonly ValueSpan[];
  readonly marks: readonly Mark[];
  readonly endMs: number;
  /** When the database got the new value, and when a reader first saw it. */
  readonly staleFrom: number;
  readonly staleTo: number;
}

/** Hit ratio per group of reads, as a bar chart. */
export interface BarsRun {
  readonly kind: "bars";
  readonly run: string;
  readonly ratios: readonly number[];
  readonly perBar: number;
  readonly hitP50: string;
  readonly missP50: string;
  readonly dbCalls: number;
}

/** Many readers of one cold key: one row per database query, or per reader waiting on one. */
export interface BurstRun {
  readonly kind: "burst";
  readonly run: string;
  readonly rows: readonly {
    readonly kind: "load" | "wait";
    readonly from: number;
    readonly to: number;
  }[];
  readonly endMs: number;
  readonly dbCalls: number;
}

export type CacheRun = LanesRun | BarsRun | BurstRun;

/** Values a key held, from events in time order (null: the key was gone). */
export function valueSpans(
  lane: string,
  events: readonly { readonly at: number; readonly value: string | null }[],
  endMs: number,
  change: { readonly at: number; readonly value: string },
): ValueSpan[] {
  const spans: ValueSpan[] = [];
  events.forEach((event, index) => {
    if (event.value === null) return;
    const to = events[index + 1]?.at ?? endMs;
    const push = (from: number, until: number, tone: MarkTone) => {
      if (until > from) spans.push({ lane, from, to: until, label: event.value!, tone });
    };
    if (event.value === change.value) push(event.at, to, "probe");
    else {
      push(event.at, Math.min(to, change.at), "on");
      push(Math.max(event.at, change.at), to, "fail");
    }
  });
  return spans;
}

/** Tone of a read that returned `value` at `at`: old after the change is stale. */
export function readTone(value: string, at: number, change: { at: number; value: string }) {
  if (value === change.value) return "probe" as const;
  return at >= change.at ? ("fail" as const) : ("on" as const);
}

/** x of run time `at` on a timeline from `x0` to `x1` over [0, endMs], clamped. */
export function timeX(endMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / endMs)) * (x1 - x0);
}

/** Lane centres from `top` to `bottom`, evenly spaced. */
export function laneYs(count: number, top: number, bottom: number): readonly number[] {
  if (count <= 1) return [top];
  const step = (bottom - top) / (count - 1);
  return Array.from({ length: count }, (_, index) => top + index * step);
}

/** A label to place above or below its tick: centre x, width and the y of each side. */
export interface LabelSlot {
  readonly x: number;
  readonly width: number;
  readonly above: number;
  readonly below: number;
}

/**
 * Side of each label, for labels of every lane in time order: above unless it would overlap a label
 * already placed (on any lane), then below. When both sides are taken, a label already placed that
 * blocks one side moves to its own other side if that is free. `height` is the text height.
 */
export function labelSides(items: readonly LabelSlot[], height: number): ("above" | "below")[] {
  const sides: ("above" | "below")[] = [];
  const yOf = (index: number, side: "above" | "below") =>
    side === "above" ? items[index]!.above : items[index]!.below;
  const hits = (i: number, iy: number, j: number, jy: number) => {
    const a = items[i]!;
    const b = items[j]!;
    return (
      a.x + a.width / 2 + 3 > b.x - b.width / 2 &&
      a.x - a.width / 2 < b.x + b.width / 2 + 3 &&
      Math.abs(iy - jy) < height + 3
    );
  };
  const blockers = (i: number, y: number, skip = -1) =>
    sides.flatMap((side, j) => (j !== skip && j !== i && hits(i, y, j, yOf(j, side)) ? [j] : []));
  const other = (side: "above" | "below") => (side === "above" ? "below" : "above");
  items.forEach((_, i) => {
    for (const side of ["above", "below"] as const)
      if (blockers(i, yOf(i, side)).length === 0) {
        sides.push(side);
        return;
      }
    for (const side of ["above", "below"] as const) {
      const [j, ...rest] = blockers(i, yOf(i, side));
      if (j === undefined || rest.length > 0) continue;
      const moved = other(sides[j]!);
      if (blockers(j, yOf(j, moved), j).length === 0 && !hits(j, yOf(j, moved), i, yOf(i, side))) {
        sides[j] = moved;
        sides.push(side);
        return;
      }
    }
    sides.push("above");
  });
  return sides;
}

/** Scene loop: the run plays over `playMs` whatever its real length, then holds the end. */
export const SCENE_TIMING = { playMs: 5_600, holdMs: 2_600 } as const;

/** Run time shown at `elapsed` ms into the loop. */
export function runTimeAt(endMs: number, elapsed: number, playMs: number = SCENE_TIMING.playMs) {
  return Math.min(1, elapsed / playMs) * endMs;
}

/** Seconds (or ms under one second) shown at the end of a time axis. */
export function axisEnd(endMs: number): { value: string; unit: "s" | "ms" } {
  return endMs >= 1000
    ? { value: (endMs / 1000).toFixed(1), unit: "s" }
    : { value: endMs.toFixed(0), unit: "ms" };
}
