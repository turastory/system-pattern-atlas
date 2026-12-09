// Values copied from the recorded runs in evidence/verify/busy-database/results.tsv
// (research/verify/busy-database/run.sh, 2026-12-09). Local runs on one machine, an Apple M4 Pro
// that other jobs were also using: the site snippet's orders.ts and busy-database.sql on SQLite
// 3.53.4 (node:sqlite in Node.js 24.21.0 inside vitest), median of 5 batches of 20 requests.
// `engineMs` is the query run inside SQLite with its result reduced to one number; `callMs` is
// the statement.all() call, which also turns rows into JavaScript objects; `appMs` is the
// formatting (and, for fetchAll, the sorting) in the application. `bytes` counts the values the
// database returned. recordedRuns.test.ts checks every value.

export interface RecordedWay {
  readonly rows: number;
  readonly bytes: number;
  readonly documentBytes: number;
  readonly engineMs: number;
  readonly callMs: number;
  readonly appMs: number;
}

export const RECORDED = {
  date: "2026-12-09",
  node: "v24.21.0",
  cpu: "Apple M4 Pro",
  loadBefore: 20.5,
  loadAfter: 25.67,
  samples: 5,
  sqlite: "3.53.4",
  data: { orders: 50_000, territories: 10, itemsPerOrder: 4, customers: 20_000, top: 20 },
  /** The 20 most valuable orders of a territory as JSON, formatted and assembled in SQL. */
  inDatabase: {
    rows: 1,
    bytes: 14_674,
    documentBytes: 14_674,
    engineMs: 0.2159,
    callMs: 0.2837,
    appMs: 0.0008,
  },
  /** The same document; SQL picks and joins, the application formats 80 plain rows. */
  inApplication: {
    rows: 80,
    bytes: 10_460,
    documentBytes: 14_674,
    engineMs: 0.1738,
    callMs: 0.2077,
    appMs: 0.1408,
  },
  /** The same document; every order of the territory comes back to be sorted and picked. */
  fetchAll: {
    rows: 20_000,
    bytes: 2_617_844,
    documentBytes: 14_674,
    engineMs: 47.6418,
    callMs: 72.2037,
    appMs: 11.8244,
  },
} as const satisfies Record<string, unknown>;

export type WayName = "inDatabase" | "inApplication" | "fetchAll";

/** Work outside the database engine per request: turning rows into objects, then formatting. */
export const outsideMs = (way: RecordedWay): number =>
  Math.max(0, way.callMs - way.engineMs) + way.appMs;
