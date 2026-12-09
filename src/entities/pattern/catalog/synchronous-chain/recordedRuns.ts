// Values copied from the recorded runs in evidence/verify/synchronous-chain/results.tsv
// (research/verify/synchronous-chain/run.sh, 2026-12-09). A simulation, not a measurement: the
// Go snippet's model (chain.go) with mulberry32 seed 1, 100,000 requests per run on a virtual
// clock in one goroutine, run with go test on one machine. recordedRuns.test.ts checks every
// value against that file and replays the runs with the TypeScript snippet.

export const RECORDED = {
  date: "2026-12-09",
  go: "go1.26.0",
  promtool: "3.5.0",
  requests: 100_000,
  seed: 1,
  retryDelayMs: 1000,
  service: { availability: 0.999, baseMs: 5, jitterMs: 2, slowRate: 0.004, slowMs: 100 },
  ks: [1, 2, 4, 8],
  expected: { 1: 0.999, 2: 0.998001, 4: 0.996006, 8: 0.992028 },
  runs: {
    chain: {
      1: { ok: 99890, p50Ms: 6.0, p99Ms: 6.99 },
      2: { ok: 99790, p50Ms: 12.01, p99Ms: 13.86 },
      4: { ok: 99563, p50Ms: 24.02, p99Ms: 123.54 },
      8: { ok: 99164, p50Ms: 48.07, p99Ms: 148.81 },
    },
    fanout: {
      1: { ok: 99890, p50Ms: 6.0, p99Ms: 6.99 },
      2: { ok: 99790, p50Ms: 12.01, p99Ms: 13.86 },
      4: { ok: 99563, p50Ms: 12.52, p99Ms: 111.84 },
      8: { ok: 99164, p50Ms: 12.78, p99Ms: 112.52 },
    },
    async: {
      1: {
        ok: 99790,
        p50Ms: 12.01,
        p99Ms: 13.86,
        lagP50Ms: 0,
        lagP99Ms: 0,
        retried: 0,
        maxLagMs: 0,
      },
      2: {
        ok: 99791,
        p50Ms: 12.0,
        p99Ms: 13.87,
        lagP50Ms: 6.0,
        lagP99Ms: 6.99,
        retried: 101,
        maxLagMs: 1112.19,
      },
      4: {
        ok: 99773,
        p50Ms: 12.01,
        p99Ms: 13.85,
        lagP50Ms: 18.02,
        lagP99Ms: 117.85,
        retried: 313,
        maxLagMs: 1125.68,
      },
      8: {
        ok: 99800,
        p50Ms: 12.01,
        p99Ms: 13.87,
        lagP50Ms: 42.07,
        lagP99Ms: 143.98,
        retried: 714,
        maxLagMs: 2054.0,
      },
    },
  },
} as const;

export type K = (typeof RECORDED.ks)[number];
export type ShapeName = keyof typeof RECORDED.runs;
