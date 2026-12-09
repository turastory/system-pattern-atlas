// Values copied from the recorded runs in evidence/verify/fallacies-distributed/results.tsv
// (research/verify/fallacies-distributed/run.sh, 2026-12-09). A simulation, not a measurement:
// the Go snippet's payment client and server over its seeded fake network (mulberry32 seed 1),
// 1,000 charge calls per run on a virtual clock in one goroutine, run with go test on one
// machine. recordedRuns.test.ts checks every value against that file and replays the runs with
// the TypeScript snippet.

export const RECORDED = {
  date: "2026-12-09",
  go: "go1.26.0",
  grpcGo: "v1.85.0",
  calls: 1000,
  seed: 1,
  network: { lossRate: 0.02, oneWayMs: 20, jitterMs: 10 },
  policy: {
    attemptTimeoutMs: 100,
    maxAttempts: 4,
    initialBackoffMs: 100,
    maxBackoffMs: 1000,
    backoffMultiplier: 2,
    deadlineMs: 1500,
  },
  runs: {
    assume: {
      loss: 0,
      ok: 1000,
      hung: 0,
      failed: 0,
      attempts: 1000,
      charges: 1000,
      duplicates: 0,
      chargedNotOk: 0,
      p50Ms: 49.91,
      p99Ms: 58.42,
      maxMs: 59.88,
    },
    naive: {
      loss: 0.02,
      ok: 962,
      hung: 38,
      failed: 0,
      attempts: 1000,
      charges: 979,
      duplicates: 0,
      chargedNotOk: 17,
      p50Ms: 49.91,
      p99Ms: 58.68,
      maxMs: 59.57,
    },
    retry: {
      loss: 0.02,
      ok: 1000,
      hung: 0,
      failed: 0,
      attempts: 1040,
      charges: 1019,
      duplicates: 19,
      chargedNotOk: 0,
      p50Ms: 50.12,
      p99Ms: 252.46,
      maxMs: 257.77,
    },
    idempotent: {
      loss: 0.02,
      ok: 1000,
      hung: 0,
      failed: 0,
      attempts: 1040,
      charges: 1000,
      duplicates: 0,
      chargedNotOk: 0,
      p50Ms: 50.12,
      p99Ms: 252.46,
      maxMs: 257.77,
    },
  },
  fetch: {
    itemBytes: 2048,
    lan: { oneWayMs: 0.25, bytesPerMs: 125_000, chattyMs: 51.8, batchMs: 2.14, allMs: 164.34 },
    wan: { oneWayMs: 20, bytesPerMs: 1_250, chattyMs: 4179.84, batchMs: 204.0, allMs: 16424.16 },
  },
} as const;

export type RunName = keyof typeof RECORDED.runs;
export type LinkName = "lan" | "wan";
