import type { PageRead, Trace } from "@/entities/pattern/catalog/covering-index/simulation";

/** Helpers shared by the story scenes and the card thumbnail. */

/** Left edge of each page when `count` pages of `width` with `gap` are centred on `center`. */
export function pageLefts(count: number, width: number, gap: number, center: number): number[] {
  const total = count * width + Math.max(0, count - 1) * gap;
  return Array.from({ length: count }, (_, index) => center - total / 2 + index * (width + gap));
}

/** The read shown at `time` (the last one is held), and whether the run has ended. */
export function readAt(
  trace: Trace,
  time: number,
  stepMs: number,
): { read: PageRead; index: number; ended: boolean } {
  const count = trace.reads.length;
  const index = Math.min(count - 1, Math.max(0, Math.floor(time / stepMs)));
  return { read: trace.reads[index]!, index, ended: time >= count * stepMs };
}
