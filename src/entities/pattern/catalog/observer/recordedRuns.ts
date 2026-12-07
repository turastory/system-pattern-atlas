// Values copied from the recorded runs in evidence/verify/observer/results.tsv
// (research/verify/observer/run.sh, 2026-12-08, one machine, no Docker). The lab in
// research/verify/observer/lab has one shop module in four states: orders.Service.Place calls
// email, analytics and loyalty itself ("direct") or notifies whoever subscribed through its
// Observer interface ("observer"), each before and after an invoice package joins as a fourth
// dependent. pitfalls.mjs measures three pitfalls in one Node process. recordedRuns.test.ts
// checks every value against that file.

export type Variant = "direct" | "observer";

/** Lines a file gained and lost when the invoice dependent was added. */
export interface FileDiff {
  readonly file: string;
  readonly added: number;
  readonly removed: number;
}

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  node: "v24.21.0",
  golangciLint: "2.15.0",
  /** go list -deps ./orders (shop packages) and OrderPlaced call sites in orders/orders.go. */
  shape: {
    directBefore: { deps: ["analytics", "email", "loyalty"], calls: 3, subscribes: 0 },
    directAfter: { deps: ["analytics", "email", "invoice", "loyalty"], calls: 4, subscribes: 0 },
    observerBefore: { deps: [], calls: 1, subscribes: 3 },
    observerAfter: { deps: [], calls: 1, subscribes: 4 },
  },
  /** git diff --numstat between the before and after states. */
  change: {
    direct: [
      { file: "cmd/app/main.go", added: 2, removed: 0 },
      { file: "invoice/invoice.go", added: 10, removed: 0 },
      { file: "orders/orders.go", added: 3, removed: 0 },
      { file: "orders/orders_test.go", added: 5, removed: 1 },
    ],
    observer: [
      { file: "cmd/app/main.go", added: 2, removed: 0 },
      { file: "invoice/invoice.go", added: 14, removed: 0 },
    ],
  } satisfies Record<Variant, readonly FileDiff[]>,
  /** golangci-lint depguard with the page's golangci.yml: imports of subscribers from orders. */
  depguard: { directBefore: 3, directAfter: 4, observerBefore: 0, observerAfter: 0 },
  /** 1000 short-lived widgets subscribing to a long-lived emitter; each closure holds 8192 numbers. */
  lapsed: {
    mounts: 1000,
    forgotten: { listeners: 1000, heapGrowthMib: 62.7, warnings: 1, warnedAt: 11 },
    off: { listeners: 0, heapGrowthMib: 0, warnings: 0, warnedAt: 0 },
    subjectSignal: { listeners: 0, heapGrowthMib: 0.2, warnings: 0, warnedAt: 0 },
    maxListeners: 10,
  },
  /** Three listeners, the middle one does 50 ms of synchronous work. Median of 5 emits. */
  slow: {
    workMs: 50,
    sync: { emitMs: 50.03, order: ["email", "report", "loyalty", "caller"] },
    deferred: { emitMs: 0.02, order: ["email", "loyalty", "caller", "report"] },
  },
  /** Three listeners, the middle one throws. */
  throws: {
    eventEmitter: { called: ["email", "analytics"], callerCaught: 1, uncaught: 0 },
    eventTarget: { called: ["email", "analytics", "loyalty"], callerCaught: 0, uncaught: 1 },
    subject: { called: ["email", "analytics", "loyalty"], delivered: 2, errors: 1 },
  },
} as const;

/** The dependents before invoice joins, in the order the scenes draw them. */
export const DEPENDENTS = ["email", "analytics", "loyalty"] as const;
export const ADDED = "invoice";
/** The three listeners of the pitfall runs. */
export const LISTENERS = ["email", "analytics", "loyalty"] as const;
export type ListenerName = (typeof LISTENERS)[number];

export const linesChanged = (diffs: readonly FileDiff[]): { added: number; removed: number } => ({
  added: diffs.reduce((sum, diff) => sum + diff.added, 0),
  removed: diffs.reduce((sum, diff) => sum + diff.removed, 0),
});
