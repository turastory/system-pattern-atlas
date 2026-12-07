// Values copied from the recorded runs in evidence/verify/sticky-session/results.tsv
// (research/verify/sticky-session/run.sh, 2026-12-07). Local runs on one machine: three Go
// backends behind nginx 1.30.8 with the page's nginx.conf (or Envoy 1.36.4), 300 users who each
// log in once and then call GET /me, 30 users at a time. recordedRuns.test.ts checks every value
// against that file.

export interface RecordedRow {
  /** GET /me calls each backend answered. */
  readonly byBackend: Readonly<Record<string, number>>;
  readonly requests: number;
  readonly unauthorized: number;
  /** Users who got at least one 401. */
  readonly users401: number;
  /** Returning users answered by a different backend than in round 1. */
  readonly moved: number;
  readonly p50Ms: number;
}

export const RECORDED = {
  date: "2026-12-07",
  nginxVersion: "1.30.8",
  envoyImage: "envoyproxy/envoy:v1.36.4",
  redisVersion: "7.4.12",
  users: 300,
  rows: {
    "none-memory/1": {
      byBackend: { a: 999, b: 1012, c: 989 },
      requests: 3000,
      unauthorized: 2023,
      users401: 300,
      moved: 0,
      p50Ms: 1.91,
    },
    "cookie-memory/1": {
      byBackend: { a: 1090, b: 1020, c: 890 },
      requests: 3000,
      unauthorized: 0,
      users401: 0,
      moved: 0,
      p50Ms: 1.5,
    },
    "none-store/1": {
      byBackend: { a: 1002, b: 993, c: 1005 },
      requests: 3000,
      unauthorized: 0,
      users401: 0,
      moved: 0,
      p50Ms: 2.28,
    },
    "ip-distinct/1": {
      byBackend: { a: 990, b: 1000, c: 1010 },
      requests: 3000,
      unauthorized: 0,
      users401: 0,
      moved: 0,
      p50Ms: 1.76,
    },
    "ip-nat/1": {
      byBackend: { a: 2590, b: 200, c: 210 },
      requests: 3000,
      unauthorized: 0,
      users401: 0,
      moved: 0,
      p50Ms: 2.26,
    },
    "cookie-heavy/1": {
      byBackend: { a: 1360, b: 1520, c: 1260 },
      requests: 4140,
      unauthorized: 0,
      users401: 0,
      moved: 0,
      p50Ms: 1.44,
    },
    "none-store-heavy/1": {
      byBackend: { a: 1376, b: 1382, c: 1382 },
      requests: 4140,
      unauthorized: 0,
      users401: 0,
      moved: 0,
      p50Ms: 2.96,
    },
    "cookie-remove/2": {
      byBackend: { a: 840, b: 660 },
      requests: 1500,
      unauthorized: 94,
      users401: 94,
      moved: 94,
      p50Ms: 2.22,
    },
    "cookie-add/2": {
      byBackend: { a: 730, b: 675, c: 655, d: 190 },
      requests: 2250,
      unauthorized: 0,
      users401: 0,
      moved: 0,
      p50Ms: 1.79,
    },
    "envoy-add/2": {
      byBackend: { a: 550, b: 475, c: 605, d: 620 },
      requests: 2250,
      unauthorized: 78,
      users401: 78,
      moved: 78,
      p50Ms: 5.94,
    },
    "store-remove/2": {
      byBackend: { a: 750, b: 750 },
      requests: 1500,
      unauthorized: 0,
      users401: 0,
      moved: 294,
      p50Ms: 1.98,
    },
  } satisfies Record<string, RecordedRow>,
  /** Users whose first answer came from c in round 1 of cookie-remove. */
  cookieRemoveUsersOnC: 94,
} as const;

export type RecordedId = keyof typeof RECORDED.rows;
