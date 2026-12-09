// Values copied from the recorded runs in evidence/verify/chatty-io/results.tsv
// (research/verify/chatty-io/run.sh, 2026-12-09). Local runs on one machine, an Apple M4 Pro that
// other jobs were also using:
// - the site snippet's BenchmarkUsers (users_test.go): 100 users from an httptest server on
//   loopback, go test -bench, 5 processes of 20 iterations, medians; with no added delay and with
//   time.Sleep(1 ms) before each answer;
// - chatty-io.sql on SQLite 3.53.4 (node:sqlite in Node.js 24.21.0 inside vitest), 10,000 users,
//   median of 5 batches of 20.
// recordedRuns.test.ts checks every value against that file.

export const RECORDED = {
  date: "2026-12-09",
  go: "go1.26.0",
  node: "v24.21.0",
  cpu: "Apple M4 Pro",
  loadBefore: 6.13,
  loadAfter: 7.0,
  samples: 5,
  users: 100,
  /** Fetching 100 users over loopback HTTP, milliseconds per fetch and requests per fetch. */
  http: {
    noDelay: {
      oneByOne: { medianMs: 4.467, requests: 100 },
      concurrent10: { medianMs: 1.434, requests: 100 },
      batched: { medianMs: 0.126, requests: 1 },
    },
    delay1ms: {
      oneByOne: { medianMs: 140.475, requests: 100 },
      concurrent10: { medianMs: 15.556, requests: 100 },
      batched: { medianMs: 1.614, requests: 1 },
    },
  },
  sqlite: "3.53.4",
  /** Looking ids up in SQLite in the same process: one statement each, or one for all. */
  sql: {
    rows: 10_000,
    n100: { oneByOneMs: 0.0628, togetherMs: 0.0476 },
    n1000: { oneByOneMs: 0.6588, togetherMs: 0.4527 },
  },
} as const;

/** The ratios the summary scene draws: one by one over together, per recorded setting. */
export function summaryRatios() {
  const { noDelay, delay1ms } = RECORDED.http;
  const { n100, n1000 } = RECORDED.sql;
  return [
    { key: "noDelay", ratio: noDelay.oneByOne.medianMs / noDelay.batched.medianMs },
    { key: "delay1ms", ratio: delay1ms.oneByOne.medianMs / delay1ms.batched.medianMs },
    { key: "sql100", ratio: n100.oneByOneMs / n100.togetherMs },
    { key: "sql1000", ratio: n1000.oneByOneMs / n1000.togetherMs },
  ] as const;
}
