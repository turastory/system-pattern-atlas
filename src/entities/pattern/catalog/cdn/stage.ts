import type { Answer } from "@/entities/pattern/catalog/cdn/simulation";
import { STATE, toneColor } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** TTFB drawn up to this many ms; a longer one is clipped. */
export const TTFB_MAX_MS = 250;

/** x of run time `at` on an axis from `x0` to `x1` over [0, endMs], clamped. */
export function timeX(endMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / endMs)) * (x1 - x0);
}

/** Bar height for a TTFB on a chart `h` tall, clamped to TTFB_MAX_MS. */
export function ttfbHeight(ms: number, h: number): number {
  return Math.max(1.5, (Math.min(ms, TTFB_MAX_MS) / TTFB_MAX_MS) * h);
}

/** Colour of a request: blue from the edge, light blue via the shield, amber origin, red old. */
export function answerColor(answer: Answer): string {
  if (answer === "hit") return STATE.probe.strong;
  if (answer === "shield") return "#93a9ef";
  if (answer === "miss") return STATE.block.strong;
  return toneColor("fail");
}

/** Top-left corner of cell `index` in a block of `cols` columns with `pitch` units per cell. */
export function cellXY(
  index: number,
  cols: number,
  pitch: number,
  x0: number,
  y0: number,
): { readonly x: number; readonly y: number } {
  return { x: x0 + (index % cols) * pitch, y: y0 + Math.floor(index / cols) * pitch };
}
