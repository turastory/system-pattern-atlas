// Values copied from the recorded runs in evidence/verify/continuous-integration/results.tsv
// (research/verify/continuous-integration/run.sh, 2026-12-08, one machine, no Docker), written by
// gen-recorded.mjs. A constructed example: four developers change a small Go module for five days
// (research/verify/continuous-integration/ops.mjs), once merging into main every day and once
// merging week-long branches on day 5. Every merge passed the run: steps of the snippet's ci.yml
// before main moved. recordedRuns.test.ts checks every value against that file.

export type Dev = "ana" | "ben" | "cho" | "dan";

export interface ConflictCount {
  readonly hunks: number;
  readonly ours: number;
  readonly theirs: number;
  readonly base: number;
}

export interface BuildRun {
  readonly green: boolean;
  /** The ci.yml step that failed, or "" when the build was green. */
  readonly failedStep: string;
  /** The first line that names the failure. */
  readonly error: string;
}

/** One developer's integration into main, through the integration build. */
export interface Merge {
  readonly day: number;
  readonly dev: Dev;
  /** The changes this merge brought, as "d<day> <change>". */
  readonly changes: readonly string[];
  readonly oldestChangeDay: number;
  /** Files git could not merge, with what each held in conflict. */
  readonly conflicts: Readonly<Record<string, ConflictCount>>;
  /** Integration builds in order; the last one is green. */
  readonly builds: readonly BuildRun[];
  /** What the developer changed to make the build green. */
  readonly fixes: readonly {
    readonly file: string;
    readonly what: string;
    readonly sites: number;
  }[];
}

/** The build on a developer's own branch after a day's commit. */
export interface BranchBuild {
  readonly day: number;
  readonly dev: Dev;
  readonly green: boolean;
  readonly failedStep: string;
}

export interface Summary {
  readonly merges: number;
  readonly conflictedMerges: number;
  readonly files: number;
  readonly hunks: number;
  readonly lines: number;
  readonly integrationBuilds: number;
  readonly redIntegrationBuilds: number;
  readonly fixedSites: number;
  readonly branchBuilds: number;
  readonly greenBranchBuilds: number;
  readonly mainBuild: boolean;
  readonly routes: number;
}

export interface ModeRun {
  readonly merges: readonly Merge[];
  readonly branches: readonly BranchBuild[];
  readonly summary: Summary;
}

export const RECORDED: {
  readonly date: string;
  readonly go: string;
  readonly git: string;
  readonly cpu: string;
  readonly actionlint: string;
  readonly actionlintResult: string;
  /** Names of ci.yml's run: steps, in order. */
  readonly steps: readonly string[];
  /** Each developer's change on days 1 to 5. */
  readonly plan: Readonly<Record<Dev, readonly string[]>>;
  readonly daily: ModeRun;
  readonly weekly: ModeRun;
  /** Dan's day 3 change alone on the base, which has no test at the free shipping line. */
  readonly untested: { readonly change: string } & BuildRun;
} = {
  date: "2026-12-08",
  go: "go1.26.0",
  git: "git version 2.54.0 (Apple Git-157)",
  cpu: "Apple M4 Pro (14 cores)",
  actionlint: "1.7.7",
  actionlintResult: "no findings",
  steps: ["Vet", "Build", "Test"],
  plan: {
    ana: [
      "rename price.Total to price.Sum",
      "route /refunds",
      "config MaxItems = 30",
      "route /coupons",
      "route /search",
    ],
    ben: [
      "route /orders",
      "test: an order just below the free shipping line pays shipping",
      "route /carts",
      "config ReturnDays        = 14",
      "route /wishlist",
    ],
    cho: [
      "report.DailyRevenue calling the price function",
      "report.WeeklyRevenue calling the price function",
      "route /reports",
      "report.MonthlyRevenue calling the price function",
      "report.YearlyRevenue calling the price function",
    ],
    dan: [
      "config ShippingCents = 2500",
      "route /users",
      "config FreeShippingCents = 40000",
      "route /admin",
      "checkout.ItemCount",
    ],
  },
  daily: {
    merges: [
      {
        day: 1,
        dev: "ana",
        changes: ["d1 rename price.Total to price.Sum"],
        oldestChangeDay: 1,
        conflicts: {},
        builds: [
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [],
      },
      {
        day: 1,
        dev: "ben",
        changes: ["d1 route /orders"],
        oldestChangeDay: 1,
        conflicts: {},
        builds: [
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [],
      },
      {
        day: 1,
        dev: "cho",
        changes: ["d1 report.DailyRevenue calling the price function"],
        oldestChangeDay: 1,
        conflicts: {},
        builds: [
          {
            green: false,
            failedStep: "Vet",
            error: "vet: report/report.go:9:18: undefined: price.Total",
          },
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [
          {
            file: "report/report.go",
            what: "price.Total to price.Sum",
            sites: 1,
          },
        ],
      },
      {
        day: 1,
        dev: "dan",
        changes: ["d1 config ShippingCents = 2500"],
        oldestChangeDay: 1,
        conflicts: {},
        builds: [
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [],
      },
      {
        day: 2,
        dev: "ana",
        changes: ["d2 route /refunds"],
        oldestChangeDay: 2,
        conflicts: {},
        builds: [
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [],
      },
      {
        day: 2,
        dev: "ben",
        changes: ["d2 test: an order just below the free shipping line pays shipping"],
        oldestChangeDay: 2,
        conflicts: {},
        builds: [
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [],
      },
      {
        day: 2,
        dev: "cho",
        changes: ["d2 report.WeeklyRevenue calling the price function"],
        oldestChangeDay: 2,
        conflicts: {},
        builds: [
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [],
      },
      {
        day: 2,
        dev: "dan",
        changes: ["d2 route /users"],
        oldestChangeDay: 2,
        conflicts: {
          "server/routes.go": {
            hunks: 1,
            ours: 1,
            theirs: 1,
            base: 0,
          },
        },
        builds: [
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [],
      },
      {
        day: 3,
        dev: "ana",
        changes: ["d3 config MaxItems = 30"],
        oldestChangeDay: 3,
        conflicts: {},
        builds: [
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [],
      },
      {
        day: 3,
        dev: "ben",
        changes: ["d3 route /carts"],
        oldestChangeDay: 3,
        conflicts: {},
        builds: [
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [],
      },
      {
        day: 3,
        dev: "cho",
        changes: ["d3 route /reports"],
        oldestChangeDay: 3,
        conflicts: {
          "server/routes.go": {
            hunks: 1,
            ours: 1,
            theirs: 1,
            base: 0,
          },
        },
        builds: [
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [],
      },
      {
        day: 3,
        dev: "dan",
        changes: ["d3 config FreeShippingCents = 40000"],
        oldestChangeDay: 3,
        conflicts: {
          "config/config.go": {
            hunks: 1,
            ours: 2,
            theirs: 2,
            base: 0,
          },
        },
        builds: [
          {
            green: false,
            failedStep: "Test",
            error: "--- FAIL: TestDueChargesShippingJustBelowTheLine (0.00s)",
          },
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [
          {
            file: "checkout/checkout_test.go",
            what: "order 49000 to 39000",
            sites: 1,
          },
        ],
      },
      {
        day: 4,
        dev: "ana",
        changes: ["d4 route /coupons"],
        oldestChangeDay: 4,
        conflicts: {},
        builds: [
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [],
      },
      {
        day: 4,
        dev: "ben",
        changes: ["d4 config ReturnDays        = 14"],
        oldestChangeDay: 4,
        conflicts: {},
        builds: [
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [],
      },
      {
        day: 4,
        dev: "cho",
        changes: ["d4 report.MonthlyRevenue calling the price function"],
        oldestChangeDay: 4,
        conflicts: {},
        builds: [
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [],
      },
      {
        day: 4,
        dev: "dan",
        changes: ["d4 route /admin"],
        oldestChangeDay: 4,
        conflicts: {
          "server/routes.go": {
            hunks: 1,
            ours: 1,
            theirs: 1,
            base: 0,
          },
        },
        builds: [
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [],
      },
      {
        day: 5,
        dev: "ana",
        changes: ["d5 route /search"],
        oldestChangeDay: 5,
        conflicts: {},
        builds: [
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [],
      },
      {
        day: 5,
        dev: "ben",
        changes: ["d5 route /wishlist"],
        oldestChangeDay: 5,
        conflicts: {
          "server/routes.go": {
            hunks: 1,
            ours: 1,
            theirs: 1,
            base: 0,
          },
        },
        builds: [
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [],
      },
      {
        day: 5,
        dev: "cho",
        changes: ["d5 report.YearlyRevenue calling the price function"],
        oldestChangeDay: 5,
        conflicts: {},
        builds: [
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [],
      },
      {
        day: 5,
        dev: "dan",
        changes: ["d5 checkout.ItemCount"],
        oldestChangeDay: 5,
        conflicts: {},
        builds: [
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [],
      },
    ],
    branches: [
      {
        day: 1,
        dev: "ana",
        green: true,
        failedStep: "",
      },
      {
        day: 1,
        dev: "ben",
        green: true,
        failedStep: "",
      },
      {
        day: 1,
        dev: "cho",
        green: true,
        failedStep: "",
      },
      {
        day: 1,
        dev: "dan",
        green: true,
        failedStep: "",
      },
      {
        day: 2,
        dev: "ana",
        green: true,
        failedStep: "",
      },
      {
        day: 2,
        dev: "ben",
        green: true,
        failedStep: "",
      },
      {
        day: 2,
        dev: "cho",
        green: true,
        failedStep: "",
      },
      {
        day: 2,
        dev: "dan",
        green: true,
        failedStep: "",
      },
      {
        day: 3,
        dev: "ana",
        green: true,
        failedStep: "",
      },
      {
        day: 3,
        dev: "ben",
        green: true,
        failedStep: "",
      },
      {
        day: 3,
        dev: "cho",
        green: true,
        failedStep: "",
      },
      {
        day: 3,
        dev: "dan",
        green: false,
        failedStep: "Test",
      },
      {
        day: 4,
        dev: "ana",
        green: true,
        failedStep: "",
      },
      {
        day: 4,
        dev: "ben",
        green: true,
        failedStep: "",
      },
      {
        day: 4,
        dev: "cho",
        green: true,
        failedStep: "",
      },
      {
        day: 4,
        dev: "dan",
        green: true,
        failedStep: "",
      },
      {
        day: 5,
        dev: "ana",
        green: true,
        failedStep: "",
      },
      {
        day: 5,
        dev: "ben",
        green: true,
        failedStep: "",
      },
      {
        day: 5,
        dev: "cho",
        green: true,
        failedStep: "",
      },
      {
        day: 5,
        dev: "dan",
        green: true,
        failedStep: "",
      },
    ],
    summary: {
      merges: 20,
      conflictedMerges: 5,
      files: 5,
      hunks: 5,
      lines: 12,
      integrationBuilds: 22,
      redIntegrationBuilds: 2,
      fixedSites: 2,
      branchBuilds: 20,
      greenBranchBuilds: 19,
      mainBuild: true,
      routes: 10,
    },
  },
  weekly: {
    merges: [
      {
        day: 5,
        dev: "ana",
        changes: [
          "d1 rename price.Total to price.Sum",
          "d2 route /refunds",
          "d3 config MaxItems = 30",
          "d4 route /coupons",
          "d5 route /search",
        ],
        oldestChangeDay: 1,
        conflicts: {},
        builds: [
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [],
      },
      {
        day: 5,
        dev: "ben",
        changes: [
          "d1 route /orders",
          "d2 test: an order just below the free shipping line pays shipping",
          "d3 route /carts",
          "d4 config ReturnDays        = 14",
          "d5 route /wishlist",
        ],
        oldestChangeDay: 1,
        conflicts: {
          "server/routes.go": {
            hunks: 1,
            ours: 3,
            theirs: 3,
            base: 0,
          },
        },
        builds: [
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [],
      },
      {
        day: 5,
        dev: "cho",
        changes: [
          "d1 report.DailyRevenue calling the price function",
          "d2 report.WeeklyRevenue calling the price function",
          "d3 route /reports",
          "d4 report.MonthlyRevenue calling the price function",
          "d5 report.YearlyRevenue calling the price function",
        ],
        oldestChangeDay: 1,
        conflicts: {
          "server/routes.go": {
            hunks: 1,
            ours: 6,
            theirs: 1,
            base: 0,
          },
        },
        builds: [
          {
            green: false,
            failedStep: "Vet",
            error: "vet: report/report.go:9:18: undefined: price.Total",
          },
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [
          {
            file: "report/report.go",
            what: "price.Total to price.Sum",
            sites: 4,
          },
        ],
      },
      {
        day: 5,
        dev: "dan",
        changes: [
          "d1 config ShippingCents = 2500",
          "d2 route /users",
          "d3 config FreeShippingCents = 40000",
          "d4 route /admin",
          "d5 checkout.ItemCount",
        ],
        oldestChangeDay: 1,
        conflicts: {
          "config/config.go": {
            hunks: 1,
            ours: 3,
            theirs: 3,
            base: 0,
          },
          "server/routes.go": {
            hunks: 1,
            ours: 7,
            theirs: 2,
            base: 0,
          },
        },
        builds: [
          {
            green: false,
            failedStep: "Test",
            error: "--- FAIL: TestDueChargesShippingJustBelowTheLine (0.00s)",
          },
          {
            green: true,
            failedStep: "",
            error: "",
          },
        ],
        fixes: [
          {
            file: "checkout/checkout_test.go",
            what: "order 49000 to 39000",
            sites: 1,
          },
        ],
      },
    ],
    branches: [
      {
        day: 1,
        dev: "ana",
        green: true,
        failedStep: "",
      },
      {
        day: 1,
        dev: "ben",
        green: true,
        failedStep: "",
      },
      {
        day: 1,
        dev: "cho",
        green: true,
        failedStep: "",
      },
      {
        day: 1,
        dev: "dan",
        green: true,
        failedStep: "",
      },
      {
        day: 2,
        dev: "ana",
        green: true,
        failedStep: "",
      },
      {
        day: 2,
        dev: "ben",
        green: true,
        failedStep: "",
      },
      {
        day: 2,
        dev: "cho",
        green: true,
        failedStep: "",
      },
      {
        day: 2,
        dev: "dan",
        green: true,
        failedStep: "",
      },
      {
        day: 3,
        dev: "ana",
        green: true,
        failedStep: "",
      },
      {
        day: 3,
        dev: "ben",
        green: true,
        failedStep: "",
      },
      {
        day: 3,
        dev: "cho",
        green: true,
        failedStep: "",
      },
      {
        day: 3,
        dev: "dan",
        green: true,
        failedStep: "",
      },
      {
        day: 4,
        dev: "ana",
        green: true,
        failedStep: "",
      },
      {
        day: 4,
        dev: "ben",
        green: true,
        failedStep: "",
      },
      {
        day: 4,
        dev: "cho",
        green: true,
        failedStep: "",
      },
      {
        day: 4,
        dev: "dan",
        green: true,
        failedStep: "",
      },
      {
        day: 5,
        dev: "ana",
        green: true,
        failedStep: "",
      },
      {
        day: 5,
        dev: "ben",
        green: true,
        failedStep: "",
      },
      {
        day: 5,
        dev: "cho",
        green: true,
        failedStep: "",
      },
      {
        day: 5,
        dev: "dan",
        green: true,
        failedStep: "",
      },
    ],
    summary: {
      merges: 4,
      conflictedMerges: 3,
      files: 4,
      hunks: 4,
      lines: 28,
      integrationBuilds: 6,
      redIntegrationBuilds: 2,
      fixedSites: 5,
      branchBuilds: 20,
      greenBranchBuilds: 20,
      mainBuild: true,
      routes: 10,
    },
  },
  untested: {
    change: "config FreeShippingCents = 40000",
    green: true,
    failedStep: "",
    error: "",
  },
};
