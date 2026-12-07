/*
 * The scenes replay the recorded runs (recordedRuns.ts): which files of the lab read the legacy
 * order model, which break when the legacy API changes, and where a wrong conversion has to be
 * fixed. Nothing here is random; files light up in the order they are drawn.
 *
 * Thumbnail scenario (THUMBNAIL): two rows of file cells under a legacy API box. The legacy API
 * renames its status field. Top row, service code reading the legacy model directly: four of five
 * cells turn red. Bottom row, the same service behind a translation layer: only the layer's cell
 * turns red and the five service cells stay green. The viewer should notice that the change stops
 * at the layer.
 */
import {
  LAB_FILES,
  RECORDED,
  total,
  type Change,
  type CountByFile,
  type Variant,
} from "@/entities/pattern/catalog/anti-corruption-layer/recordedRuns";

export type Part = keyof typeof LAB_FILES;

/** A file cell in the scenes: where it sits and the count the run gave it. */
export interface FileCell {
  readonly file: string;
  readonly part: Part;
  readonly count: number;
}

/** The service's five files, then the layer's files when the variant has them. */
export function fileCells(counts: CountByFile, variant: Variant): FileCell[] {
  const parts: readonly Part[] = variant === "acl" ? ["layer", "domain"] : ["domain"];
  return parts.flatMap((part) =>
    LAB_FILES[part].map((file) => ({ file, part, count: counts[file] ?? 0 })),
  );
}

export const readCells = (variant: Variant): FileCell[] =>
  fileCells(RECORDED.legacyReads[variant], variant);

export const changeCells = (change: Change, variant: Variant): FileCell[] =>
  fileCells(RECORDED.changes[change][variant], variant);

export interface ChangeSummary {
  readonly errors: number;
  readonly files: number;
  readonly domain: number;
  readonly layer: number;
}

export function summaryOf(change: Change, variant: Variant): ChangeSummary {
  const cells = changeCells(change, variant);
  const sum = (part: Part) =>
    cells.filter((cell) => cell.part === part).reduce((acc, cell) => acc + cell.count, 0);
  return {
    errors: total(RECORDED.changes[change][variant]),
    files: cells.filter((cell) => cell.count > 0).length,
    domain: sum("domain"),
    layer: sum("layer"),
  };
}

export const THUMBNAIL = { change: "statusRename", periodMs: 6_000, stillAtMs: 5_000 } as const;

export type SceneId = "direct" | "changeDirect" | "changeAcl" | "bug" | "boundary";

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  switch (scene) {
    case "direct":
      return ok(readCells("direct").every((cell) => cell.count > 0));
    case "changeDirect":
      return ok(summaryOf("statusRename", "direct").domain > 0);
    case "changeAcl": {
      const summary = summaryOf("statusRename", "acl");
      return ok(summary.domain === 0 && summary.layer === summary.errors);
    }
    case "bug": {
      const { paths, fix, wrongPerPath } = RECORDED.money;
      return ok(
        wrongPerPath > 0 &&
          fix.direct.edits === paths.direct &&
          fix.acl.edits === 1 &&
          RECORDED.layerTests.failedBefore > 0 &&
          RECORDED.layerTests.failedAfter === 0,
      );
    }
    case "boundary":
      return ok(
        RECORDED.eslintFlagged.direct === LAB_FILES.domain.length &&
          RECORDED.eslintFlagged.acl === 0,
      );
  }
}
