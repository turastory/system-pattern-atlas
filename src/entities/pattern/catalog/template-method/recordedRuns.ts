// Values copied from the recorded runs in evidence/verify/template-method/results.tsv
// (research/verify/template-method/run.sh, 2026-12-07). Local runs on one machine: three import
// jobs (users CSV, orders JSON, products TSV) written as three full copies and as one skeleton
// with steps, the same four tests on each before and after a fix to the shared skeleton, a base
// class refactor under an inheriting subclass, a renamed hook with and without
// noImplicitOverride, and three Go shapes. recordedRuns.test.ts checks every value against that
// file.

export const JOBS = ["users", "orders", "products"] as const;
export type Job = (typeof JOBS)[number];

export const TESTS = [
  "imports the valid rows",
  "skips and counts the invalid row",
  "reports the source name",
  "closes the source when parsing fails",
] as const;
export type TestName = (typeof TESTS)[number];

export const RECORDED = {
  date: "2026-12-07",
  node: "v24.21.0",
  go: "go1.26.0",
  typescript: "6.0.3",
  dup: {
    copiedFiles: 3,
    copiedLines: 57,
    copiedLinesInAll: 10,
    copiedDuplicatedLines: 30,
    skeletonLines: 27,
    stepsLines: 36,
    stepsLinesInAll: 2,
  },
  tests: {
    copied: { before: 9, after: 12, total: 12 },
    template: { before: 9, after: 12, total: 12 },
    failedBefore: "closes the source when parsing fails" as TestName,
  },
  fix: {
    copiedFilesEdited: ["orders.ts", "products.ts", "users.ts"],
    copiedLinesIgnoringSpace: 15,
    templateFilesEdited: ["importJob.ts"],
    templateLinesIgnoringSpace: 5,
  },
  fragile: {
    baseRowsBefore: 3,
    baseRowsAfter: 3,
    rowsBefore: 3,
    rowsAfter: 3,
    auditedBefore: 3,
    auditedAfter: 6,
    baseLinesChanged: 14,
    subclassFilesEdited: 0,
    hookAuditedBefore: 3,
    hookAuditedAfter: 3,
  },
  rename: {
    baseLooseTsc: 0,
    baseHooksTsc: ["TS4114", "TS4114", "TS4114"],
    looseTsc: 0,
    looseRows: 3,
    looseWithoutCurrency: 3,
    beforeWithoutCurrency: 0,
    hooksTsc: ["TS4113"],
  },
  goShapes: {
    funcs: { imported: 3, skipped: 1, error: null },
    iface: { imported: 3, skipped: 1, error: null },
    embed: { imported: 0, skipped: 0, error: 'bad line "ABC-1\\t1200"' },
    embedOuterParseCalls: 0,
    embedBaseParseCalls: 1,
    embedViaIface: { imported: 3, skipped: 1, error: null },
    embedViaIfaceOuterParseCalls: 1,
  },
} as const;
