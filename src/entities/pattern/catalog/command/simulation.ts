/*
 * The scenes replay the recorded runs (recordedRuns.ts): where the catalog calls and action
 * switches live, which files adding a discount action touched, how a command history undoes 979
 * commands, and how a queued command behaves when its acknowledgement is lost. Nothing here is
 * random; cells light up in the order they are drawn.
 *
 * Thumbnail scenario (THUMBNAIL): left, three invokers (ui, cli, jobs) wired straight to the
 * catalog; right, the same invokers wired to a column of command objects. A discount action is
 * added. On the left all three invokers turn red; on the right only a new command cell appears.
 * The viewer should notice that the new action stays out of the invokers.
 */
import {
  INVOKERS,
  linesChanged,
  RECORDED,
  type FileDiff,
  type Variant,
} from "@/entities/pattern/catalog/command/recordedRuns";

/** The files of the change outside the receiver (catalog/), in the order the scenes draw them. */
export function changedFiles(variant: Variant): readonly FileDiff[] {
  return RECORDED.change[variant].filter((diff) => !diff.file.startsWith("catalog/"));
}

export interface ChangeSummary {
  /** Changed files outside the receiver. */
  readonly files: number;
  /** Changed files in ui/, cli/ and jobs/. */
  readonly invokerFiles: number;
  readonly added: number;
  readonly removed: number;
}

export function summaryOf(variant: Variant): ChangeSummary {
  const files = changedFiles(variant);
  return {
    files: files.length,
    invokerFiles: files.filter((diff) =>
      (INVOKERS as readonly string[]).includes(diff.file.split("/")[0] ?? ""),
    ).length,
    ...linesChanged(files),
  };
}

export const touched = (diff: { added: number; removed: number }) => diff.added + diff.removed > 0;

/** A small fixed run for the undo scene: commands executed, then undone in reverse order. */
export const UNDO_RUN = [
  "set-price mug 990",
  "rename tee T-shirt",
  "adjust-stock tee -3",
  "apply-discount mug 15",
] as const;

/** One delivery in the queue scene: the first acknowledgement is lost, so it comes again. */
export const DELIVERIES = [
  { message: "restock-1 +5", ackLost: true },
  { message: "restock-1 +5", ackLost: false },
] as const;

/** Stock after the deliveries above, from 10, with and without the idempotency key. */
export function stockAfter(deliveries: number, useKey: boolean): number {
  const applied = useKey ? Math.min(deliveries, 1) : deliveries;
  return 10 + 5 * applied;
}

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_000 } as const;

export type SceneId = "direct" | "addDirect" | "addCommand" | "undo" | "queue";

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { shape, undo, drift, retry, deadLetter } = RECORDED;
  switch (scene) {
    case "direct":
      return ok(shape.directBefore.cases === INVOKERS.length * 4 && shape.directBefore.calls > 0);
    case "addDirect":
      return ok(summaryOf("direct").invokerFiles === INVOKERS.length * 2);
    case "addCommand":
      return ok(summaryOf("command").invokerFiles === 0 && shape.commandAfter.cases === 0);
    case "undo":
      return ok(
        undo.startRestored &&
          undo.endRestored &&
          drift.stored.end === drift.start &&
          drift.inverse.end < drift.start,
      );
    case "queue":
      return ok(
        retry.withoutKey.stockAdded > retry.messages &&
          retry.withKey.stockAdded === retry.messages &&
          deadLetter.deadLetters === 1 &&
          stockAfter(DELIVERIES.length, false) === 20 &&
          stockAfter(DELIVERIES.length, true) === 15,
      );
  }
}
