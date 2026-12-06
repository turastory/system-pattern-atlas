import {
  decidedAtMs,
  isKept,
  type Strategy,
  type TraceItem,
  type TraceKind,
} from "@/entities/pattern/catalog/trace-sampling/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the stream scenes and the card thumbnail. */

/** Where a lane runs: traces enter at `from`, a decision sits at `gate` (head) or between
 * `bufferFrom` and `bufferTo` (tail), and kept traces end at `to`. */
export interface Lane {
  readonly from: number;
  readonly gate: number;
  readonly bufferFrom: number;
  readonly bufferTo: number;
  readonly to: number;
  /** Scene px per model ms outside the buffer. */
  readonly speed: number;
}

export interface Dot {
  readonly x: number;
  /** 1 while travelling, fading to 0 after a drop. */
  readonly opacity: number;
  readonly isStored: boolean;
}

const FADE_MS = 300;

/**
 * Where one trace's dot is at model time `now`, or null before it starts. Keep-all and head
 * dots travel at `speed`; a head drop fades at the gate. Tail dots cross the buffer in exactly
 * the strategy's wait, then a kept dot travels on and a dropped one fades.
 */
export function dotAt(item: TraceItem, strategy: Strategy, lane: Lane, now: number): Dot | null {
  const t = now - item.startMs;
  if (t < 0) return null;
  const kept = isKept(item, strategy);
  const travel = (fromX: number, ms: number) => fromX + ms * lane.speed;
  if (strategy.kind === "tail") {
    const reach = (lane.bufferFrom - lane.from) / lane.speed;
    if (t < reach) return { x: travel(lane.from, t), opacity: 1, isStored: false };
    const wait = decidedAtMs(item, strategy) - item.startMs;
    const inBuffer = t - reach;
    if (inBuffer < wait) {
      const x = lane.bufferFrom + ((lane.bufferTo - lane.bufferFrom) * inBuffer) / wait;
      return { x, opacity: 1, isStored: false };
    }
    return leave(kept, lane.bufferTo, inBuffer - wait, lane);
  }
  if (strategy.kind === "head") {
    const reach = (lane.gate - lane.from) / lane.speed;
    if (t < reach) return { x: travel(lane.from, t), opacity: 1, isStored: false };
    return leave(kept, lane.gate, t - reach, lane);
  }
  return leave(true, lane.from, t, lane);
}

function leave(kept: boolean, fromX: number, ms: number, lane: Lane): Dot {
  if (!kept) return { x: fromX, opacity: Math.max(0, 1 - ms / FADE_MS), isStored: false };
  const x = fromX + ms * lane.speed;
  return x >= lane.to
    ? { x: lane.to, opacity: 1, isStored: true }
    : { x, opacity: 1, isStored: false };
}

/** When every dot of `items` has been stored or dropped. */
export function settledAtMs(items: readonly TraceItem[], strategy: Strategy, lane: Lane): number {
  const last = items.at(-1)!;
  if (strategy.kind !== "tail") return last.startMs + (lane.to - lane.from) / lane.speed;
  const outside = lane.to - lane.from - (lane.bufferTo - lane.bufferFrom);
  return last.startMs + outside / lane.speed + strategy.waitMs;
}

export function kindTone(kind: TraceKind): Tone {
  return kind === "error" ? "fail" : kind === "slow" ? "block" : "on";
}

/** Bar length on a log axis from `min` to `max`, as a share of the axis. */
export function logShare(value: number, min: number, max: number): number {
  const clamped = Math.min(max, Math.max(min, value));
  return Math.log10(clamped / min) / Math.log10(max / min);
}
