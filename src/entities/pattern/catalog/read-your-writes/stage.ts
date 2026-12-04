import type { Read, Run } from "@/entities/pattern/catalog/read-your-writes/simulation";
import type { Tone } from "@/shared/sim/palette";

/*
 * Drawing helpers shared by the chapter scenes and the card thumbnail. Both draw a recorded case
 * on a time strip: the user's write on the primary, the moment replica r2 shows it, the user's
 * reads (filled ink when they returned v1, red when they returned v0) and, in the lsn cases, the
 * wait while the user checks r2's replay position.
 */

/** A time strip: left end, width and the recorded ms at its right end. */
export interface Strip {
  readonly x: number;
  readonly w: number;
  readonly spanMs: number;
}

export const stripX = (strip: Strip, ms: number): number =>
  strip.x + (Math.max(0, Math.min(ms, strip.spanMs)) / strip.spanMs) * strip.w;

export const readTone = (read: Read): Tone => (read.fresh ? "on" : "fail");

/** Reads that have started by `ms`. */
export const readsStarted = (run: Run, ms: number): readonly Read[] =>
  run.reads.filter((read) => read.at <= ms);

/** The check bar drawn so far: from its start to `ms` or its end, whichever is first. */
export function checkSpan(
  run: Run,
  ms: number,
): { readonly from: number; readonly to: number } | null {
  if (!run.check || ms < run.check.from) return null;
  return { from: run.check.from, to: Math.min(ms, run.check.to) };
}

/** Recorded ms as a short label: "0.3s", "1.5s". */
export const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)}s`;
