// Values copied from the recorded runs in evidence/verify/no-timeout/results.tsv
// (research/verify/no-timeout/run.sh, 2026-12-09). Local runs on one machine: the Go snippet's
// client and worker pool against a real HTTP server from net/http/httptest in the same go test
// process, and the snippet's gRPC service config applied by grpc-go. The counts come from
// waiting on counters (handlers held, connections open), not on elapsed time.
// recordedRuns.test.ts checks every value against that file.

export const RECORDED = {
  date: "2026-12-09",
  go: "go1.26.0",
  grpcGo: "v1.85.0",
  config: { callers: 100, workers: 10, jobs: 200, hangEvery: 5, timeoutMs: 100 },
  open: {
    none: { inFlight: 100, serverConns: 100, goroutinesAdded: 500 },
    clientTimeout: { inFlight: 0, serverConns: 0, timedOut: 100 },
  },
  pool: {
    none: { started: 50, ok: 40, timedOut: 0, failed: 0, inFlight: 10, notStarted: 150 },
    clientTimeout: { started: 200, ok: 160, timedOut: 40, failed: 0, inFlight: 0, notStarted: 0 },
    contextDeadline: { started: 200, ok: 160, timedOut: 40, failed: 0, inFlight: 0, notStarted: 0 },
  },
  grpc: { withConfig: "DeadlineExceeded", withoutConfig: "still_open_while_server_holds" },
} as const;

export type PoolRunName = keyof typeof RECORDED.pool;
