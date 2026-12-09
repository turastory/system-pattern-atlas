// Values copied from the recorded runs in evidence/verify/littles-law/results.tsv
// (research/verify/littles-law/run.sh, 2026-12-08, one machine, no Docker). A real httptest
// server in go test: each request waits for one of `workers` slots and holds it 20 ms. An
// open-loop Poisson load generator sends `rate` requests per second for 6 s. The site snippet's
// Meter (little.go) measures L, λ and W over those 6 s; a sampler reads the in-flight gauge
// every 5 ms. recordedRuns.test.ts checks every value against that file.

export interface Run {
  /** Target arrivals per second. */
  readonly rate: number;
  readonly workers: number;
  readonly arrivals: number;
  /** Completed inside the 6 s window. */
  readonly completed: number;
  /** Measured arrivals per second. */
  readonly lambda: number;
  /** Completions per second inside the window. */
  readonly throughput: number;
  /** Time-average number in the server (Meter). */
  readonly l: number;
  /** The in-flight gauge read every 5 ms, averaged. */
  readonly lSampled: number;
  /** Mean time in the server of the requests completed in the window. */
  readonly wMs: number;
  readonly lambdaW: number;
  /** (λW - L) / L in percent. */
  readonly errPct: number;
  /** (λW - sampled L) / sampled L in percent. */
  readonly sampledErrPct: number;
  /** Mean time in the server of every request that arrived in the window, measured after it drained. */
  readonly wAllMs: number;
  readonly lambdaWAll: number;
  readonly p50Ms: number;
  readonly p99Ms: number;
  /** Mean time in the server of arrivals in the first and the second 3 s. */
  readonly wFirstMs: number;
  readonly wSecondMs: number;
  /** Requests in the server at the end of the window. */
  readonly inFlightEnd: number;
  /** Measured mean time a worker was held. */
  readonly serviceMs: number;
}

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  promtool: "3.5.0",
  serviceMs: 20,
  durationS: 6,
  sampleEveryMs: 5,
  runs: {
    rate100_w8: {
      rate: 100,
      workers: 8,
      arrivals: 573,
      completed: 572,
      lambda: 95.5,
      throughput: 95.3,
      l: 1.934,
      lSampled: 1.897,
      wMs: 20.28,
      lambdaW: 1.936,
      errPct: 0.09,
      sampledErrPct: 2.08,
      wAllMs: 20.28,
      lambdaWAll: 1.936,
      p50Ms: 20.22,
      p99Ms: 21.03,
      wFirstMs: 20.31,
      wSecondMs: 20.24,
      inFlightEnd: 1,
      serviceMs: 20.25,
    },
    rate200_w8: {
      rate: 200,
      workers: 8,
      arrivals: 1207,
      completed: 1205,
      lambda: 201.2,
      throughput: 200.8,
      l: 4.128,
      lSampled: 4.088,
      wMs: 20.54,
      lambdaW: 4.133,
      errPct: 0.12,
      sampledErrPct: 1.08,
      wAllMs: 20.55,
      lambdaWAll: 4.133,
      p50Ms: 20.18,
      p99Ms: 28.16,
      wFirstMs: 20.56,
      wSecondMs: 20.53,
      inFlightEnd: 2,
      serviceMs: 20.2,
    },
    rate300_w8: {
      rate: 300,
      workers: 8,
      arrivals: 1795,
      completed: 1788,
      lambda: 299.2,
      throughput: 298,
      l: 6.625,
      lSampled: 6.587,
      wMs: 22.2,
      lambdaW: 6.641,
      errPct: 0.24,
      sampledErrPct: 0.82,
      wAllMs: 22.19,
      lambdaWAll: 6.64,
      p50Ms: 20.25,
      p99Ms: 35.71,
      wFirstMs: 22.73,
      wSecondMs: 21.63,
      inFlightEnd: 7,
      serviceMs: 20.21,
    },
    rate360_w8: {
      rate: 360,
      workers: 8,
      arrivals: 2078,
      completed: 2062,
      lambda: 346.3,
      throughput: 343.7,
      l: 10.001,
      lSampled: 9.989,
      wMs: 28.99,
      lambdaW: 10.038,
      errPct: 0.38,
      sampledErrPct: 0.49,
      wAllMs: 29.05,
      lambdaWAll: 10.063,
      p50Ms: 24.61,
      p99Ms: 58.08,
      wFirstMs: 31.02,
      wSecondMs: 27.01,
      inFlightEnd: 16,
      serviceMs: 20.19,
    },
    rate300_w4: {
      rate: 300,
      workers: 4,
      arrivals: 1795,
      completed: 1181,
      lambda: 299.2,
      throughput: 196.8,
      l: 323.303,
      lSampled: 322.572,
      wMs: 1088.47,
      lambdaW: 325.624,
      errPct: 0.72,
      sampledErrPct: 0.95,
      wAllMs: 1634.94,
      lambdaWAll: 489.105,
      p50Ms: 1644.78,
      p99Ms: 3193.07,
      wFirstMs: 851.83,
      wSecondMs: 2460.15,
      inFlightEnd: 614,
      serviceMs: 20.49,
    },
    rate300_w6: {
      rate: 300,
      workers: 6,
      arrivals: 1795,
      completed: 1758,
      lambda: 299.2,
      throughput: 293,
      l: 36.039,
      lSampled: 36.045,
      wMs: 121.88,
      lambdaW: 36.46,
      errPct: 1.17,
      sampledErrPct: 1.15,
      wAllMs: 121.87,
      lambdaWAll: 36.459,
      p50Ms: 122.95,
      p99Ms: 200.79,
      wFirstMs: 90.25,
      wSecondMs: 155.2,
      inFlightEnd: 37,
      serviceMs: 20.35,
    },
    rate300_w12: {
      rate: 300,
      workers: 12,
      arrivals: 1795,
      completed: 1788,
      lambda: 299.2,
      throughput: 298,
      l: 6.06,
      lSampled: 6.037,
      wMs: 20.3,
      lambdaW: 6.073,
      errPct: 0.22,
      sampledErrPct: 0.6,
      wAllMs: 20.3,
      lambdaWAll: 6.073,
      p50Ms: 20.13,
      p99Ms: 24.77,
      wFirstMs: 20.26,
      wSecondMs: 20.34,
      inFlightEnd: 7,
      serviceMs: 20.22,
    },
  } satisfies Record<string, Run>,
} as const;

export type RunId = keyof typeof RECORDED.runs;

/** Rising load on 8 workers, in the scene's order. */
export const RATE_RUNS = ["rate100_w8", "rate200_w8", "rate300_w8", "rate360_w8"] as const;
/** 300 requests per second on each pool size, largest first. */
export const POOL_RUNS = ["rate300_w12", "rate300_w8", "rate300_w6", "rate300_w4"] as const;
