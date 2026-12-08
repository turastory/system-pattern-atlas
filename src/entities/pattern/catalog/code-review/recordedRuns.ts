// Values copied from the recorded runs in evidence/verify/code-review/results.tsv
// (research/verify/code-review/run.sh, 2026-12-08, one machine, no Docker). A constructed example:
// a Go shop repository gains a refund feature, sent once as one big pull request and once as five
// stacked small ones built from the same five steps. The numbers are properties of the diffs and
// of the review routing (git diff --numstat, hmarr/codeowners, go test), not a measure of how well
// people review. recordedRuns.test.ts checks every value against that file.

export type Step = "1-migration" | "2-billing" | "3-api" | "4-web" | "5-docs";

export interface FileDiff {
  readonly file: string;
  readonly added: number;
  readonly removed: number;
  readonly owner: string;
}

export interface PullRequestRun {
  readonly files: readonly FileDiff[];
  readonly owners: readonly string[];
  readonly test: "PASS" | "FAIL";
}

const f = (file: string, added: number, removed: number, owner: string): FileDiff => ({
  file,
  added,
  removed,
  owner,
});

const BIG_FILES: readonly FileDiff[] = [
  f("api/handlers.go", 4, 0, "@shop/api"),
  f("api/refund.go", 42, 0, "@shop/api"),
  f("api/refund_test.go", 35, 0, "@shop/api"),
  f("billing/refund.go", 49, 0, "@shop/payments"),
  f("billing/refund_test.go", 41, 0, "@shop/payments"),
  f("db/migrations/0007_refunds.sql", 10, 0, "@shop/dba"),
  f("docs/README.md", 1, 1, "@shop/docs"),
  f("docs/refunds.md", 14, 0, "@shop/docs"),
  f("web/src/RefundButton.tsx", 34, 0, "@shop/web"),
];

export const STEPS: readonly Step[] = ["1-migration", "2-billing", "3-api", "4-web", "5-docs"];

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  git: "2.54.0",
  cpu: "Apple M4 Pro",
  codeowners: "1.2.1",
  ajv: "8.17.1",
  big: {
    files: BIG_FILES,
    owners: ["@shop/api", "@shop/dba", "@shop/docs", "@shop/payments", "@shop/web"],
    test: "PASS",
  } satisfies PullRequestRun,
  small: {
    "1-migration": {
      files: [f("db/migrations/0007_refunds.sql", 10, 0, "@shop/dba")],
      owners: ["@shop/dba"],
      test: "PASS",
    },
    "2-billing": {
      files: [
        f("billing/refund.go", 49, 0, "@shop/payments"),
        f("billing/refund_test.go", 41, 0, "@shop/payments"),
      ],
      owners: ["@shop/payments"],
      test: "PASS",
    },
    "3-api": {
      files: [
        f("api/handlers.go", 4, 0, "@shop/api"),
        f("api/refund.go", 42, 0, "@shop/api"),
        f("api/refund_test.go", 35, 0, "@shop/api"),
      ],
      owners: ["@shop/api"],
      test: "PASS",
    },
    "4-web": {
      files: [f("web/src/RefundButton.tsx", 34, 0, "@shop/web")],
      owners: ["@shop/web"],
      test: "PASS",
    },
    "5-docs": {
      files: [f("docs/README.md", 1, 1, "@shop/docs"), f("docs/refunds.md", 14, 0, "@shop/docs")],
      owners: ["@shop/docs"],
      test: "PASS",
    },
  } satisfies Record<Step, PullRequestRun>,
  /** Both histories end in the same tree. */
  sameTree: true,
  unownedFiles: 0,
  /** hmarr/codeowners on a copy with `/web/  shop-web` appended as line 9. */
  brokenOwner: "line 9: invalid owner format 'shop-web' at position 19",
  ruleset: {
    openapiCommit: "b92256ce46b5b43d8b43e016c9a8158167a23b0a",
    operation: "repos/create-repo-ruleset",
    errors: "none",
    typo: "/rules/0/parameters must have required property 'required_approving_review_count'",
    wrongType: "/rules/0/parameters/required_approving_review_count must be integer",
  },
} as const;

export const linesOf = (files: readonly FileDiff[]): number =>
  files.reduce((sum, file) => sum + file.added + file.removed, 0);
