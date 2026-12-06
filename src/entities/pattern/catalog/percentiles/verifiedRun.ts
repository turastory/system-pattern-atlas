// Values copied from the recorded local runs in evidence/verify/percentiles/results.tsv
// (research/verify/percentiles/run.sh, 2026-12-06): Go HTTP servers and a Go load generator in
// golang:1.26 containers on one machine (colima VM with 4 vCPUs). verifiedRun.test.ts checks
// every value against that file.

export interface LatencySummary {
  readonly count: number;
  readonly meanMs: number;
  readonly p50Ms: number;
  readonly p90Ms: number;
  readonly p99Ms: number;
  readonly p999Ms: number;
  readonly maxMs: number;
  /** Requests slower than 50 ms. */
  readonly over50: number;
}

export interface InstanceRow {
  /** Percent of the requests this instance served. */
  readonly share: number;
  readonly isStalled: boolean;
  readonly p99Ms: number;
}

export interface MergeCase {
  readonly instances: readonly InstanceRow[];
  readonly avgOfP99Ms: number;
  /** p99 of all 8,000 requests together. */
  readonly mergedP99Ms: number;
  /** What histogram_quantile estimates from Prometheus default buckets. */
  readonly bucketP99Ms: number;
}

export interface WindowRow {
  readonly size: number;
  readonly windows: number;
  readonly q: number;
  readonly minMs: number;
  readonly medianMs: number;
  readonly maxMs: number;
  /** Share of windows where the estimate was the window's largest sample. */
  readonly maxShare: number;
}

export interface FanOutRow {
  readonly n: number;
  readonly p50Ms: number;
  readonly p99Ms: number;
  /** Share of user requests slower than the backend p99. */
  readonly overShare: number;
  /** 1 - 0.99^n. */
  readonly formula: number;
}

export const RUN = {
  date: "2026-12-06",
  goImage: "golang:1.26",
  goVersion: "go1.26.11",
  /** 500 requests/s for 40 s; 1 s stalls at 10 s and 30 s; latency from the intended send. */
  open: {
    count: 20000,
    meanMs: 28.27,
    p50Ms: 2.41,
    p90Ms: 6.6,
    p99Ms: 806.61,
    p999Ms: 983.25,
    maxMs: 1004.43,
    over50: 956,
  } satisfies LatencySummary,
  /** 400 requests/s for 20 s over 4 instances split 40/30/20/10; one 1 s stall. */
  merge: {
    busy: {
      instances: [
        { share: 40, isStalled: true, p99Ms: 805.72 },
        { share: 30, isStalled: false, p99Ms: 10.02 },
        { share: 20, isStalled: false, p99Ms: 8.88 },
        { share: 10, isStalled: false, p99Ms: 9.22 },
      ],
      avgOfP99Ms: 208.46,
      mergedP99Ms: 503.06,
      bucketP99Ms: 512.35,
    },
    quiet: {
      instances: [
        { share: 40, isStalled: false, p99Ms: 13.53 },
        { share: 30, isStalled: false, p99Ms: 11.24 },
        { share: 20, isStalled: false, p99Ms: 13.13 },
        { share: 10, isStalled: true, p99Ms: 799.91 },
      ],
      avgOfP99Ms: 209.46,
      mergedP99Ms: 15.97,
      bucketP99Ms: 20.92,
    },
  } satisfies Record<"busy" | "quiet", MergeCase>,
  /** 30,000 requests at 1,000/s to a server that is slow (10 to 30 ms) 2% of the time. */
  samples: {
    all: {
      count: 30000,
      meanMs: 3.7,
      p50Ms: 2.49,
      p90Ms: 6.19,
      p99Ms: 25.96,
      p999Ms: 42.98,
      maxMs: 60.11,
      over50: 14,
    } satisfies LatencySummary,
    windows: [
      { size: 100, windows: 300, q: 0.99, minMs: 2.66, medianMs: 18.15, maxMs: 59.09, maxShare: 0 },
      {
        size: 100,
        windows: 300,
        q: 0.999,
        minMs: 2.68,
        medianMs: 26.03,
        maxMs: 60.11,
        maxShare: 1,
      },
      {
        size: 1000,
        windows: 30,
        q: 0.99,
        minMs: 16.93,
        medianMs: 23.26,
        maxMs: 52.22,
        maxShare: 0,
      },
      {
        size: 1000,
        windows: 30,
        q: 0.999,
        minMs: 27.38,
        medianMs: 30.64,
        maxMs: 59.09,
        maxShare: 0,
      },
      { size: 10000, windows: 3, q: 0.99, minMs: 23.45, medianMs: 24.3, maxMs: 30.08, maxShare: 0 },
      {
        size: 10000,
        windows: 3,
        q: 0.999,
        minMs: 32.84,
        medianMs: 32.84,
        maxMs: 52.22,
        maxShare: 0,
      },
    ] satisfies readonly WindowRow[],
  },
  /** The same server: p99 of 5,000 single calls, then 1,000 user requests per fan-out n. */
  backend: { calls: 5000, p50Ms: 1.77, p99Ms: 21.02 },
  fanout: [
    { n: 1, p50Ms: 1.68, p99Ms: 16.46, overShare: 0.007, formula: 0.01 },
    { n: 5, p50Ms: 2.01, p99Ms: 29.73, overShare: 0.05, formula: 0.049 },
    { n: 20, p50Ms: 2.66, p99Ms: 30.83, overShare: 0.209, formula: 0.1821 },
    { n: 100, p50Ms: 25.34, p99Ms: 42.57, overShare: 0.667, formula: 0.634 },
  ] satisfies readonly FanOutRow[],
} as const;

/** Percent with one decimal at most, e.g. 0.209 to "20.9", 0.05 to "5". */
export function percent(share: number): string {
  return String(Math.round(share * 1000) / 10);
}
