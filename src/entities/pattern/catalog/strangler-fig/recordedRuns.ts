// Values copied from the recorded runs in evidence/verify/strangler-fig/results.tsv
// (research/verify/strangler-fig/run.sh, 2026-12-07). Local runs on one machine: nginx 1.30.8 as
// the facade with the page's nginx.conf at each step, two Go systems and one PostgreSQL 17.12
// database, all in Docker. recordedRuns.test.ts checks every value against that file.

export const RECORDED = {
  date: "2026-12-07",
  nginxVersion: "1.30.8",
  postgresVersion: "17.12",
  /** 1,000 requests of the fixed mix per step: share answered by the new system (%). */
  steps: [
    { step: 0, sharePct: 0, errors: 0 },
    { step: 1, sharePct: 40, errors: 0 },
    { step: 2, sharePct: 70, errors: 0 },
    { step: 3, sharePct: 90, errors: 0 },
    { step: 4, sharePct: 100, errors: 0 },
  ],
  /** GET /orders/1..200 from both systems, before and after the tax rounding fix. */
  compare: {
    compared: 200,
    differFloor: 100,
    example: { legacy: "11.41", modern: "11.40" },
    differHalfUp: 0,
  },
  /** customers.order_count against the orders table after step 3 (200 new orders on modern). */
  drift: { step2: 0, step3: 200, afterRollback: 318, end: 318 },
  /** 2,000 requests, 2 ms apart, with step 3 flipped back to step 2 while they ran. */
  rollback: { requests: 2000, errors: 0, postsModern: 118, postsLegacy: 282 },
} as const;
