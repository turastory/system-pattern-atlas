// Values copied from the recorded runs in evidence/verify/singleton/results.tsv
// (research/verify/singleton/run.sh, 2026-12-07, one machine, no Docker). The lab in
// research/verify/singleton/lab has: an HTTP client built per request or shared; a singleton
// with unsynchronized lazy init and one with sync.OnceValue; checkout code reading a singleton
// flag store or a store passed in. recordedRuns.test.ts checks every value against that file.

export const TESTS = [
  "TestClassicFlowByDefault",
  "TestNewFlowWhenEnabled",
  "TestReceiptV1ByDefault",
] as const;

export type TestName = (typeof TESTS)[number];

export const RECORDED = {
  date: "2026-12-07",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  golangciLint: "2.15.0",
  /** New connections a test server accepted for 100 sequential GET requests. */
  conns: { requests: 100, perRequest: 100, shared: 1 },
  /** Goroutines asking for the instance at once, trial after trial (no -race). */
  trials: {
    gomaxprocs: 14,
    goroutines: 8,
    lazy: { trials: 200, builtMoreThanOnce: 190, maxBuilt: 8, maxDistinct: 8 },
    once: { trials: 200, builtMoreThanOnce: 0, maxBuilt: 1, maxDistinct: 1 },
  },
  /** The same program built with -race, 20 trials. */
  race: {
    trials: 20,
    lazy: { exit: 66, reports: 4 },
    once: { exit: 0, reports: 0 },
  },
  /** Checkout tests reading the singleton flag store, and the same tests with a store passed in. */
  order: {
    alone: {
      TestClassicFlowByDefault: "PASS",
      TestNewFlowWhenEnabled: "PASS",
      TestReceiptV1ByDefault: "PASS",
    } satisfies Record<TestName, "PASS" | "FAIL">,
    together: {
      global: { result: "FAIL", failed: 1 },
      injected: { result: "PASS", failed: 0 },
    },
    seeds: 20,
    shuffle: {
      global: { pass: 8, fail: 12, failingSeeds: [2, 3, 4, 5, 7, 9, 11, 13, 14, 16, 18, 20] },
      injected: { pass: 20, fail: 0, failingSeeds: [] as readonly number[] },
    },
  },
  /** golangci-lint with the page's golangci.yml: issues per lab package. */
  lint: {
    globalflags: 1,
    globalcheckout: 0,
    flags: 0,
    injectedcheckout: 0,
    lazy: 2,
    once: 2,
    conns: 1,
  },
} as const;
