import type { Answer } from "@/entities/pattern/catalog/request-coalescing/simulation";
import { STATE, toneColor } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** x of run time `at` on an axis from `x0` to `x1` over [0, endMs], clamped. */
export function timeX(endMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / endMs)) * (x1 - x0);
}

/** Row centres for `count` rows filling [top, bottom], at most `maxStep` apart. */
export function rowY(index: number, count: number, top: number, bottom: number, maxStep: number) {
  const step = count <= 1 ? 0 : Math.min(maxStep, (bottom - top) / (count - 1));
  return top + index * step;
}

/** Colour of a request: amber when it made its own call, blue when it joined one, red on error. */
export function answerColor(answer: Answer): string {
  if (answer === "own") return STATE.block.strong;
  if (answer === "joined") return STATE.probe.strong;
  return toneColor("fail");
}

/** An origin call's colour: ink when it answered 200, red otherwise. */
export function callColor(isOk: boolean): string {
  return isOk ? "#1d1f23" : STATE.fail.strong;
}

/** Axis end: seconds with one decimal from 1 s up, ms below. */
export function axisLabel(ms: number): { readonly value: string; readonly unit: "s" | "ms" } {
  return ms >= 1000
    ? { value: String(Number((ms / 1000).toFixed(1))), unit: "s" }
    : { value: String(Math.round(ms)), unit: "ms" };
}
