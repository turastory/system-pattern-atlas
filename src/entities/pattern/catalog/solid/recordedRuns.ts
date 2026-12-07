// Values copied from the recorded runs in evidence/verify/solid/results.tsv
// (research/verify/solid/run.sh, 2026-12-07). Local runs on one machine: one small Go module
// with a before and after shape per principle, the change applied to each, go test's cache,
// go list -deps, and golangci-lint 2.15.0 with the page's config. recordedRuns.test.ts checks
// every value against that file.

export const FAKES = ["reportFake", "uploadFake", "sweepFake"] as const;
export type Fake = (typeof FAKES)[number];

export const RECORDED = {
  date: "2026-12-07",
  go: "go1.26.0",
  golangciLint: "2.15.0",
  srp: {
    format: {
      mixedFiles: ["payroll.go", "payroll_test.go"],
      mixedRerun: 4,
      splitFiles: ["csvreport/csvreport.go", "csvreport/csvreport_test.go"],
      splitRerun: 2,
    },
    tax: {
      mixedFiles: ["payroll.go", "payroll_test.go"],
      mixedRerun: 4,
      splitFiles: ["pay/pay.go", "pay/pay_test.go"],
      splitRerun: 4,
    },
    tests: 4,
  },
  ocp: {
    switch: {
      before: ["export.go", "export_test.go"],
      edited: ["export.go"],
      added: ["tsv_test.go"],
    },
    registry: {
      before: ["csv.go", "export.go", "export_test.go", "json.go"],
      edited: [] as string[],
      added: ["tsv.go", "tsv_test.go"],
    },
    switchCasesAdded: 2,
  },
  lsp: {
    mapPassed: 4,
    boundedPassed: 3,
    boundedFailed: ["keeps every key put"],
    checks: 4,
    users: 5,
    boundedCap: 3,
    mapLoggedIn: 5,
    boundedLoggedIn: 3,
  },
  isp: {
    storageMethods: 8,
    fat: {
      methods: { reportFake: 8, uploadFake: 8, sweepFake: 8 },
      stubs: { reportFake: 6, uploadFake: 7, sweepFake: 6 },
      total: 24,
      unusedStubs: 19,
      interfaces: 1,
    },
    split: {
      methods: { reportFake: 2, uploadFake: 1, sweepFake: 2 },
      stubs: { reportFake: 0, uploadFake: 0, sweepFake: 0 },
      total: 5,
      unusedStubs: 0,
      interfaces: 6,
    },
    compactFatBrokenFakes: 3,
    compactSplitBrokenFakes: 0,
  },
  dip: {
    directDeps: 164,
    invertedDeps: 60,
    directHasNetSmtp: true,
    invertedHasNetSmtp: false,
    directSendWithoutSmtp: "connection refused",
  },
  lint: { issues: 2, interfacebloat: 8, max: 4 },
} as const;
