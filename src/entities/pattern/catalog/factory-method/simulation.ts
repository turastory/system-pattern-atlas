/*
 * The scenes replay the recorded runs (recordedRuns.ts): which files build the mail product,
 * which files each change touched, which tests need a TCP listener, and what the factory call
 * cost in the benchmark. Nothing here is random; files light up in the order they are drawn.
 *
 * Thumbnail scenario (THUMBNAIL): a required Timeout field is added to the mail product. Top
 * row, five service files that each build smtp.Mailer themselves: all five turn red. Bottom row,
 * the same five files asking a factory method: they stay green and only the factory cell
 * (mail.go) turns red. The viewer should notice that the change stops at the factory.
 */
import {
  isTest,
  linesChanged,
  RECORDED,
  SERVICE_FILES,
  type Change,
  type Variant,
} from "@/entities/pattern/catalog/factory-method/recordedRuns";

/** A file cell: its lines changed by one change. */
export interface FileCell {
  readonly file: string;
  readonly added: number;
  readonly removed: number;
}

const cellOf = (file: string, variant: Variant, change: Change): FileCell => {
  const diff = RECORDED.change[variant][change].find((item) => item.file === file);
  return { file, added: diff?.added ?? 0, removed: diff?.removed ?? 0 };
};

/** The five service files with what one change did to them. */
export const serviceCells = (variant: Variant, change: Change): FileCell[] =>
  SERVICE_FILES.map((file) => cellOf(file, variant, change));

/** The factory file, mail/mail.go, with what one change did to it. */
export const factoryCell = (change: Change): FileCell => cellOf("mail/mail.go", "factory", change);

export const changed = (cell: FileCell): boolean => cell.added + cell.removed > 0;

export interface ChangeSummary {
  /** Non-test files changed. */
  readonly codeFiles: number;
  /** Of those, service files. */
  readonly services: number;
  readonly added: number;
  readonly removed: number;
}

export function summaryOf(variant: Variant, change: Change): ChangeSummary {
  const diffs = RECORDED.change[variant][change];
  const code = diffs.filter((diff) => !isTest(diff.file));
  return {
    codeFiles: code.length,
    services: code.filter((diff) => diff.file.startsWith("services/")).length,
    ...linesChanged(diffs),
  };
}

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_000 } as const;

export type SceneId = "direct" | "field" | "factory" | "product" | "test" | "bench";

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { count, missed, bench } = RECORDED;
  switch (scene) {
    case "direct":
      return ok(
        count.directBefore.files === SERVICE_FILES.length && count.directBefore.sites === 5,
      );
    case "field":
      return ok(
        summaryOf("direct", "field").services === SERVICE_FILES.length &&
          missed.build === "PASS" &&
          missed.failingTests.length === 1,
      );
    case "factory":
      return ok(summaryOf("factory", "field").services === 0 && changed(factoryCell("field")));
    case "product":
      return ok(
        summaryOf("direct", "product").services === SERVICE_FILES.length &&
          summaryOf("factory", "product").services === 0 &&
          count.factoryProduct.files === 1,
      );
    case "test":
      return ok(
        count.directBefore.listenerTests === count.directBefore.tests &&
          count.factoryBefore.listenerTests === 0,
      );
    case "bench":
      return ok(
        bench.factoryCall.allocs === bench.literal.allocs &&
          bench.factoryField.allocs > bench.literal.allocs,
      );
  }
}
