import { INK, STATE, WIRE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. THUMB holds the model's two
 * thumbnail runs so the card does not load the model; stage.test.ts checks them against it.
 */
export const THUMB = {
  items: 8,
  /** Each small call's [start, end] in ms, one after another. */
  oneByOne: Array.from({ length: 8 }, (_, i) => [i * 2.1, (i + 1) * 2.1] as const),
  together: [0, 2.8] as const,
  axisMs: 16.8,
} as const;

/** Ink for one batched call, amber for the per-item calls that pile up. */
export const BATCH_COLOR = INK;
export const CHATTY_COLOR = STATE.block.strong;
export const EMPTY_COLOR = WIRE;

/** How much of a call [start, end] has happened by `nowMs`, from 0 to 1. */
export function callShare(startMs: number, endMs: number, nowMs: number): number {
  if (nowMs <= startMs) return 0;
  if (nowMs >= endMs) return 1;
  return (nowMs - startMs) / (endMs - startMs);
}

/** 140.475 becomes "140.5", 0.126 stays "0.126". */
export const shortMs = (ms: number): string =>
  ms >= 100 ? ms.toFixed(1) : ms >= 1 ? String(Math.round(ms * 1000) / 1000) : String(ms);
