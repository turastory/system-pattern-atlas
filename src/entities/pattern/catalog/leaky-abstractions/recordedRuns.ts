// Values copied from the recorded runs in evidence/verify/leaky-abstractions/results.tsv
// (research/verify/leaky-abstractions/run.sh, 2026-12-09). Local runs on one machine, an Apple M4
// Pro that other jobs were also using (load average about 24 to 30):
// - the site snippet's BenchmarkSum, go test -bench, 5 processes of 20 iterations, medians;
// - plan.sql on SQLite 3.53.4 (node:sqlite in Node.js 24.21.0 inside vitest), 100,000 rows,
//   median of 5 batches of 50 queries.
// recordedRuns.test.ts checks every value against that file.

export const RECORDED = {
  date: "2026-12-09",
  go: "go1.26.0",
  node: "v24.21.0",
  cpu: "Apple M4 Pro",
  loadBefore: 24.37,
  loadAfter: 28.56,
  samples: 5,
  /** Sum of an n by n int64 matrix along its rows and down its columns, microseconds. */
  sums: [
    { n: 256, mib: 0.5, rowsUs: 25.7, columnsUs: 51.8, ratio: 2.02 },
    { n: 1024, mib: 8.0, rowsUs: 415.3, columnsUs: 1456.0, ratio: 3.51 },
    { n: 4096, mib: 128.0, rowsUs: 6864.8, columnsUs: 74995.5, ratio: 10.92 },
  ],
  sqlite: "3.53.4",
  sql: {
    rows: 100_000,
    customers: 1_000,
    byCustomer: {
      plan: "SEARCH orders USING INDEX orders_customer (customer_id=?)",
      medianMs: 0.0514,
    },
    byCustomerPlus: { plan: "SCAN orders", medianMs: 2.5318 },
  },
} as const;
