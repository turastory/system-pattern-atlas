// Values copied from the recorded local runs in evidence/verify/coordinated-omission/results.tsv
// (research/verify/coordinated-omission/run.sh, 2026-12-06): a Go HTTP server that answers in
// about 1 ms and pauses for 1 s at 10 s and 30 s, measured for 40 s at 500 requests/s by the Go
// latency lab and by k6, on one machine (colima VM with 4 vCPUs). verifiedRun.test.ts checks
// every value against that file.

export interface Measured {
  readonly count: number;
  readonly meanMs: number;
  readonly p50Ms: number;
  readonly p90Ms: number;
  readonly p99Ms: number;
  readonly p999Ms: number;
  readonly maxMs: number;
  /** Recorded latencies over 50 ms. */
  readonly over50: number;
}

export interface K6Measured {
  readonly count: number;
  readonly p99Ms: number;
  /** As k6 prints it, rounded to whole seconds above 1 s. */
  readonly p999: string;
}

export const RUN = {
  date: "2026-12-06",
  goImage: "golang:1.26",
  goVersion: "go1.26.11",
  k6Version: "v2.4.0",
  hdrVersion: "hdrhistogram-go v1.4.0",
  /** Open loop, latency from the intended send time and from the actual send. */
  openIntended: {
    count: 20000,
    meanMs: 28.81,
    p50Ms: 2.43,
    p90Ms: 8.34,
    p99Ms: 812.44,
    p999Ms: 991.77,
    maxMs: 1022.99,
    over50: 963,
  } satisfies Measured,
  /** The same open loop with 4 send slots. */
  poolIntended: {
    count: 20000,
    meanMs: 34.52,
    p50Ms: 2.46,
    p90Ms: 8.88,
    p99Ms: 848.91,
    p999Ms: 988.78,
    maxMs: 1005.13,
    over50: 1191,
  } satisfies Measured,
  poolSend: {
    count: 20000,
    meanMs: 2.53,
    p50Ms: 1.68,
    p90Ms: 3.16,
    p99Ms: 9.39,
    p999Ms: 20.66,
    maxMs: 1004.27,
    over50: 8,
  } satisfies Measured,
  /** 4 closed loops paced at 8 ms, latency from the actual send. */
  closedRaw: {
    count: 18531,
    meanMs: 2.75,
    p50Ms: 1.9,
    p90Ms: 3.35,
    p99Ms: 9.88,
    p999Ms: 24.21,
    maxMs: 1008.1,
    over50: 8,
  } satisfies Measured,
  /** closedRaw corrected with the expected interval 8 ms. */
  closedCorrected: {
    count: 19584,
    meanMs: 28.09,
    p50Ms: 1.93,
    p90Ms: 4.51,
    p99Ms: 809.15,
    p999Ms: 985.15,
    maxMs: 1008.1,
    over50: 955,
  } satisfies Measured,
  /** The same correction by hdrhistogram-go RecordCorrectedValue. */
  closedHdr: { count: 19584, p99Ms: 808.45, p999Ms: 984.58, intervalMs: 8 },
  k6Closed: { count: 16551, p99Ms: 9.72, p999: "24.41ms" } satisfies K6Measured,
  k6Open: { count: 20001, p99Ms: 820.74, p999: "1s" } satisfies K6Measured,
  /**
   * Peak of k6's test-wide vus metric (all scenarios), of 605 allocated. The closed scenario
   * runs 4 VUs and ends before the open one starts.
   */
  k6PeakVus: 447,
} as const;
