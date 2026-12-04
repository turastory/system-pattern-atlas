import type {
  History,
  HistoryVerdict,
  OpPhase,
  TimelineOp,
} from "@/entities/pattern/catalog/linearizability/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** x of run time `t` on a timeline from `x0` to `x1`. */
export function timeX(history: History, t: number, x0: number, x1: number): number {
  const share = (t - history.startMs) / (history.endMs - history.startMs);
  return x0 + Math.min(1, Math.max(0, share)) * (x1 - x0);
}

/** Rough width of a label, enough to keep it inside the stage and off its neighbours. */
export function textWidth(text: string, size: number): number {
  let width = 0;
  for (const char of text) width += /[ㄱ-힝]/u.test(char) ? size : size * 0.6;
  return width;
}

/** The centre of a label of `width` near `x`, moved inside [min, max]. */
export function clampCenter(x: number, width: number, min: number, max: number): number {
  return Math.min(max - width / 2, Math.max(min + width / 2, x));
}

/**
 * Where each op's label goes: above its bar, or below when the previous op on the same lane
 * already took the space above (alternating), so labels of back-to-back statements don't meet.
 */
export function labelSides(history: History): ReadonlyMap<string, "above" | "below"> {
  const sides = new Map<string, "above" | "below">();
  const count = new Map<string, number>();
  for (const op of [...history.ops].sort((a, b) => a.invokedAt - b.invokedAt)) {
    const seen = count.get(op.lane) ?? 0;
    sides.set(op.id, seen % 2 === 0 ? "above" : "below");
    count.set(op.lane, seen + 1);
  }
  return sides;
}

/**
 * The bar's tone: grey for statements that don't touch the register, ink for register ops,
 * red for a stale read once it answered, amber for a read that failed. A read still running
 * stays ink.
 */
export function opTone(op: TimelineOp, phase: OpPhase, verdict: HistoryVerdict): Tone {
  if (op.kind === "other") return "idle";
  if (phase !== "done") return "on";
  if (op.failed) return "block";
  return verdict.stale.has(op.id) ? "fail" : "on";
}

/** Milliseconds shown at the end of the time axis: whole numbers above 100, one decimal below. */
export function spanLabel(history: History): string {
  const span = history.endMs - history.startMs;
  return span >= 100 ? String(Math.round(span)) : span.toFixed(1);
}
