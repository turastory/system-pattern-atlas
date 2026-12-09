import type { SceneRun } from "@/entities/pattern/catalog/pacelc/simulation";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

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

/** x of run time `at` (ms) on a window of `endMs` drawn from `x0` to `x1`. */
export function timeX(at: number, endMs: number, x0: number, x1: number): number {
  return x0 + (Math.min(endMs, Math.max(0, at)) / endMs) * (x1 - x0);
}

/** The point `share` (0 to 1) of the way from (x1, y1) to (x2, y2). */
export function along(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  share: number,
): readonly [number, number] {
  const s = Math.min(1, Math.max(0, share));
  return [x1 + (x2 - x1) * s, y1 + (y2 - y1) * s];
}

/** What a scene's counters say: the first write's and first read's latency, and stale reads. */
export function sceneNumbers(run: SceneRun) {
  const write = run.writes[0]!;
  const read = run.reads[0];
  return {
    writeMs: Math.round(write.ackedAt - write.invokedAt),
    readMs: read ? Math.round(read.respondedAt - read.invokedAt) : undefined,
    stale: run.reads.filter((r) => r.stale).length,
    reads: run.reads.length,
    /** Delay from the leader applying the first write to each follower applying it. */
    lagMs: write.appliedAt.slice(1).map((at) => Math.round(at - write.appliedAt[0]!)),
  };
}
