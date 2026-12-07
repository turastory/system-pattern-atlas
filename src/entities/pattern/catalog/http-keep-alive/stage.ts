import type { Outcome } from "@/entities/pattern/catalog/http-keep-alive/simulation";
import { STATE, toneColor } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** x of run time `at` on an axis from `x0` to `x1` over [0, endMs], clamped. */
export function timeX(endMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / endMs)) * (x1 - x0);
}

/** Bar height for a latency on a chart `h` tall that shows up to `maxMs`. */
export function latencyHeight(ms: number, maxMs: number, h: number): number {
  return Math.max(1.5, (Math.min(ms, maxMs) / maxMs) * h);
}

/** Colour of a request: blue over a pooled connection, amber when it opened one, red failed. */
export function outcomeColor(outcome: Outcome): string {
  if (outcome === "reused") return STATE.probe.strong;
  if (outcome === "opened") return STATE.block.strong;
  if (outcome === "resent") return "#f3c66b";
  return toneColor("fail");
}
