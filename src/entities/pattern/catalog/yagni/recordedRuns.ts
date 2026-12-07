// Values copied from the recorded runs in evidence/verify/yagni/results.tsv
// (research/verify/yagni/run.sh, 2026-12-08, one machine, no Docker). A constructed example: the
// lab in research/verify/yagni/lab has one report module in six states. "simple" writes the
// monthly export as CSV with one function; "plugin" adds what the team presumed it would need (an
// Exporter interface, a format registry, options and configurable fields) with CSV as the only
// format. "-stream" is the change that actually came; "-json" is the change the plugin design
// presumed. recordedRuns.test.ts checks every value against that file.

export type Variant = "simple" | "plugin";
export type Change = "stream" | "json";

export interface Shape {
  readonly codeFiles: number;
  readonly testFiles: number;
  readonly codeLines: number;
  readonly testLines: number;
  readonly tests: number;
  readonly exported: number;
  readonly interfaces: number;
}

/** Lines a file gained and lost in a change; `created` when the file is new. */
export interface FileDiff {
  readonly file: string;
  readonly added: number;
  readonly removed: number;
  readonly created?: boolean;
}

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  actionlint: "1.7.7",
  /** go/ast counts per state (lab/tools/count). */
  shape: {
    simple: {
      codeFiles: 3,
      testFiles: 2,
      codeLines: 46,
      testLines: 31,
      tests: 2,
      exported: 6,
      interfaces: 0,
    },
    plugin: {
      codeFiles: 5,
      testFiles: 4,
      codeLines: 140,
      testLines: 111,
      tests: 12,
      exported: 23,
      interfaces: 1,
    },
    simpleJson: {
      codeFiles: 4,
      testFiles: 3,
      codeLines: 71,
      testLines: 54,
      tests: 4,
      exported: 7,
      interfaces: 0,
    },
    pluginJson: {
      codeFiles: 6,
      testFiles: 5,
      codeLines: 160,
      testLines: 125,
      tests: 13,
      exported: 26,
      interfaces: 1,
    },
  } satisfies Record<string, Shape>,
  /** git diff --numstat for each change, and the code lines of the touched files before it. */
  change: {
    stream: {
      simple: {
        touchedCodeLines: 46,
        files: [
          { file: "app/app.go", added: 2, removed: 2 },
          { file: "app/app_test.go", added: 1, removed: 1 },
          { file: "cmd/report/main.go", added: 1, removed: 1 },
          { file: "export/export.go", added: 24, removed: 6 },
          { file: "export/export_test.go", added: 1, removed: 1 },
        ],
      },
      plugin: {
        touchedCodeLines: 107,
        files: [
          { file: "app/app.go", added: 2, removed: 2 },
          { file: "app/app_test.go", added: 1, removed: 1 },
          { file: "cmd/report/main.go", added: 1, removed: 1 },
          { file: "export/csv.go", added: 8, removed: 5 },
          { file: "export/csv_test.go", added: 1, removed: 1 },
          { file: "export/exporter.go", added: 17, removed: 2 },
        ],
      },
    },
    json: {
      simple: {
        touchedCodeLines: 21,
        files: [
          { file: "app/app.go", added: 10, removed: 3 },
          { file: "app/app_test.go", added: 11, removed: 1 },
          { file: "cmd/report/main.go", added: 1, removed: 1 },
          { file: "export/json.go", added: 21, removed: 0, created: true },
          { file: "export/json_test.go", added: 16, removed: 0, created: true },
        ],
      },
      plugin: {
        touchedCodeLines: 0,
        files: [
          { file: "export/exporter_test.go", added: 1, removed: 1 },
          { file: "export/json.go", added: 27, removed: 0, created: true },
          { file: "export/json_test.go", added: 16, removed: 0, created: true },
        ],
      },
    },
  } satisfies Record<
    Change,
    Record<Variant, { touchedCodeLines: number; files: readonly FileDiff[] }>
  >,
  /** deadcode (the command in deadcode.yml): functions no main package reaches. */
  deadcode: {
    simple: [] as readonly string[],
    plugin: ["Formats", "FieldsByName"] as readonly string[],
  } satisfies Record<Variant, readonly string[]>,
} as const;

/**
 * Functions and methods of the plugin state's export package that deadcode did not report, in the
 * scene's order. ContentType is never called from main; deadcode keeps it because it is a method
 * of a type stored in an Exporter interface value.
 */
export const PLUGIN_KEPT = [
  "Register",
  "Lookup",
  "DefaultOptions",
  "DefaultFields",
  "ContentType",
] as const;

export const linesChanged = (diffs: readonly FileDiff[]): { added: number; removed: number } => ({
  added: diffs.reduce((sum, diff) => sum + diff.added, 0),
  removed: diffs.reduce((sum, diff) => sum + diff.removed, 0),
});
