import type { Outcome, SceneOp } from "@/entities/pattern/catalog/cap-theorem/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** Rough width of a label, enough to keep it inside the stage and off its neighbours. */
export function textWidth(text: string, size: number): number {
  let width = 0;
  for (const char of text) width += /[ㄱ-힝]/u.test(char) ? size : size * 0.6;
  return width;
}

/** Left x of each text laid out in one row from `start`, `gap` apart. */
export function rowStarts(
  texts: readonly string[],
  start: number,
  gap: number,
  size: number,
): number[] {
  return texts.map(
    (_, index) =>
      start + texts.slice(0, index).reduce((sum, text) => sum + textWidth(text, size) + gap, 0),
  );
}

/** Centre x of tick `tick` of `ticks` on a row from `x0` to `x1`. */
export function tickX(tick: number, ticks: number, x0: number, x1: number): number {
  return x0 + ((tick + 0.5) * (x1 - x0)) / ticks;
}

/** Left edge x of tick `tick`. */
export function tickEdge(tick: number, ticks: number, x0: number, x1: number): number {
  return x0 + (tick * (x1 - x0)) / ticks;
}

/** A request's tone: ink when answered right, amber when unanswered, red when it read stale. */
export function outcomeTone(outcome: Outcome): Tone {
  if (outcome === "unanswered") return "block";
  if (outcome === "stale") return "fail";
  return "on";
}

/** The text in a request's box: "+1" for an increment, "=n" for a read, "×" when unanswered. */
export function opText(op: SceneOp): string {
  if (!op.answered) return "×";
  return op.kind === "inc" ? "+1" : `=${op.value}`;
}
