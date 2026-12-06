/**
 * Reading one incident through three signals: spans give where the time went, log lines give
 * which requests and why, and a shared trace_id joins them.
 *
 * The recorded three-pillars runs on this page were summarized with these functions.
 */

export type LogLine = Readonly<Record<string, unknown>>;

/** A span as the OpenTelemetry Go stdouttrace exporter writes it, reduced to what is used here. */
export interface Span {
  readonly name: string;
  readonly service: string;
  readonly traceId: string;
  readonly spanId: string;
  /** "" for the root span. */
  readonly parentId: string;
  readonly startMs: number;
  readonly endMs: number;
  readonly isError: boolean;
}

/** Nearest-rank quantile: the value at rank ceil(q * n) of the sorted values. */
export function nearestRank(values: readonly number[], q: number): number {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(q * sorted.length) - 1)]!;
}

export interface SpanTime {
  readonly name: string;
  readonly service: string;
  readonly depth: number;
  readonly startMs: number;
  readonly durationMs: number;
  /** Time not covered by the span's children. */
  readonly selfMs: number;
  readonly isError: boolean;
}

/** One trace's spans as a tree in start order, with each span's own time. */
export function whereTimeWent(spans: readonly Span[]): SpanTime[] {
  const children = (id: string) =>
    spans.filter((s) => s.parentId === id).sort((a, b) => a.startMs - b.startMs);
  const covered = (s: Span) => {
    // Union of the children's intervals, clipped to the span.
    const parts = children(s.spanId).map(
      (c) => [Math.max(c.startMs, s.startMs), Math.min(c.endMs, s.endMs)] as const,
    );
    let total = 0;
    let end = -Infinity;
    for (const [a, b] of parts) {
      const from = Math.max(a, end);
      if (b > from) total += b - from;
      end = Math.max(end, b);
    }
    return total;
  };
  const ids = new Set(spans.map((s) => s.spanId));
  const roots = spans.filter((s) => !ids.has(s.parentId)).sort((a, b) => a.startMs - b.startMs);
  const out: SpanTime[] = [];
  const visit = (s: Span, depth: number) => {
    const durationMs = s.endMs - s.startMs;
    out.push({
      name: s.name,
      service: s.service,
      depth,
      startMs: s.startMs,
      durationMs,
      selfMs: durationMs - covered(s),
      isError: s.isError,
    });
    for (const c of children(s.spanId)) visit(c, depth + 1);
  };
  for (const r of roots) visit(r, 0);
  return out;
}

/** Log lines and spans that carry `traceId`. */
export function byTraceId(logs: readonly LogLine[], spans: readonly Span[], traceId: string) {
  return {
    logs: logs.filter((line) => line.trace_id === traceId),
    spans: spans.filter((span) => span.traceId === traceId),
  };
}

export interface Group {
  readonly key: string;
  readonly count: number;
  readonly errors: number;
  readonly p99Ms: number;
}

/**
 * Per value of `key`: request count, 5xx count and nearest-rank p99 of duration_ms. With one wide
 * line per request, any field can be the key, chosen after the fact.
 */
export function groupBy(lines: readonly LogLine[], key: string): Group[] {
  const groups: Record<string, LogLine[]> = {};
  for (const line of lines) (groups[String(line[key])] ??= []).push(line);
  return Object.entries(groups)
    .map(([k, items]) => ({
      key: k,
      count: items.length,
      errors: items.filter((l) => typeof l.status === "number" && l.status >= 500).length,
      p99Ms: nearestRank(
        items.map((l) => Number(l.duration_ms)),
        0.99,
      ),
    }))
    .sort((a, b) => a.key.localeCompare(b.key));
}
