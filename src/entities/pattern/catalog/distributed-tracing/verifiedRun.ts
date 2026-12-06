// Values copied from the recorded local runs in evidence/verify/distributed-tracing/results.tsv
// (research/verify/distributed-tracing/run.sh, 2026-12-06): three Go services instrumented with
// the OpenTelemetry Go SDK v1.48.0 in golang:1.26 containers, an OpenTelemetry Collector contrib
// 0.166.0 and Jaeger 2.23.0, all on one machine (colima VM with 4 vCPUs). verifiedRun.test.ts
// checks every value against that file.

export interface ServiceRow {
  readonly service: "gateway" | "orders" | "payments";
  readonly p50Ms: number;
  readonly p99Ms: number;
}

export interface BenchRow {
  readonly name:
    | "noop"
    | "sdk-not-sampled"
    | "sdk-batch-discard"
    | "sdk-simple-discard"
    | "sdk-simple-otlp-http";
  readonly nsPerSpan: number;
  readonly allocsPerSpan: number;
}

export const RUN = {
  date: "2026-12-06",
  goImage: "golang:1.26",
  otelGo: "v1.48.0",
  collectorImage: "otel/opentelemetry-collector-contrib:0.166.0",
  jaegerImage: "jaegertracing/jaeger:2.23.0",
  /** 2,000 requests at 100/s; 5% slow (fraud.check 300 ms), 1% error. */
  load: { requests: 2000, slow: 95, error: 20 },
  propagated: {
    spans: 16193,
    bytes: 4657008,
    requestTraces: 2000,
    complete: 2000,
    /** Server span durations per service: what a per-service latency metric shows. */
    services: [
      { service: "gateway", p50Ms: 12.55, p99Ms: 340.35 },
      { service: "orders", p50Ms: 9.27, p99Ms: 337.67 },
      { service: "payments", p50Ms: 4.69, p99Ms: 333.89 },
    ] satisfies readonly ServiceRow[],
    /** In every slow trace, the span with the most self time. */
    selfTime: {
      slowTraces: 95,
      topSpan: "payments fraud.check",
      topCount: 95,
      medianShare: 0.959,
      medianRootMs: 307.5,
      medianOkRootMs: 12.47,
    },
    jaegerSpans: 9,
    links: { batches: 98, links: 1944, resolved: 1944, meanLinks: 19.8 },
  },
  /** orders does not inject traceparent into its call to payments. */
  broken: {
    requestTraces: 4000,
    paymentsRooted: 2000,
    selfTime: { slowTraces: 95, topSpan: "orders GET /payments", topCount: 95, medianShare: 0.976 },
    jaegerSpans: 6,
    jaegerServices: ["gateway", "orders"],
  },
  /** ns per child span with three attributes, testing.Benchmark in a container limited to 2 CPUs. */
  bench: [
    { name: "noop", nsPerSpan: 48, allocsPerSpan: 2 },
    { name: "sdk-not-sampled", nsPerSpan: 286, allocsPerSpan: 4 },
    { name: "sdk-batch-discard", nsPerSpan: 1052, allocsPerSpan: 6 },
    { name: "sdk-simple-discard", nsPerSpan: 932, allocsPerSpan: 7 },
    { name: "sdk-simple-otlp-http", nsPerSpan: 72635, allocsPerSpan: 130 },
  ] satisfies readonly BenchRow[],
} as const;

/** "1,944" in en, "1,944" in ko: thousands separators. */
export function grouped(value: number): string {
  return value.toLocaleString("en-US");
}
