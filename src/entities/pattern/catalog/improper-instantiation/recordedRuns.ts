// Values copied from the recorded runs in evidence/verify/improper-instantiation/results.tsv
// (research/verify/improper-instantiation/run.sh, 2026-12-09). Local runs on one machine (Apple M4
// Pro, go1.26.0, no Docker): GET requests to an httptest server on 127.0.0.1 with the Go snippet's
// code, netstat right after the runs, and go test -bench. recordedRuns.test.ts checks every value
// against that file.

export const RECORDED = {
  date: "2026-12-09",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  pgxVersion: "v5.13.0",
  /** 1,000 requests one after another. TIME_WAIT counts are from netstat after the runs. */
  sequential: {
    perRequest: {
      requests: 1000,
      accepted: 1000,
      openAfter: 1000,
      goroutinesAdded: 3000,
      clientTimeWait: 0,
      serverTimeWait: 1000,
    },
    perRequestClosed: {
      requests: 1000,
      accepted: 1000,
      openAfter: 0,
      goroutinesAdded: 0,
      clientTimeWait: 1000,
      serverTimeWait: 0,
    },
    shared: {
      requests: 1000,
      accepted: 1,
      openAfter: 1,
      goroutinesAdded: 3,
      clientTimeWait: 1,
      serverTimeWait: 0,
    },
  },
  /** 50 goroutines x 20 requests on one shared client, handler sleeps 1 ms, five runs each. */
  concurrent: {
    workers: 50,
    perWorker: 20,
    handlerDelayMs: 1,
    default: { idlePerHost: 2, accepted: [262, 147, 250, 148, 121], openAfter: 2 },
    tuned: { idlePerHost: 64, accepted: [50, 50, 50, 50, 61], openAfter: 50 },
  },
  /** go test -bench -benchmem -benchtime 500x -count 5: median ns/op, B/op, allocs/op. */
  bench: {
    httpPerRequest: { ns: 135_730, bytes: 22_248, allocs: 147 },
    httpShared: { ns: 50_663, bytes: 5_699, allocs: 62 },
    tlsPerRequest: { ns: 1_523_590, bytes: 142_179, allocs: 931 },
    tlsShared: { ns: 54_204, bytes: 5_986, allocs: 67 },
  },
  /** database-url.env parsed by pgxpool.ParseConfig. */
  pgx: {
    maxConns: 10,
    typoMaxConns: 14,
  },
} as const;

export type SequentialRun = keyof typeof RECORDED.sequential;
export type BenchName = keyof typeof RECORDED.bench;
