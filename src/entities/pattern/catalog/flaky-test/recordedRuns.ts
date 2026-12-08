// Values copied from the recorded runs in evidence/verify/flaky-test/results.tsv
// (research/verify/flaky-test/run.sh) and retry.tsv (run-retry.sh), 2026-12-08, one machine, no
// Docker. A constructed lab: lab/ts (vitest) and lab/go (go test) in a "before" state with flaky
// tests and an "after" state with the fixes. recordedRuns.test.ts checks every value against
// those files.

/** Failures per vitest test in one batch of runs, by the lab's test. */
export interface TsTests {
  readonly timing: number;
  readonly portA: number;
  readonly portB: number;
  readonly random: number;
  readonly retryPlain: number;
  readonly order: number;
}

export interface TsBatch {
  readonly runs: number;
  /** Runs in which at least one test failed. */
  readonly failedRuns: number;
  readonly tests: TsTests;
}

export interface GoResult {
  readonly failed: number;
  readonly runs: number;
}

export const RECORDED = {
  date: "2026-12-08",
  node: "v24.21.0",
  goVersion: "go1.26.0",
  vitest: "5.1.2",
  cpu: "Apple M4 Pro",
  actionlint: "1.7.7",
  runs: 200,
  ts: {
    beforeDefault: {
      runs: 200,
      failedRuns: 84,
      tests: { timing: 11, portA: 33, portB: 34, random: 5, retryPlain: 10, order: 0 },
    },
    beforeShuffle: {
      runs: 200,
      failedRuns: 142,
      tests: { timing: 10, portA: 39, portB: 40, random: 5, retryPlain: 8, order: 104 },
    },
    afterShuffle: {
      runs: 200,
      failedRuns: 0,
      tests: { timing: 0, portA: 0, portB: 0, random: 0, retryPlain: 0, order: 0 },
    },
  } satisfies Record<string, TsBatch>,
  /** The test with retry: 2 in the before state; it failed in no run of either batch. */
  retryTwoFailed: { beforeDefault: 0, beforeShuffle: 0 },
  go: {
    /** go test -count=200 on the whole before package. */
    beforeCount: {
      TestExportSleep: { failed: 14, runs: 200 },
      TestRegisters: { failed: 0, runs: 200 },
      TestStartsEmpty: { failed: 199, runs: 200 },
    },
    /** go test -count=200 -run TestExportSleep. */
    beforeSleep: { TestExportSleep: { failed: 15, runs: 200 } },
    /** go test -count=1 -shuffle=N for N = 1 to 200, the two registry tests only. */
    beforeShuffle: {
      TestRegisters: { failed: 0, runs: 200 },
      TestStartsEmpty: { failed: 97, runs: 200 },
    },
    /** go test -race -count=200 -shuffle=on -cpu 1,2,4 on the after package. */
    after: {
      TestExportSleep: { failed: 0, runs: 600 },
      TestRegisters: { failed: 0, runs: 600 },
      TestStartsEmpty: { failed: 0, runs: 600 },
    },
  } satisfies Record<string, Record<string, GoResult>>,
  /** run-retry.sh: tests/retry.test.ts of the before state alone, 200 runs. */
  retry: {
    runs: 200,
    /** Runs by the number of attempts the retry: 2 test took. */
    attempts: { 1: 188, 2: 12, 3: 0 } as Readonly<Record<number, number>>,
    plainFailed: 7,
    retriedFailed: 0,
    /** Runs in which the retry: 2 test failed at first and then passed. */
    retriedPassed: 12,
  },
} as const;
