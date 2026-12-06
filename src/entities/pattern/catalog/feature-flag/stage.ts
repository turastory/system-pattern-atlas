import type { FlagRequest } from "@/entities/pattern/catalog/feature-flag/simulation";
import { MUTED, STATE, toneColor } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** What a request's dot shows: the path that answered, or an error. */
export type Mark = "old" | "new" | "error";

export function markOf(request: Pick<FlagRequest, "status" | "variant">): Mark {
  if (request.status >= 500) return "error";
  return request.variant;
}

/** Grey for the old path, blue for the new one, red for an error. */
export function markColor(mark: Mark): string {
  if (mark === "old") return MUTED;
  if (mark === "new") return STATE.probe.strong;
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

/** Microseconds as the scenes print them: µs below 1 ms, ms with one decimal above. */
export function formatUs(us: number): string {
  return us < 1000 ? `${Math.round(us)}µs` : `${(us / 1000).toFixed(1)}ms`;
}
