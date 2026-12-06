import type { TimeSpan } from "@/shared/sim/timeline";
import type { Tone } from "@/shared/sim/palette";
import { assemble, heaviestSpan, type Span } from "@/snippets/distributed-tracing/trace";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** Scene time per model millisecond: the 313 ms request plays in about 3 s. */
export const PLAY_SCALE = 10;
/** How long a finished run stays on screen before the loop starts over, in ms. */
export const HOLD_MS = 2600;

export interface Row {
  readonly span: Span;
  /** Nesting depth in its trace: 0 for a root span. */
  readonly depth: number;
}

/**
 * Waterfall order: each trace's root first, then its children depth first in start order, the
 * way trace views list spans. Traces keep the order they were first seen.
 */
export function waterfall(spans: readonly Span[]): Row[] {
  const rows: Row[] = [];
  for (const trace of assemble(spans)) {
    const visit = (span: Span, depth: number) => {
      rows.push({ span, depth });
      trace.spans
        .filter((child) => child.parentId === span.spanId)
        .sort((a, b) => a.startMs - b.startMs)
        .forEach((child) => visit(child, depth + 1));
    };
    trace.roots.forEach((root) => visit(root, 0));
    trace.orphans.forEach((orphan) => visit(orphan, 0));
  }
  return rows;
}

/** The part of a span that has run by model time `now`, or null before it starts. */
export function spanSoFar(span: Span, now: number, tone: Tone = "on"): TimeSpan | null {
  if (now < span.startMs) return null;
  return { from: span.startMs, to: Math.min(now, span.endMs), tone };
}

/** The span to mark once the request has ended: the one with the most self time. */
export function hotSpanId(spans: readonly Span[]): string {
  const [first] = assemble(spans);
  return first ? heaviestSpan(first).spanId : "";
}

/** Bar length on a log axis from `min` to `max`, as a share of the axis. */
export function logShare(value: number, min: number, max: number): number {
  const clamped = Math.min(max, Math.max(min, value));
  return Math.log10(clamped / min) / Math.log10(max / min);
}
