// Values copied from the recorded runs in evidence/verify/event-sourcing/results.tsv
// (research/verify/event-sourcing/run.sh, 2026-12-07). Local runs on one machine: postgres:17
// in Docker with the page's event-store.sql, driven by a Go 1.26 program over database/sql.
// Times are medians of five runs after one warm-up. recordedRuns.test.ts checks every value
// against that file.

export const RECORDED = {
  date: "2026-12-07",
  serverVersion: "17.12",
  /** Milliseconds to read and fold one stream of this many events. */
  replayMs: { 1000: 1.76, 10000: 8.24, 100000: 77.28, 1000000: 708.37 },
  snapshot: {
    streamEvents: 100500,
    fullMs: 86.53,
    snapshots: 100,
    eventsAfterSnapshot: 500,
    fromSnapshotMs: 1.5,
  },
  overwrite: { finalBalance: 50000, rowsKept: 1 },
  expectedVersion: { bAppend: "40001", bRetryBalance: 30000, eventsKept: 2 },
  inFlight: { bWaited: true, bAppend: "23505" },
  eightWriters: {
    events: 2000,
    distinctVersions: 2000,
    conflicts40001: 9246,
    conflicts23505: 2248,
  },
  appendOnly: { update: "23001", delete: "23001" },
  upcast: { without: 200000, with: 500000, v1RowsAfter: 300 },
  asOf: { "10:30": 100000, "11:30": 70000, "12:30": 75000 },
} as const;
