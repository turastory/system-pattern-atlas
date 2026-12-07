// Values copied from the recorded runs in evidence/verify/cqrs/results.tsv
// (research/verify/cqrs/run.sh, 2026-12-07). Local runs on one machine: postgres:17 in Docker
// with the page's read-model.sql and a write schema of 200,000 orders, driven by a Go 1.26
// program over database/sql. recordedRuns.test.ts checks every value against that file.

export const RECORDED = {
  date: "2026-12-07",
  serverVersion: "17.12",
  seed: { orders: 200000, orderLines: 600000, events: 200000 },
  /** EXPLAIN ANALYZE execution time (median of 7) and shared buffers of the last run. */
  queries: {
    "my-orders-join": { ms: 0.097, buffers: 202 },
    "my-orders-read": { ms: 0.016, buffers: 13 },
    "top-products-join": { ms: 41.563, buffers: 6385 },
    "top-products-read": { ms: 2.647, buffers: 219 },
  },
  write: { asyncP50Ms: 2.04, inlineP50Ms: 2.95 },
  lag: { orders: 50, misses: 50, visibleP50Ms: 62.35, visibleMaxMs: 106.2 },
  waitForPosition: { misses: 0, waitP50Ms: 51.58, waitMaxMs: 60.02 },
  rebuild: { events: 200000, calls: 41, seconds: 4.63 },
} as const;
