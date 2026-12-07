// Values copied from the recorded runs in evidence/verify/layered-architecture/results.tsv
// (research/verify/layered-architecture/run.sh, 2026-12-07). Local runs on one machine: a member
// API written twice in TypeScript (one handler that does everything, and three layers), the
// same layers in Go, the page's ESLint config and a depguard config. recordedRuns.test.ts checks
// every value against that file.

export const RECORDED = {
  date: "2026-12-07",
  node: "v24.21.0",
  go: "go1.26.0",
  typescript: "6.0.3",
  eslint: "10.15.0",
  golangciLint: "2.15.0",
  rule: {
    points: 1500,
    mixedCopies: 2,
    layeredCopies: 1,
    /** HTTP grade / report grade for member 1 at 1,500 points. */
    before: "gold/gold",
    oneCopyChanged: "silver/gold",
    after: "silver/silver",
    mixedFilesEdited: ["app.ts", "cli.ts"],
    layeredFilesEdited: ["business/member.ts"],
  },
  closed: {
    businessMethods: 6,
    passThrough: ["listMembers", "renameMember", "deleteMember"],
    goBusinessMethods: 6,
    goPassThrough: ["Find", "Rename", "Delete"],
  },
  open: {
    businessMethods: 3,
    passThrough: 0,
    presentationFilesImportingData: ["memberController.ts", "report.ts"],
    closedEslintErrors: 2,
    openEslintErrors: 0,
  },
  field: {
    mixedFilesEdited: ["app.ts"],
    mixedLines: 7,
    layeredFilesEdited: [
      "business/memberService.ts",
      "data/memberRepository.ts",
      "presentation/dto.ts",
      "presentation/memberController.ts",
    ],
    layeredLines: 22,
  },
  upward: {
    tscErrors: 0,
    eslintErrors: 1,
    eslintMessage: "src/data/memberRepository.ts:4 no-restricted-imports",
    goBuild: "ok",
    goLint:
      "data/repository.go:7:2: import 'example.com/layers/presentation/dto' is not allowed from list 'data': data access does not import presentation types (depguard)",
    goCycleBuild:
      "imports example.com/layers/business from controller.go: import cycle not allowed",
  },
  bench: { throughLayersNs: 19.67, repositoryDirectNs: 19.82 },
} as const;
