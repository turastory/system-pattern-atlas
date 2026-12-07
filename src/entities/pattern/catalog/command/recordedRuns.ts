// Values copied from the recorded runs in evidence/verify/command/results.tsv
// (research/verify/command/run.sh, 2026-12-08, one machine, no Docker). The lab in
// research/verify/command/lab has one shop module in four states: an admin toolbar (ui), a
// command line (cli) and a job runner (jobs) change products by calling catalog methods
// themselves ("direct") or by running command objects ("command"), each before and after a
// fourth action, a discount, is added. lab/measure runs the command-after state.
// recordedRuns.test.ts checks every value against that file.

export type Variant = "direct" | "command";

/** Lines a file gained and lost when the discount action was added. */
export interface FileDiff {
  readonly file: string;
  readonly added: number;
  readonly removed: number;
}

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  checkJsonschema: "0.33.0",
  /** The invokers' non-test code and the commands package, counted with go/parser. */
  shape: {
    directBefore: { calls: 15, cases: 12, commandTypes: 0 },
    directAfter: { calls: 20, cases: 16, commandTypes: 0 },
    commandBefore: { calls: 0, cases: 0, commandTypes: 3 },
    commandAfter: { calls: 0, cases: 0, commandTypes: 4 },
  },
  /** Catalog calls and action cases per invoker before the discount, in INVOKERS order. */
  perInvoker: {
    direct: [
      { calls: 9, cases: 6 },
      { calls: 3, cases: 3 },
      { calls: 3, cases: 3 },
    ],
  },
  /** git diff --numstat between the before and after states. */
  change: {
    direct: [
      { file: "catalog/catalog.go", added: 5, removed: 0 },
      { file: "cli/cli.go", added: 9, removed: 0 },
      { file: "cli/cli_test.go", added: 8, removed: 0 },
      { file: "jobs/jobs.go", added: 4, removed: 0 },
      { file: "jobs/jobs_test.go", added: 8, removed: 0 },
      { file: "ui/ui.go", added: 13, removed: 0 },
      { file: "ui/ui_test.go", added: 10, removed: 0 },
    ],
    command: [
      { file: "catalog/catalog.go", added: 5, removed: 0 },
      { file: "commands/discount.go", added: 23, removed: 0 },
      { file: "commands/discount_test.go", added: 5, removed: 0 },
      { file: "commands/registry.go", added: 4, removed: 3 },
    ],
  } satisfies Record<Variant, readonly FileDiff[]>,
  /** 1000 seeded commands through one History, all undone, then all redone. */
  undo: {
    tried: 1000,
    rejected: 21,
    recorded: 979,
    undone: 979,
    startRestored: true,
    redone: 979,
    endRestored: true,
  },
  /** A 15% discount applied and undone 1000 times from 1999 cents. */
  drift: {
    start: 1999,
    cycles: 1000,
    stored: { end: 1999, firstOffCycle: 0 },
    inverse: { end: 1980, firstOffCycle: 1 },
  },
  /** 100 restock messages of +1; every 10th delivery loses its acknowledgement. */
  retry: {
    messages: 100,
    withoutKey: { deliveries: 111, executed: 111, stockAdded: 111 },
    withKey: { deliveries: 111, executed: 100, stockAdded: 100 },
  },
  deadLetter: { maxAttempts: 3, deliveries: 3, deadLetters: 1, executed: 0 },
  serialize: {
    types: 4,
    roundTripEqual: 4,
    bytes: [
      { type: "set-price", bytes: 66 },
      { type: "rename", bytes: 68 },
      { type: "adjust-stock", bytes: 68 },
      { type: "apply-discount", bytes: 72 },
    ],
    callbackError: "json.UnsupportedTypeError",
  },
  schema: { metaschema: "OK", valid: 4, invalid: 3, rejected: 3 },
} as const;

/** The invokers, in the order the scenes draw them. */
export const INVOKERS = ["ui", "cli", "jobs"] as const;
export type Invoker = (typeof INVOKERS)[number];

/** The command types after the discount was added, in the order the scenes draw them. */
export const COMMAND_TYPES = ["set-price", "rename", "adjust-stock", "apply-discount"] as const;

export const linesChanged = (diffs: readonly FileDiff[]): { added: number; removed: number } => ({
  added: diffs.reduce((sum, diff) => sum + diff.added, 0),
  removed: diffs.reduce((sum, diff) => sum + diff.removed, 0),
});
