/*
 * The scenes replay the recorded runs (recordedRuns.ts): which files of the shop lab hold SQL,
 * which files the column rename changed, which domain tests pass with SQLite blocked, and how
 * many statements and rows one screen cost through a generic repository and a shaped method.
 * Nothing here is random; cells light up in the order they are drawn.
 *
 * Thumbnail scenario (THUMBNAIL): two query logs for the same screen of 50 orders. Top, a generic
 * repository with one findById per order: statement cells fill up one by one to 51. Bottom, a
 * repository method shaped for the screen: one cell. The viewer should notice that both draw the
 * same screen but the generic one sends 51 queries.
 */
import {
  DOMAIN_FILES,
  linesChanged,
  RECORDED,
  type FileDiff,
  type Variant,
} from "@/entities/pattern/catalog/repository/recordedRuns";

/** A file cell: domain code, the SQL repository or a test, with its lines changed by the rename. */
export interface FileCell {
  readonly file: string;
  readonly part: "domain" | "repository" | "test";
  readonly added: number;
  readonly removed: number;
}

const partOf = (file: string): FileCell["part"] =>
  file.startsWith("test/") ? "test" : file === "shop/sqlRepositories.ts" ? "repository" : "domain";

const toCell = (file: string, diffs: readonly FileDiff[]): FileCell => {
  const diff = diffs.find((item) => item.file === file);
  return { file, part: partOf(file), added: diff?.added ?? 0, removed: diff?.removed ?? 0 };
};

/** The domain files, then the test (inline) or the SQL repository (repo), with the rename's diff. */
export function renameCells(variant: Variant): FileCell[] {
  const diffs = RECORDED.rename[variant];
  const extra = variant === "inline" ? "test/checkout.test.ts" : "shop/sqlRepositories.ts";
  return [...DOMAIN_FILES, extra].map((file) => toCell(file, diffs));
}

export const changed = (cell: FileCell): boolean => cell.added + cell.removed > 0;

export interface RenameSummary {
  /** Every changed file, schema.sql included. */
  readonly files: number;
  readonly domain: number;
  readonly added: number;
  readonly removed: number;
}

export function summaryOf(variant: Variant): RenameSummary {
  const diffs = RECORDED.rename[variant];
  return {
    files: diffs.length,
    domain: renameCells(variant).filter((cell) => cell.part === "domain" && changed(cell)).length,
    ...linesChanged(diffs),
  };
}

/** SQL strings per domain file before the rename (0 on the repository side). */
export function sqlPerDomainFile(variant: Variant): number[] {
  const list: Record<string, number> = RECORDED.sql[variant].list;
  return DOMAIN_FILES.map((file) => list[file] ?? 0);
}

export type Approach = "generic" | "batched" | "shaped";

/** Statements and rows of one way to read the screen. */
export const shapeOf = (approach: Approach) => RECORDED.shape[approach];

export const THUMBNAIL = { periodMs: 7_000, stillAtMs: 6_000 } as const;

export type SceneId = "inline" | "renameInline" | "repository" | "fake" | "generic" | "shaped";

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { sql, tests, shape } = RECORDED;
  switch (scene) {
    case "inline":
      return ok(sqlPerDomainFile("inline").every((n) => n > 0) && sql.inline.files === 5);
    case "renameInline":
      return ok(summaryOf("inline").domain === DOMAIN_FILES.length);
    case "repository": {
      const summary = summaryOf("repo");
      return ok(summary.domain === 0 && sqlPerDomainFile("repo").every((n) => n === 0));
    }
    case "fake":
      return ok(tests.inline.noDb.pass === 0 && tests.repo.noDb.pass === tests.repo.noDb.tests);
    case "generic":
      return ok(shape.generic.statements === shape.page + 1 && shape.generic.rows > shape.orders);
    case "shaped":
      return ok(shape.shaped.statements === 1 && shape.shaped.rows === shape.page);
  }
}
