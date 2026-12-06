import { MUTED, STATE, toneColor } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** What a mark shows: who answered the user, or how a copy compared. */
export type Mark = "v1" | "v2" | "wrong" | "match" | "mismatch";

/** Grey for v1 and matching copies, blue for v2 serving users, red for a wrong answer. */
export function markColor(mark: Mark): string {
  if (mark === "v1" || mark === "match") return MUTED;
  if (mark === "v2") return STATE.probe.strong;
  return toneColor("fail");
}

/** x of run time `at` on an axis from `x0` to `x1` over [0, endMs], clamped. */
export function timeX(endMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / endMs)) * (x1 - x0);
}

/** y of a latency on an axis whose top `top` is `maxMs`; values above it sit on the top. */
export function latencyY(ms: number, maxMs: number, top: number, bottom: number): number {
  return bottom - (Math.min(ms, maxMs) / maxMs) * (bottom - top);
}

/** Milliseconds with one decimal and the unit, as the scenes print them. */
export function formatMs(ms: number): string {
  return `${ms.toFixed(1)}ms`;
}
