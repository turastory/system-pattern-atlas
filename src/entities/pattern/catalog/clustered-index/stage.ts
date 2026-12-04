import type { Frame, Trace } from "@/entities/pattern/catalog/clustered-index/simulation";

/** Helpers shared by the story scenes and the card thumbnail. */

/** Left edge of each page when `count` pages of `width` with `gap` are centred on `center`. */
export function pageLefts(count: number, width: number, gap: number, center: number): number[] {
  const total = count * width + Math.max(0, count - 1) * gap;
  return Array.from({ length: count }, (_, index) => center - total / 2 + index * (width + gap));
}

/** The frame shown at `time`, and whether the run has ended (the last frame is held). */
export function frameAt(
  trace: Trace,
  time: number,
  stepMs: number,
): { frame: Frame; index: number; ended: boolean } {
  const count = trace.frames.length;
  const index = Math.min(count - 1, Math.max(0, Math.floor(time / stepMs)));
  return { frame: trace.frames[index]!, index, ended: time >= count * stepMs };
}

/** Text in a data cell: the id, with the customer letter when the scenario is about customers. */
export function cellText(
  trace: Trace,
  row: { readonly id: number; readonly customer: string },
): string {
  return trace.showCustomer ? `${row.customer}${row.id}` : String(row.id);
}
