// Values copied from the recorded runs in evidence/verify/anti-corruption-layer/results.tsv
// (research/verify/anti-corruption-layer/run.sh, 2026-12-07). The TypeScript compiler, ESLint and
// the transpiled lab code, run in process on two variants of one order service in
// research/verify/anti-corruption-layer/lab: "direct" reads the legacy order model in every
// file, "acl" translates it once in acl/fromLegacy.ts. recordedRuns.test.ts checks every value
// against that file.

export type Variant = "direct" | "acl";
export type Change = "statusRename" | "amountString";

/** A count per lab file; files with none are left out. */
export type CountByFile = Readonly<Record<string, number>>;

export const RECORDED = {
  date: "2026-12-07",
  typescript: "6.0.3",
  eslint: "10.15.0",
  node: "v24.21.0",
  /** Property reads of the legacy order's fields, per file. */
  legacyReads: {
    direct: {
      "billing/invoice.ts": 6,
      "billing/refund.ts": 3,
      "notify/email.ts": 3,
      "reports/daily.ts": 3,
      "shipping/label.ts": 2,
    },
    acl: { "acl/fromLegacy.ts": 8 },
  } satisfies Record<Variant, CountByFile>,
  /** Compiler errors per file after each legacy API change. */
  changes: {
    /** The legacy API renames ORD_ST to ORD_STAT. */
    statusRename: {
      direct: {
        "billing/refund.ts": 2,
        "notify/email.ts": 1,
        "reports/daily.ts": 1,
        "shipping/label.ts": 1,
      },
      acl: { "acl/cases.ts": 2, "acl/fromLegacy.ts": 2 },
    },
    /** The legacy API sends AMT as a decimal string instead of a float. */
    amountString: {
      direct: { "billing/invoice.ts": 1, "billing/refund.ts": 1, "reports/daily.ts": 1 },
      acl: { "acl/cases.ts": 2, "acl/fromLegacy.ts": 1 },
    },
  } satisfies Record<Change, Record<Variant, CountByFile>>,
  /** Math.floor(AMT * 100) on amounts from $0.01 to $100.00, before and after one fix. */
  money: {
    amounts: 10_000,
    wrongPerPath: 573,
    firstWrongCents: [29, 57, 58],
    paths: { direct: 3, acl: 1 },
    fix: { direct: { edits: 3, files: 3 }, acl: { edits: 1, files: 1 } },
  },
  /** The layer's own tests (acl/cases.ts through toOrder) before and after the fix. */
  layerTests: { cases: 2, failedBefore: 1, failedAfter: 0, amount: 19.99, got: 1998, want: 1999 },
  /** An unknown status code "03": the layer throws; the direct variant's email reads it as cancelled. */
  unknownStatus: { code: "03", directEmail: "cancelled" },
  layerSize: { translatorLines: 23, modelLines: 11 },
  /** Files the page's ESLint config flags for importing the legacy API outside src/acl. */
  eslintFlagged: { direct: 5, acl: 0 },
} as const;

/** The lab's service files and the layer's files, in the order the scenes draw them. */
export const LAB_FILES = {
  domain: [
    "billing/invoice.ts",
    "billing/refund.ts",
    "shipping/label.ts",
    "notify/email.ts",
    "reports/daily.ts",
  ],
  layer: ["acl/fromLegacy.ts", "acl/cases.ts"],
} as const;

export const total = (counts: CountByFile): number =>
  Object.values(counts).reduce((sum, count) => sum + count, 0);
