import type {
  BandKind,
  OpPhase,
  TimelineOp,
  TimelineScene,
} from "@/entities/pattern/catalog/semi-sync-replication/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** x of run time `at` on a timeline from `x0` to `x1`, clamped to the drawn window. */
export function timeX(scene: TimelineScene, at: number, x0: number, x1: number): number {
  const share = (at - scene.startMs) / (scene.endMs - scene.startMs);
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

/** A running statement stays ink; once answered it takes its recorded tone. */
export function opTone(op: TimelineOp, phase: OpPhase): Tone {
  return phase === "done" ? op.tone : "on";
}

/** Bands: a dead source is red, a paused or cut-off replica and an async source amber. */
export function bandTone(kind: BandKind): "fail" | "block" {
  return kind === "killed" ? "fail" : "block";
}

/** Milliseconds shown at the end of the time axis. */
export function spanLabel(scene: TimelineScene): string {
  return String(Math.round(scene.endMs - scene.startMs));
}

/** Width of a bar for `ms` when the slowest bar of the chart is `widest` wide. */
export function barWidth(ms: number, maxMs: number, widest: number): number {
  return maxMs <= 0 ? 0 : (ms / maxMs) * widest;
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
