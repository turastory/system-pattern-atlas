// Values copied from the recorded runs in evidence/verify/dependency-injection/results.tsv
// (research/verify/dependency-injection/run.sh, 2026-12-07). Local runs on one machine: a signup
// service written with hidden dependencies (it builds its SQLite store and mail API client and
// reads the system clock) and with constructor injection, in TypeScript (Node 24) and Go, the
// same six tests on each, a mailer swap, and a new dependency nobody wired. recordedRuns.test.ts
// checks every value against that file.

export const TESTS = [
  "stores a new user",
  "rejects a duplicate",
  "rejects an invalid email",
  "sends a welcome mail",
  "ends the trial 14 days later across a leap day",
  "keeps the user when mail fails",
] as const;

export type TestName = (typeof TESTS)[number];

export const RECORDED = {
  date: "2026-12-07",
  node: "v24.21.0",
  go: "go1.26.0",
  typescript: "6.0.3",
  golangciLint: "2.15.0",
  repeat: 30,
  ts: {
    hiddenNoInfra: {
      passed: 1,
      failed: TESTS.filter((name) => name !== "rejects an invalid email"),
    },
    hiddenInfra: {
      passed: 5,
      failed: ["ends the trial 14 days later across a leap day"],
      medianMs: 16.165,
    },
    injectedFakes: { passed: 6, failed: [], medianMs: 0.01 },
    injectedIntegration: { passed: 6, failed: [], medianMs: 10.152 },
  },
  goRuns: {
    hiddenNoInfra: { passed: 1, total: 6 },
    hiddenInfra: { passed: 5, total: 6, failed: "TestTrialEndsFourteenDaysLaterAcrossLeapDay" },
    injected: { passed: 6, total: 6 },
    newDepBuild: "cmd/app/main.go:33:38: not enough arguments in call to injected.NewInviteService",
  },
  swap: {
    hiddenNewSites: ["invite.ts", "passwordReset.ts", "signup.ts"],
    hiddenFilesEdited: ["invite.ts", "passwordReset.ts", "signup.ts"],
    hiddenFilesAdded: ["outboxMailer.ts"],
    hiddenEditedLines: 12,
    injectedFilesEdited: ["main.ts"],
    injectedFilesAdded: ["adapters/outbox.ts"],
    injectedEditedLines: 5,
  },
  wiring: {
    requests: [
      "signup",
      "passwordReset",
      "signup",
      "signup",
      "passwordReset",
      "invite",
      "signup",
      "invite",
    ],
    manualTscErrors: 1,
    manualTscFirst: "injected/main.ts(13,13): error TS2554: Expected 2 arguments, but got 1.",
    containerTscErrors: 0,
    containerStartup: "no provider for linkSigner",
    locatorTscErrors: 0,
    locatorStartup: "ok",
    locatorFailedAt: 6,
    locatorError: "no service registered for linkSigner",
    manualRootLines: 15,
    containerRootLines: 18,
    containerLines: 26,
    containerRegistrations: 6,
    manualConstructorCalls: 5,
  },
  lint: {
    hidden:
      "hidden/signup.go:23 os.Getenv;hidden/signup.go:57 time.Now;hidden/signup.go:64 http.Post",
    injectedAndRoot: "0 issues.",
  },
} as const;
