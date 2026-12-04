// Values copied from the recorded runs in evidence/verify/covering-index/results.tsv
// (research/verify/covering-index/run.sh, 2026-12-04). verifiedRun.test.ts checks every value
// here against that file.

export const RUN = {
  date: "2026-12-04",
  pgImage: "postgres:17.12",
  pgVersion: "17.12",
  mysqlImage: "mysql:8.4.13",
  mysqlVersion: "8.4.13",
  rows: 200_000,
  heapPages: 4_082,
  /** SELECT customer_id, amount FROM orders WHERE customer_id = 42 (100 rows) on PostgreSQL. */
  keyOnly: { plan: "Bitmap Heap Scan", heapBlocks: 100 },
  /** With (customer_id) INCLUDE (amount), autovacuum off. */
  stages: [
    {
      stage: "before-vacuum",
      key: "include-plan-before-vacuum-forced",
      vm: "vm-before-vacuum",
      allVisible: 0,
      pages: 4_082,
      heapFetches: 100,
      buffers: 103,
    },
    {
      stage: "after-vacuum",
      key: "include-plan-after-vacuum",
      vm: "vm-after-vacuum",
      allVisible: 4_082,
      pages: 4_082,
      heapFetches: 0,
      buffers: 4,
    },
    {
      stage: "after-update",
      key: "include-plan-after-update",
      vm: "vm-after-update",
      allVisible: 3_882,
      pages: 4_086,
      heapFetches: 16,
      buffers: 20,
    },
    {
      stage: "after-second-vacuum",
      key: "include-plan-after-second-vacuum",
      vm: "vm-after-second-vacuum",
      allVisible: 4_086,
      pages: 4_086,
      heapFetches: 0,
      buffers: 4,
    },
  ],
  /** Unforced plan before any VACUUM: the planner picked a Bitmap Heap Scan. */
  unforcedBeforeVacuum: "Bitmap Heap Scan",
  /** Index pages: (customer_id) alone, deduplicated, and (customer_id) INCLUDE (amount). */
  indexPages: { keyOnly: 169, include: 554 },
  /** WHERE amount = 4242 with the INCLUDE index: a full Index Only Scan, filtered. */
  byPayload: { plan: "Parallel Index Only Scan", removedPerWorker: 66_666 },
  /** MySQL: buffer pool page requests for the same 100 rows. */
  mysql: { keyOnly: 408, composite: 11, pkAndKey: 8 },
} as const;
