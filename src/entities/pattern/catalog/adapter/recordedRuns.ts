// Values copied from the recorded runs in evidence/verify/adapter/results.tsv
// (research/verify/adapter/run.sh, 2026-12-07, one machine, no Docker). The lab in
// research/verify/adapter/lab has one shop module in four states: checkout calling a payment SDK
// directly ("direct") or through payments.Gateway and an object adapter ("adapted"), each before
// and after swapping the acme SDK for zeta. recordedRuns.test.ts checks every value against that
// file.

export type Variant = "direct" | "adapted";

/** Lines a file gained and lost in the SDK swap. */
export interface FileDiff {
  readonly file: string;
  readonly added: number;
  readonly removed: number;
}

export const RECORDED = {
  date: "2026-12-07",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  golangciLint: "2.15.0",
  /** Files that import an SDK, and SDK calls, before and after the swap. */
  sdkUse: {
    direct: {
      before: {
        files: 5,
        calls: 5,
        list: {
          "checkout/giftcard.go": 1,
          "checkout/order.go": 1,
          "checkout/refund.go": 1,
          "checkout/subscription.go": 1,
          "checkout/wire.go": 1,
        },
      },
      after: { files: 5, calls: 8 },
    },
    adapted: {
      before: { files: 2, calls: 3, list: { "payments/acme.go": 2, "payments/wire.go": 1 } },
      after: { files: 2, calls: 4 },
    },
  },
  /** git diff --numstat between the before and after states. */
  swap: {
    direct: [
      { file: "checkout/giftcard.go", added: 7, removed: 6 },
      { file: "checkout/order.go", added: 7, removed: 6 },
      { file: "checkout/refund.go", added: 3, removed: 3 },
      { file: "checkout/subscription.go", added: 7, removed: 6 },
      { file: "checkout/wire.go", added: 2, removed: 2 },
    ],
    adapted: [
      { file: "payments/acme.go", added: 0, removed: 33 },
      { file: "payments/wire.go", added: 2, removed: 2 },
      { file: "payments/zeta.go", added: 29, removed: 0 },
    ],
  } satisfies Record<Variant, readonly FileDiff[]>,
  /** golangci-lint depguard with the page's golangci.yml: issues per state. */
  depguard: { adaptedBefore: 0, adaptedAfter: 0, directBefore: 5 },
  /** go test -bench, median of 6 runs with -cpu 1. */
  bench: {
    chargeDirect: { ns: 43.94, allocs: 2, bytes: 55 },
    chargeAdapter: { ns: 46.17, allocs: 2, bytes: 55 },
    noopDirect: { ns: 0.76, allocs: 0, bytes: 0 },
    noopAdapter: { ns: 1.26, allocs: 0, bytes: 0 },
  },
} as const;

/** The checkout files every state has, in the order the scenes draw them. */
export const CHECKOUT_FILES = [
  "checkout/order.go",
  "checkout/subscription.go",
  "checkout/giftcard.go",
  "checkout/refund.go",
  "checkout/wire.go",
] as const;

export const linesChanged = (diffs: readonly FileDiff[]): { added: number; removed: number } => ({
  added: diffs.reduce((sum, diff) => sum + diff.added, 0),
  removed: diffs.reduce((sum, diff) => sum + diff.removed, 0),
});
