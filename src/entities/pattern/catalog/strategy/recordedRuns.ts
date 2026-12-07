// Values copied from the recorded runs in evidence/verify/strategy/results.tsv
// (research/verify/strategy/run.sh, 2026-12-08, one machine, no Docker). The lab in
// research/verify/strategy/lab has one retry module in four states: the backoff policy picked by
// a switch on its name in every function that cares ("switch"), or one type per policy behind a
// Policy interface built from the name through a registry map ("strategy"), each before and
// after an exponential policy is added. recordedRuns.test.ts checks every value against that file.

export type Variant = "switch" | "strategy";

/** Lines a file gained and lost when the exponential policy was added. */
export interface FileDiff {
  readonly file: string;
  readonly added: number;
  readonly removed: number;
  /** The file didn't exist before. */
  readonly isNew: boolean;
}

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  grpcGo: "v1.83.2",
  /** Non-test code, counted with go/parser. */
  shape: {
    switchBefore: { switches: 3, cases: 6, types: 0 },
    switchAfter: { switches: 3, cases: 9, types: 0 },
    strategyBefore: { switches: 0, cases: 0, types: 2 },
    strategyAfter: { switches: 0, cases: 0, types: 3 },
  },
  /** git diff --numstat between the before and after states. */
  change: {
    switch: [
      { file: "backoff/config.go", added: 4, removed: 2, isNew: false },
      { file: "backoff/delay.go", added: 6, removed: 0, isNew: false },
      { file: "backoff/delay_test.go", added: 2, removed: 0, isNew: false },
      { file: "backoff/describe.go", added: 2, removed: 0, isNew: false },
      { file: "backoff/describe_test.go", added: 1, removed: 0, isNew: false },
      { file: "backoff/validate.go", added: 7, removed: 0, isNew: false },
      { file: "backoff/validate_test.go", added: 2, removed: 0, isNew: false },
    ],
    strategy: [
      { file: "backoff/backoff.go", added: 4, removed: 2, isNew: false },
      { file: "backoff/exponential.go", added: 34, removed: 0, isNew: true },
      { file: "backoff/exponential_test.go", added: 18, removed: 0, isNew: true },
    ],
  } satisfies Record<Variant, readonly FileDiff[]>,
  /** go test -json: leaf test cases that passed. */
  testCases: { switchBefore: 12, switchAfter: 17, strategyBefore: 7, strategyAfter: 9 },
  /** go test -bench -benchmem -count 10: one Delay call per op, exponential policy. */
  bench: {
    switch: { medianNs: 2.73, minNs: 2.65, maxNs: 2.79, allocs: 0 },
    interface: { medianNs: 2.45, minNs: 2.36, maxNs: 2.52, allocs: 0 },
    func: { medianNs: 2.51, minNs: 2.48, maxNs: 2.55, allocs: 0 },
  },
  /** grpc-go parsing service configs as a channel's default config. */
  grpc: {
    pageConfig: "ok",
    unknownOnly: "no supported policies found in config",
    registered: {
      pick_first: true,
      round_robin: true,
      least_request_experimental: false,
      decorrelated_jitter: false,
    },
    leastRequestAfterImport: true,
  },
} as const;

/** The functions that switch on the policy name, in the order the scenes draw them. */
export const SWITCH_FUNCS = ["Delay", "Validate", "Describe"] as const;

/** Policies before and after the change, in the order the scenes draw them. */
export const POLICIES = ["constant", "linear", "exponential"] as const;

export const linesChanged = (diffs: readonly FileDiff[]): { added: number; removed: number } => ({
  added: diffs.reduce((sum, diff) => sum + diff.added, 0),
  removed: diffs.reduce((sum, diff) => sum + diff.removed, 0),
});
