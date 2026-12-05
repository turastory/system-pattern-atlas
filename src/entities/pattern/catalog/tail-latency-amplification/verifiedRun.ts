// Values copied from the recorded fan-out run in evidence/verify/tail-latency-amplification/
// results.tsv (research/verify/tail-latency-amplification/run.sh, 2026-12-05). Go HTTP leaf
// servers answer in 10 ms, or 100 ms one call in 100; the client sends 1,000 user requests per
// fan-out size, one after another. verifiedRun.test.ts checks every value against that file.

export interface FanOutRow {
  readonly n: number;
  readonly p50Ms: number;
  readonly p99Ms: number;
  /** Share of user requests slower than 55 ms: they waited on a 100 ms call. */
  readonly slowShare: number;
  /** 1 - (1 - leaf slow rate)^n with the leaf slow rate the run observed. */
  readonly formulaShare: number;
}

export const FANOUT_RUN = {
  date: "2026-12-05",
  goImage: "golang:1.26",
  requests: 1000,
  fastMs: 10,
  slowMs: 100,
  pSlow: 0.01,
  rows: [
    { n: 1, p50Ms: 11.4, p99Ms: 30.2, slowShare: 0.01, formulaShare: 0.01 },
    { n: 5, p50Ms: 11.7, p99Ms: 102.2, slowShare: 0.044, formulaShare: 0.0442 },
    { n: 10, p50Ms: 11.7, p99Ms: 102.6, slowShare: 0.092, formulaShare: 0.0901 },
    { n: 20, p50Ms: 12.4, p99Ms: 104.7, slowShare: 0.177, formulaShare: 0.187 },
    { n: 50, p50Ms: 15.5, p99Ms: 109.2, slowShare: 0.379, formulaShare: 0.3726 },
    { n: 100, p50Ms: 102.6, p99Ms: 114.4, slowShare: 0.644, formulaShare: 0.6427 },
  ] satisfies readonly FanOutRow[],
  /** n = 100, answering once 95 leaves are back. */
  goodEnough: { p50Ms: 13.5, p99Ms: 21.3, slowShare: 0 },
  /** n = 100, a copy to the replica after 30 ms; extraCalls of 100,000 leaf calls. */
  hedge: { p50Ms: 42.5, p99Ms: 77.5, slowShare: 0.018, extraCalls: 1252 },
} as const;

/** Percent with no decimals, e.g. 0.644 to "64". */
export function percent(share: number): string {
  return String(Math.round(share * 100));
}
