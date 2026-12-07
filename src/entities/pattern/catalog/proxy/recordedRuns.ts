// Values copied from the recorded runs in evidence/verify/proxy/results.tsv
// (research/verify/proxy/run.sh, 2026-12-08, one machine, no Docker). The lab in
// research/verify/proxy/lab has the entry's Go proxies in front of a report store that is costly
// to build and to read from. recordedRuns.test.ts checks every value against that file.

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  eslint: "v10.15.0",
  /** Fresh processes, 6 per mode, medians: before any request, and after the first Get. */
  startup: {
    reports: 50000,
    eager: { constructMs: 28.639, heapMb: 53.0, firstGetMs: 0.022, heapAfterFirstMb: 53.0 },
    lazy: { constructMs: 0.003, heapMb: 0.0, firstGetMs: 28.984, heapAfterFirstMb: 53.0 },
  },
  /** The fixed Zipf request mix replayed directly and through Caching, 6 runs each. */
  cache: {
    requests: 20000,
    distinct: 1624,
    stored: 2000,
    rows: [
      { capacity: 0, hits: 0, storeGets: 20000, usPerRequest: 12.55 },
      { capacity: 20, hits: 7616, storeGets: 12384, usPerRequest: 8.05 },
      { capacity: 100, hits: 12235, storeGets: 7765, usPerRequest: 4.97 },
      { capacity: 500, hits: 16361, storeGets: 3639, usPerRequest: 2.42 },
    ],
  },
  /** Six calls through Guard on a store of 2,000 reports. */
  guard: {
    calls: 6,
    denied: 3,
    auditedDeletes: 2,
    auditedPurges: 1,
    storeDeletes: 180,
    unauditedDeletes: 178,
  },
  /** go test -bench, one Get through each proxy on a subject that does no work. */
  bench: { direct: 1.13, lazy: 4.07, guard: 1.64, cachingHit: 6.03 },
  eslintRuns: {
    ok: { errors: 0, files: 3 },
    bypass: { errors: 2, flagged: ["admin.ts", "export.ts"] },
    bypassWithoutSyntaxRule: { errors: 1, flagged: ["export.ts"] },
  },
} as const;

/** The six calls of the guard run, in order, and what Guard did with each. */
export const GUARD_CALLS = [
  { user: "bob", role: "viewer", call: "Delete(5)", allowed: false },
  { user: "carol", role: "ops", call: "Delete(6)", allowed: false },
  { user: "alice", role: "admin", call: "Delete(10)", allowed: true },
  { user: "alice", role: "admin", call: "Delete(11)", allowed: true },
  { user: "bob", role: "viewer", call: "Purge(30)", allowed: false },
  { user: "carol", role: "ops", call: "Purge(30)", allowed: true },
] as const;
