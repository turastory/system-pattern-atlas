import type { Answer } from "@/entities/pattern/catalog/stale-while-revalidate/simulation";
import { STATE, toneColor } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** Latency drawn up to this many ms; a longer one is clipped. */
export const LATENCY_MAX_MS = 1_700;

/** x of run time `at` on an axis from `x0` to `x1` over [0, endMs], clamped. */
export function timeX(endMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / endMs)) * (x1 - x0);
}

/** Bar height for a latency on a chart `h` tall, clamped to LATENCY_MAX_MS. */
export function latencyHeight(ms: number, h: number): number {
  return Math.max(1.5, (Math.min(ms, LATENCY_MAX_MS) / LATENCY_MAX_MS) * h);
}

/** Colour of a request bar: grey from the fresh copy, blue stale, amber origin, red error. */
export function answerColor(answer: Answer): string {
  if (answer === "hit") return "#9aa0a8";
  if (answer === "stale") return STATE.probe.strong;
  if (answer === "origin") return STATE.block.strong;
  return toneColor("fail");
}

/** Seconds with one decimal, dropping ".0". */
export function secondsLabel(ms: number): string {
  return String(Number((ms / 1000).toFixed(1)));
}
