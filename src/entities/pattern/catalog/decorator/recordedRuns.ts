// Values copied from the recorded runs in evidence/verify/decorator/results.tsv
// (research/verify/decorator/run.sh, 2026-12-08, one machine, no Docker). The lab in
// research/verify/decorator/lab has the entry's Go decorators over http.RoundTripper, an
// in-memory backend, and the same features written as one type per combination.
// recordedRuns.test.ts checks every value against that file.

export type Feature = "log" | "metrics" | "retry" | "auth";

/** One type per combination: types with a RoundTrip method, and places each feature is written. */
export interface ComboCount {
  readonly features: readonly Feature[];
  readonly types: number;
  readonly sitesPerFeature: number;
  readonly lines: number;
}

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  golangciLint: "2.15.0",
  combo: {
    n3: { features: ["log", "retry", "auth"], types: 7, sitesPerFeature: 4, lines: 152 },
    n4: {
      features: ["log", "metrics", "retry", "auth"],
      types: 15,
      sitesPerFeature: 8,
      lines: 312,
    },
  } satisfies Record<string, ComboCount>,
  /** The decorator package: logging, auth, retry, timeout, metrics. */
  chain: { types: 5, lines: 126 },
  order: {
    calls: 10,
    /** Log lines (of 10) that contained the bearer token. */
    logAuth: { loggingOutside: 0, loggingInside: 10 },
    /** Backend answers 503, 503, 200; Retry(3). */
    metricsRetry: {
      outside: { counted: 10, attempts: 30, ok: 10 },
      inside: { counted: 30, attempts: 30, ok: 10 },
    },
    /** Timeout(100ms) and Retry(3); the backend's first two attempts hang. 6 runs each. */
    retryTimeout: {
      timeoutOutside: { outcome: "error_deadline", attempts: 1, medianMs: 101.0 },
      retryOutside: { outcome: "status_200", attempts: 3, medianMs: 202.1 },
    },
  },
  forbidigo: { ok: 0, bypass: 2, bypassWithoutTypes: 0 },
  /** go test -bench, median of 6 runs with -cpu 1. */
  bench: {
    layers: [
      { layers: 0, ns: 0.77 },
      { layers: 1, ns: 1.28 },
      { layers: 2, ns: 2.01 },
      { layers: 4, ns: 3.33 },
      { layers: 8, ns: 6.16 },
    ],
    each: {
      logging: { ns: 160.7, allocs: 2, bytes: 48 },
      metrics: { ns: 1.97, allocs: 0, bytes: 0 },
      retry: { ns: 2.04, allocs: 0, bytes: 0 },
      auth: { ns: 255.3, allocs: 6, bytes: 896 },
    },
    stack: { ns: 473.8, allocs: 8, bytes: 944 },
  },
} as const;
