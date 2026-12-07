import { JOBS, RECORDED, TESTS } from "@/entities/pattern/catalog/template-method/recordedRuns";
import type { Tone } from "@/shared/sim/palette";
import { audited, productsTsv, runImport } from "@/snippets/template-method/importJob";

/*
 * Thumbnail scenario (the "fix" scene):
 * - Start: three import jobs, once as three full copies, once as one skeleton with steps.
 * - Event: the same 12 tests run; the "closes the source" test fails in every job; the shared
 *   skeleton is fixed.
 * - Notice: the copies need 3 files edited, the skeleton 1; both rows end at 12/12.
 */

/**
 * Each chapter's scene is a short fixed timeline of frames, one per beat. A frame is rows of
 * cells with an optional value at the end of the row. The frames replay the recorded runs
 * (recordedRuns.ts); the products rows of the Go scene and the hook count come from the page's
 * TypeScript example (snippets/template-method/importJob.ts).
 */

export type SceneId = "copied" | "fix" | "fragile" | "go";
export const SCENE_IDS: readonly SceneId[] = ["copied", "fix", "fragile", "go"];

export type RowId =
  | (typeof JOBS)[number]
  | "copiedShape"
  | "templateShape"
  | "inheritBefore"
  | "inheritAfter"
  | "hookBefore"
  | "hookAfter"
  | "funcs"
  | "iface"
  | "embed";

export type RowValue =
  | { readonly kind: "ratio"; readonly n: number; readonly total: number; readonly tone: Tone }
  | { readonly kind: "files"; readonly n: number; readonly tone: Tone }
  | { readonly kind: "count"; readonly n: number; readonly tone: Tone };

export interface RowView {
  readonly id: RowId;
  readonly slots: number;
  readonly cells: readonly Tone[];
  readonly value?: RowValue;
}

export interface Frame {
  readonly rows: readonly RowView[];
}

/* ---------- copied: five steps per job, the shared ones repeated in every copy ---------- */

export const STEPS = ["open", "parse", "validate", "save", "close"] as const;
/** Steps every copy writes out the same way; parse and validate are what differ. */
export const SHARED_STEP = [true, false, false, true, true] as const;

function copiedFrames(): Frame[] {
  return STEPS.map((_, b) => ({
    rows: JOBS.map((job) => ({
      id: job,
      slots: STEPS.length,
      cells: STEPS.slice(0, b + 1).map((_, i) => (SHARED_STEP[i] ? "block" : "on")),
    })),
  }));
}

/* ---------- fix: 12 tests on each shape, a skeleton fix, 12 tests again ---------- */

/** Whether each of the 12 tests (4 per job, jobs in order) passed before the fix. */
export function testsBefore(): boolean[] {
  return JOBS.flatMap(() => TESTS.map((name) => name !== RECORDED.tests.failedBefore));
}

function fixFrames(): Frame[] {
  const before = testsBefore();
  const shapes = [
    { id: "copiedShape", files: RECORDED.fix.copiedFilesEdited.length, tone: "block" },
    { id: "templateShape", files: RECORDED.fix.templateFilesEdited.length, tone: "probe" },
  ] as const;
  const frames: Frame[] = [];
  const cellsAt = (jobsBefore: number, jobsAfter: number): Tone[] =>
    before
      .slice(0, jobsBefore * TESTS.length)
      .map((pass, i) => (i < jobsAfter * TESTS.length ? "probe" : pass ? "on" : "fail"));
  for (let j = 1; j <= JOBS.length; j++) {
    const shown = before.slice(0, j * TESTS.length).filter(Boolean).length;
    frames.push({
      rows: shapes.map((shape) => ({
        id: shape.id,
        slots: before.length,
        cells: cellsAt(j, 0),
        value: { kind: "ratio", n: shown, total: j * TESTS.length, tone: "fail" },
      })),
    });
  }
  frames.push({
    rows: shapes.map((shape) => ({
      id: shape.id,
      slots: before.length,
      cells: cellsAt(JOBS.length, 0),
      value: { kind: "files", n: shape.files, tone: shape.tone },
    })),
  });
  for (let j = 1; j <= JOBS.length; j++) {
    frames.push({
      rows: shapes.map((shape) => {
        const passed = cellsAt(JOBS.length, j).filter((tone) => tone !== "fail").length;
        return {
          id: shape.id,
          slots: before.length,
          cells: cellsAt(JOBS.length, j),
          value:
            j === JOBS.length
              ? { kind: "ratio", n: passed, total: before.length, tone: "probe" }
              : { kind: "files", n: shape.files, tone: shape.tone },
        };
      }),
    });
  }
  return frames;
}

/* ---------- fragile: audit entries per saved order, before and after the base refactor ---------- */

export const ORDERS = 3;

/**
 * Audit entries the onSaved hook records for three valid rows of the page's example (products
 * TSV). The recorded run counted 3 orders; this replay checks the same count with other rows.
 */
export function hookAuditCount(): number {
  const audit = { count: 0 };
  const rows = ["ABC-1\t1200", "ABD-2\t800", "ABE-3\t300"].join("\n");
  runImport(audited(productsTsv, audit), source(rows), { insertMany: () => undefined });
  return audit.count;
}

function source(text: string) {
  return { name: "memory", open: () => text, close: () => undefined };
}

function fragileFrames(): Frame[] {
  const perOrderAfter = RECORDED.fragile.auditedAfter / ORDERS;
  const slots = RECORDED.fragile.auditedAfter;
  return Array.from({ length: ORDERS }, (_, b) => {
    const k = b + 1;
    const plain = (id: RowId, tone: Tone): RowView => ({
      id,
      slots,
      cells: Array.from({ length: k }, () => tone),
      value: { kind: "count", n: k, tone: "on" },
    });
    return {
      rows: [
        plain("inheritBefore", "on"),
        {
          id: "inheritAfter",
          slots,
          cells: Array.from({ length: k * perOrderAfter }, (_, i) =>
            i % perOrderAfter === 0 ? "on" : "fail",
          ),
          value: { kind: "count", n: k * perOrderAfter, tone: "fail" },
        },
        plain("hookBefore", "on"),
        plain("hookAfter", "probe"),
      ],
    };
  });
}

/* ---------- go: the same four TSV lines through three Go shapes ---------- */

export const GO_INPUT = ["ABC-1\t1200", "ABD-2\t800", "bad\t5", "ABE-3\t300"] as const;

/** Whether the products steps of the page's example accept each input line. */
export function lineAccepted(): boolean[] {
  return productsTsv.parse(GO_INPUT.join("\n")).map((row) => productsTsv.validate(row));
}

function goFrames(): Frame[] {
  const accepted = lineAccepted();
  return GO_INPUT.map((_, b) => {
    const k = b + 1;
    const good = (id: RowId): RowView => {
      const cells: Tone[] = accepted.slice(0, k).map((ok) => (ok ? "on" : "block"));
      return {
        id,
        slots: GO_INPUT.length,
        cells,
        value:
          k === GO_INPUT.length
            ? { kind: "count", n: accepted.filter(Boolean).length, tone: "on" }
            : undefined,
      };
    };
    const embed: RowView = {
      id: "embed",
      slots: GO_INPUT.length,
      cells: ["fail"],
      value:
        k === GO_INPUT.length
          ? { kind: "count", n: RECORDED.goShapes.embed.imported, tone: "fail" }
          : undefined,
    };
    return { rows: [good("funcs"), good("iface"), embed] };
  });
}

/* ---------- All scenes ---------- */

export function framesOf(id: SceneId): readonly Frame[] {
  switch (id) {
    case "copied":
      return copiedFrames();
    case "fix":
      return fixFrames();
    case "fragile":
      return fragileFrames();
    case "go":
      return goFrames();
  }
}

/** Column headings per scene: step names, jobs, or nothing. */
export const COLUMNS: Record<SceneId, readonly string[]> = {
  copied: STEPS,
  fix: JOBS,
  fragile: [],
  go: GO_INPUT.map((line) => line.split("\t")[0] ?? ""),
};

export type Outcome = "repeated" | "one-place" | "double-counted" | "not-dispatched";

export function outcomeOf(id: SceneId): Outcome | "unexpected" {
  const { dup, fix, fragile, goShapes, tests } = RECORDED;
  switch (id) {
    case "copied":
      return dup.copiedDuplicatedLines === dup.copiedLinesInAll * dup.copiedFiles &&
        dup.stepsLinesInAll < dup.copiedLinesInAll
        ? "repeated"
        : "unexpected";
    case "fix":
      return fix.copiedFilesEdited.length === JOBS.length &&
        fix.templateFilesEdited.length === 1 &&
        tests.copied.after === tests.copied.total &&
        tests.template.after === tests.template.total
        ? "one-place"
        : "unexpected";
    case "fragile":
      return fragile.baseRowsBefore === fragile.baseRowsAfter &&
        fragile.auditedAfter === 2 * fragile.auditedBefore &&
        fragile.hookAuditedAfter === hookAuditCount()
        ? "double-counted"
        : "unexpected";
    case "go":
      return goShapes.embedOuterParseCalls === 0 &&
        goShapes.funcs.imported === lineAccepted().filter(Boolean).length
        ? "not-dispatched"
        : "unexpected";
  }
}
