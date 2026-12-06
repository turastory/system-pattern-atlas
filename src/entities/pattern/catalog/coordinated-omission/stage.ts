import type { Bar } from "@/entities/pattern/catalog/coordinated-omission/simulation";
import { SLOW_MS } from "@/entities/pattern/catalog/coordinated-omission/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** How long a finished run stays on screen before the loop starts over, in ms. */
export const HOLD_MS = 2200;

export interface Strip {
  readonly x: number;
  readonly w: number;
  /** Baseline (0 ms) y. */
  readonly base: number;
  readonly h: number;
  readonly maxMs: number;
  readonly durationMs: number;
}

/** x of a time on the strip. */
export function stripX(strip: Strip, ms: number): number {
  return strip.x + (Math.min(ms, strip.durationMs) / strip.durationMs) * strip.w;
}

/** Height of a latency bar, at least `min` so a fast request still shows. */
export function barHeight(strip: Strip, latencyMs: number, min = 1): number {
  return Math.max(min, (Math.min(latencyMs, strip.maxMs) / strip.maxMs) * strip.h);
}

/** A bar's tone: blue when the correction added it, amber when slow, ink otherwise. */
export function barTone(bar: Bar): Tone {
  if (bar.isSynthetic) return "probe";
  return bar.latencyMs > SLOW_MS ? "block" : "on";
}
