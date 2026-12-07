// Values copied from the recorded runs in evidence/verify/repository/results.tsv
// (research/verify/repository/run.sh, 2026-12-07, Node v24.21.0 with node:sqlite and SQLite
// 3.53.4, one machine, no Docker). The lab in research/verify/repository/lab has one shop in four
// states: domain code that builds SQL inline ("inline"), and domain code that calls
// CustomerRepository with a SQL implementation and an in-memory fake ("repo"), each before and
// after renaming customers.email to email_address. lab/query-shape reads one screen three ways.
// recordedRuns.test.ts checks every value against that file.

export type Variant = "inline" | "repo";

/** Lines a file gained and lost in the column rename. */
export interface FileDiff {
  readonly file: string;
  readonly added: number;
  readonly removed: number;
}

export const RECORDED = {
  date: "2026-12-07",
  node: "v24.21.0",
  sqlite: "3.53.4",
  cpu: "Apple M4 Pro",
  /** SQL strings in non-test code, and the ones naming the email column (before the rename). */
  sql: {
    inline: {
      files: 5,
      sites: 9,
      columnSites: 8,
      list: {
        "shop/checkout.ts": 1,
        "shop/marketing.ts": 1,
        "shop/receipt.ts": 1,
        "shop/signup.ts": 2,
        "shop/support.ts": 3,
      },
    },
    repo: { files: 1, sites: 8, columnSites: 5, list: { "shop/sqlRepositories.ts": 5 } },
  },
  /** git diff --numstat between the before and after states. */
  rename: {
    inline: [
      { file: "schema.sql", added: 1, removed: 1 },
      { file: "shop/checkout.ts", added: 1, removed: 1 },
      { file: "shop/marketing.ts", added: 1, removed: 1 },
      { file: "shop/receipt.ts", added: 1, removed: 1 },
      { file: "shop/signup.ts", added: 2, removed: 2 },
      { file: "shop/support.ts", added: 3, removed: 3 },
      { file: "test/checkout.test.ts", added: 1, removed: 1 },
    ],
    repo: [
      { file: "schema.sql", added: 1, removed: 1 },
      { file: "shop/sqlRepositories.ts", added: 5, removed: 5 },
    ],
  } satisfies Record<Variant, readonly FileDiff[]>,
  /** node --test: every test, then the five domain tests with node:sqlite blocked. */
  tests: {
    inline: { tests: 5, pass: 5, dbTestFiles: 5, noDb: { tests: 5, pass: 0 } },
    repo: { tests: 6, pass: 6, dbTestFiles: 1, noDb: { tests: 5, pass: 5 } },
  },
  /** The 50 newest of 1,000 orders with their customer's name, read three ways. */
  shape: {
    page: 50,
    orders: 1000,
    customers: 200,
    generic: { statements: 51, rows: 1050 },
    batched: { statements: 2, rows: 1050 },
    shaped: { statements: 1, rows: 50 },
  },
  /** The page's schema.sql on SQLite: plan of recentWithCustomer. */
  plan: "SCAN o USING INDEX orders_created_at",
} as const;

/** The domain files every state has, in the order the scenes draw them. */
export const DOMAIN_FILES = [
  "shop/signup.ts",
  "shop/checkout.ts",
  "shop/receipt.ts",
  "shop/marketing.ts",
  "shop/support.ts",
] as const;

export const linesChanged = (diffs: readonly FileDiff[]): { added: number; removed: number } => ({
  added: diffs.reduce((sum, diff) => sum + diff.added, 0),
  removed: diffs.reduce((sum, diff) => sum + diff.removed, 0),
});
