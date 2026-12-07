/*
 * The scenes replay the recorded runs (recordedRuns.ts): how 20 jobs ended under each config,
 * how many backend combinations a config can ask for, which files each change touched, and which
 * configs the schema accepted. Nothing here is random.
 *
 * Thumbnail scenario (THUMBNAIL): two rows of 20 jobs on two hosts. Top row, a config that picks
 * a local blob store and the shared queue: every job host b takes turns red, half of them. Bottom
 * row, a config that picks one family: every job turns green. The viewer should notice that
 * mixing two families loses jobs and one family doesn't.
 */
import {
  isFactoryFile,
  RECORDED,
  type Change,
  type FileDiff,
  type MixRun,
  type Variant,
} from "@/entities/pattern/catalog/abstract-factory/recordedRuns";

/**
 * Whether job `index` of a run failed. Host a takes the uploads and the hosts' workers take jobs
 * in turn, so with a shared queue host b takes every odd job; a local blob store means host b
 * can't read it. results.tsv records only the counts; the order comes from the lab code
 * (research/verify/abstract-factory/lab/<state>/cmd/mixrun/main.go takes turns a, b; infra/endpoint.go
 * is a FIFO queue; infra/local/blob.go reads this host's disk). recordedRuns.test.ts and
 * simulation.test.ts check the count against the run.
 */
export function jobFailed(run: MixRun, index: number): boolean {
  return run.failed > 0 && index % 2 === 1;
}

export const failedCount = (run: MixRun): number =>
  Array.from({ length: RECORDED.uploads }, (_, index) => jobFailed(run, index)).filter(Boolean)
    .length;

export const isMixed = (run: MixRun): boolean => run.blob !== run.queue;

/** Files of one change, ordered as the scenes draw them: concrete factories, other edits, new files. */
export function orderedDiffs(variant: Variant, change: Change): FileDiff[] {
  const diffs = RECORDED.change[variant][change];
  return [
    ...diffs.filter(isFactoryFile),
    ...diffs.filter((diff) => !diff.created && !isFactoryFile(diff)),
    ...diffs.filter((diff) => diff.created),
  ];
}

export interface ChangeSummary {
  readonly files: number;
  readonly created: number;
  readonly modified: number;
  readonly factories: number;
}

export function summaryOf(variant: Variant, change: Change): ChangeSummary {
  const diffs = RECORDED.change[variant][change];
  const created = diffs.filter((diff) => diff.created).length;
  return {
    files: diffs.length,
    created,
    modified: diffs.length - created,
    factories: diffs.filter(isFactoryFile).length,
  };
}

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_000 } as const;

export type SceneId = "combos" | "mixrun" | "factory" | "family" | "kind" | "schema";

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { mixrun, choices, schema, probe } = RECORDED;
  switch (scene) {
    case "combos":
      return ok(choices.perproductBefore.combos === 4 && choices.perproductBefore.mixed === 2);
    case "mixrun":
      return ok(
        mixrun.perproduct.filter((run) => run.failed > 0).length === 1 &&
          mixrun.perproduct.every((run) => run.failed === 0 || isMixed(run)) &&
          mixrun.perproduct.every((run) => failedCount(run) === run.failed),
      );
    case "factory":
      return ok(
        mixrun.factory.every((run) => run.failed === 0 && !isMixed(run)) &&
          choices.factoryBefore.mixed === 0,
      );
    case "family":
      return ok(
        summaryOf("factory", "family").modified === 1 &&
          summaryOf("perproduct", "family").modified === 1 &&
          choices.perproductFamily.combos > choices.factoryFamily.combos,
      );
    case "kind":
      return ok(
        summaryOf("factory", "kind").factories === 3 &&
          summaryOf("perproduct", "kind").factories === 0 &&
          probe.buildExit > 0,
      );
    case "schema":
      return ok(schema.factory.invalid === 0 && schema.perproduct.valid === 0);
  }
}
