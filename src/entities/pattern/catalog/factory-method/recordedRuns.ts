// Values copied from the recorded runs in evidence/verify/factory-method/results.tsv
// (research/verify/factory-method/run.sh, 2026-12-07, one machine, no Docker). The lab in
// research/verify/factory-method/lab has one notify module in seven states: five service files
// that build smtp.Mailer with a composite literal ("direct") or ask a factory method for a
// mail.Mailer ("factory"), each before and after adding a required field ("field") and a new
// product type ("product"), plus "direct-missed", where one call site wasn't updated.
// recordedRuns.test.ts checks every value against that file.

export type Variant = "direct" | "factory";
export type Change = "field" | "product";

/** Lines a file gained and lost in one change. */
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
  /** Product composite literals in non-test files, and tests that need a TCP listener. */
  count: {
    directBefore: { files: 5, sites: 5, tests: 5, listenerTests: 5 },
    directProduct: { files: 5, sites: 10, tests: 6, listenerTests: 6 },
    factoryBefore: { files: 1, sites: 1, tests: 6, listenerTests: 0 },
    factoryProduct: { files: 1, sites: 2, tests: 7, listenerTests: 0 },
  },
  /** git diff --numstat from the before state. */
  change: {
    direct: {
      field: [
        { file: "config/config.go", added: 6, removed: 3 },
        { file: "mail/smtp/smtp.go", added: 15, removed: 5 },
        { file: "services/alert.go", added: 1, removed: 1 },
        { file: "services/digest.go", added: 1, removed: 1 },
        { file: "services/invoice.go", added: 1, removed: 1 },
        { file: "services/reset.go", added: 1, removed: 1 },
        { file: "services/services_test.go", added: 2, removed: 1 },
        { file: "services/signup.go", added: 1, removed: 1 },
      ],
      product: [
        { file: "config/config.go", added: 3, removed: 0 },
        { file: "mail/sendapi/sendapi.go", added: 34, removed: 0 },
        { file: "services/alert.go", added: 5, removed: 0 },
        { file: "services/digest.go", added: 5, removed: 0 },
        { file: "services/invoice.go", added: 5, removed: 0 },
        { file: "services/reset.go", added: 5, removed: 0 },
        { file: "services/services_test.go", added: 33, removed: 0 },
        { file: "services/signup.go", added: 5, removed: 0 },
      ],
    },
    factory: {
      field: [
        { file: "config/config.go", added: 6, removed: 3 },
        { file: "mail/mail.go", added: 1, removed: 1 },
        { file: "mail/mail_test.go", added: 3, removed: 2 },
        { file: "mail/smtp/smtp.go", added: 15, removed: 5 },
      ],
      product: [
        { file: "config/config.go", added: 3, removed: 0 },
        { file: "mail/mail.go", added: 4, removed: 0 },
        { file: "mail/mail_test.go", added: 12, removed: 0 },
        { file: "mail/sendapi/sendapi.go", added: 34, removed: 0 },
      ],
    },
  } satisfies Record<Variant, Record<Change, readonly FileDiff[]>>,
  /** direct-missed: invoice.go left out Timeout. */
  missed: {
    build: "PASS",
    failingTests: ["TestSendInvoice"],
    error: "smtp: Timeout must be positive",
  },
  /** golangci-lint with the page's golangci.yml: depguard and exhaustruct_v5 issues. */
  lint: {
    directBefore: { depguard: 5, exhaustruct: 0 },
    directMissed: { depguard: 5, exhaustruct: 1 },
    factoryField: { depguard: 0, exhaustruct: 0 },
    factoryProduct: { depguard: 0, exhaustruct: 0 },
  },
  /** go test -bench, median of 6 runs with -cpu 1. */
  bench: {
    literal: { ns: 1.85, allocs: 0, bytes: 0 },
    factoryCall: { ns: 1.75, allocs: 0, bytes: 0 },
    factoryField: { ns: 15.84, allocs: 1, bytes: 48 },
  },
} as const;

/** The five service files, in the order the scenes draw them. */
export const SERVICE_FILES = [
  "services/signup.go",
  "services/reset.go",
  "services/invoice.go",
  "services/digest.go",
  "services/alert.go",
] as const;

export const linesChanged = (diffs: readonly FileDiff[]): { added: number; removed: number } => ({
  added: diffs.reduce((sum, diff) => sum + diff.added, 0),
  removed: diffs.reduce((sum, diff) => sum + diff.removed, 0),
});

export const isTest = (file: string): boolean => file.endsWith("_test.go");
