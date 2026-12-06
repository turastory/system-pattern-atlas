/**
 * Reading exported spans as traces, the way a tracing backend assembles them.
 *
 * - Spans that share a trace ID form one trace; a span's parent ID points at another span of the
 *   same trace, and a span without a parent ID is a root span.
 * - A span whose parent ID is not in the trace is an orphan: its parent was never exported (not
 *   sampled, lost, or still on its way).
 * - Self time is a span's duration minus the time its children cover. In a slow trace, the span
 *   with the most self time is where the time went; a parent that only waits on a child has
 *   little self time even though its duration is long.
 */

export interface Span {
  readonly traceId: string;
  readonly spanId: string;
  /** Empty or missing for a root span. */
  readonly parentId?: string;
  readonly service: string;
  readonly name: string;
  readonly startMs: number;
  readonly endMs: number;
  readonly isError?: boolean;
  /** Span IDs this span links to (a batch consumer links to each producer span it consumed). */
  readonly links?: readonly string[];
}

export interface Trace {
  readonly traceId: string;
  readonly spans: readonly Span[];
  readonly roots: readonly Span[];
  readonly orphans: readonly Span[];
}

/** Groups spans into traces, in the order each trace was first seen. */
export function assemble(spans: readonly Span[]): Trace[] {
  const byTrace = new Map<string, Span[]>();
  for (const span of spans) {
    const list = byTrace.get(span.traceId) ?? [];
    list.push(span);
    byTrace.set(span.traceId, list);
  }
  return [...byTrace].map(([traceId, list]) => {
    const ids = new Set(list.map((span) => span.spanId));
    return {
      traceId,
      spans: list,
      roots: list.filter((span) => !span.parentId),
      orphans: list.filter((span) => span.parentId && !ids.has(span.parentId)),
    };
  });
}

/** One root and no orphans: every span's parent arrived. */
export function isComplete(trace: Trace): boolean {
  return trace.roots.length === 1 && trace.orphans.length === 0;
}

export function durationMs(span: Span): number {
  return span.endMs - span.startMs;
}

/** From the earliest start to the latest end, like the tail sampling latency policy. */
export function traceDurationMs(trace: Trace): number {
  const starts = trace.spans.map((span) => span.startMs);
  const ends = trace.spans.map((span) => span.endMs);
  return Math.max(...ends) - Math.min(...starts);
}

export function childrenOf(trace: Trace, span: Span): Span[] {
  return trace.spans.filter((child) => child.parentId === span.spanId);
}

/** Duration minus the union of the children's intervals, clipped to the span. */
export function selfTimeMs(trace: Trace, span: Span): number {
  const intervals = childrenOf(trace, span)
    .map((child) => [Math.max(child.startMs, span.startMs), Math.min(child.endMs, span.endMs)])
    .filter(([from, to]) => to! > from!)
    .sort((a, b) => a[0]! - b[0]!);
  let covered = 0;
  let reach = -Infinity;
  for (const [from, to] of intervals) {
    const start = Math.max(from!, reach);
    if (to! > start) covered += to! - start;
    reach = Math.max(reach, to!);
  }
  return durationMs(span) - covered;
}

/** The span with the most self time. */
export function heaviestSpan(trace: Trace): Span {
  return trace.spans.reduce((best, span) =>
    selfTimeMs(trace, span) > selfTimeMs(trace, best) ? span : best,
  );
}

/** Links whose target span is among `spans` (the producer was exported too). */
export function resolvedLinks(spans: readonly Span[]): number {
  const ids = new Set(spans.map((span) => span.spanId));
  return spans.flatMap((span) => span.links ?? []).filter((id) => ids.has(id)).length;
}
