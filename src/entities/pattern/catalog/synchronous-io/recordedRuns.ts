// Values copied from evidence/verify/synchronous-io/results.tsv (research/verify/synchronous-io/
// run.sh, 2026-12-09). `model` holds the outputs of the site snippet's threads.ts, a model on a
// virtual clock: the same options always give the same numbers (simulation.test.ts replays them).
// `go` holds a local run on one machine, an Apple M4 Pro: the snippet's goroutines.go inside
// go test with GOMAXPROCS 4, thread and goroutine counts from runtime/metrics, read while the
// calls were held (waits on counts, not on time). recordedRuns.test.ts checks every value.

export interface ModelRun {
  readonly arrived: number;
  readonly answered: number;
  readonly timedOut: number;
  readonly p50Ms: number;
  readonly p99Ms: number;
  readonly maxQueued: number;
  readonly meanBusy: number;
  readonly peakBusy: number;
  readonly answeredPerSec: number;
}

export const RECORDED = {
  date: "2026-12-09",
  goVersion: "go1.26.0",
  cpu: "Apple M4 Pro",
  somaxconn: 128,
  config: {
    threadsMax: 200,
    cpuMs: 5,
    ioMs: 2_000,
    durationMs: 60_000,
    clientTimeoutMs: 10_000,
    seed: 42,
  },
  model: {
    blocking80: {
      arrived: 4_769,
      answered: 4_769,
      timedOut: 0,
      p50Ms: 2_005,
      p99Ms: 2_005,
      maxQueued: 0,
      meanBusy: 157.02,
      peakBusy: 190,
      answeredPerSec: 79.48,
    },
    async80: {
      arrived: 4_769,
      answered: 4_769,
      timedOut: 0,
      p50Ms: 2_005,
      p99Ms: 2_005,
      maxQueued: 0,
      meanBusy: 0.39,
      peakBusy: 6,
      answeredPerSec: 79.48,
    },
    blocking150: {
      arrived: 8_983,
      answered: 2_600,
      timedOut: 6_383,
      p50Ms: 16_523,
      p99Ms: 31_547,
      maxQueued: 2_983,
      meanBusy: 197.95,
      peakBusy: 200,
      answeredPerSec: 43.33,
    },
    async150: {
      arrived: 8_983,
      answered: 8_983,
      timedOut: 0,
      p50Ms: 2_005,
      p99Ms: 2_005,
      maxQueued: 0,
      meanBusy: 0.74,
      peakBusy: 9,
      answeredPerSec: 149.72,
    },
  },
  go: {
    gomaxprocs: 4,
    network: { calls: 100, threadsBefore: 5, threadsDuring: 7, goroutinesWaiting: 511 },
    syscall: { readers: 50, threadsBefore: 7, threadsDuring: 52, goroutinesInSyscall: 50 },
  },
} as const;

export type ModelRunName = keyof typeof RECORDED.model;
