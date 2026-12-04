import type { COPY } from "@/entities/pattern/catalog/time-ordered-id/copy";
import {
  fillPercent,
  outOfOrder,
  promisesOrder,
  type State,
  type Trace,
} from "@/entities/pattern/catalog/time-ordered-id/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the story scenes and the card thumbnail. */

type Copy = (typeof COPY)["ko" | "en"];

/** Left edge of each page when `count` pages of `width` with `gap` are centred on `center`. */
export function pageLefts(count: number, width: number, gap: number, center: number): number[] {
  const total = count * width + Math.max(0, count - 1) * gap;
  return Array.from({ length: count }, (_, index) => center - total / 2 + index * (width + gap));
}

/** Which page holds the id made `order`th, or -1. */
export function pageOf(state: State, order: number): number {
  return state.pages.findIndex((page) => page.some((id) => id.order === order));
}

/** Tone of one slot: red when the id jumped ahead of an earlier one and the scheme promised order. */
export function slotTone(state: State, trace: Trace, order: number): Tone {
  if (!promisesOrder(trace.params.scheme)) return "on";
  return outOfOrder(state).has(order) ? "fail" : "on";
}

/** What the finished run shows. */
export function outcomeOf(trace: Trace, end: State, copy: Copy): { text: string; tone: Tone } {
  const fill = fillPercent(end, trace.params.pageCapacity);
  const ordered = promisesOrder(trace.params.scheme);
  const out = outOfOrder(end).size;
  const text = copy.outcome(end.pages.length, fill, ordered ? out : null);
  if (ordered && out > 0) return { text, tone: "fail" };
  if (fill < 80) return { text, tone: "block" };
  return { text, tone: "on" };
}
