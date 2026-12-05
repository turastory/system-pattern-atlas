import type { MarkTone } from "@/entities/pattern/catalog/write-through/simulation";
import { STATE, toneColor } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** x of run time `at` on a timeline from `x0` to `x1` over [0, endMs], clamped. */
export function timeX(endMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / endMs)) * (x1 - x0);
}

/** Stroke of a tick: ink for healthy activity, the state colour otherwise. */
export function tickColor(tone: MarkTone): string {
  return tone === "on" ? toneColor("on") : STATE[tone].strong;
}

/** Seconds shown at the end of the time axis, one decimal. */
export function secondsLabel(endMs: number): string {
  return (endMs / 1000).toFixed(1);
}
