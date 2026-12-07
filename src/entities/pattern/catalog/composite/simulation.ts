/*
 * The scenes replay the recorded runs (recordedRuns.ts): the cart tree, the four operations that
 * type-switch on it, what adding a GiftCard kind and a Names operation changed, the TypeScript
 * runs on where add() lives, and how deep a recursive walk went. Nothing here is random.
 *
 * Thumbnail scenario (THUMBNAIL): a gift card joins the cart tree at the top. Top row, the four
 * type-switch operations: three turn red (wrong price, count and rendering), weight stays green.
 * Bottom row, the composite's four operations: all stay green. The viewer should notice that the
 * new kind silently breaks the switches and nothing in the composite.
 */
import {
  OPERATIONS,
  RECORDED,
  wrongAfterKind,
  type Operation,
} from "@/entities/pattern/catalog/composite/recordedRuns";

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_000 } as const;

export type SceneId = "switches" | "newKind" | "composite" | "newOp" | "safety" | "deep";

/** What one operation returned for the cart with a gift card, against the composite's answer. */
export interface OpResult {
  readonly operation: Operation;
  readonly got: number;
  readonly want: number;
  readonly wrong: boolean;
}

export function resultsAfterKind(): OpResult[] {
  const { kindSwitchy: got, kindComp: want } = RECORDED.totals;
  const pick = (operation: Operation, from: typeof got | typeof want): number =>
    ({ Price: from.price, Weight: from.weight, Count: from.count, Render: from.lines })[operation];
  return OPERATIONS.map((operation) => ({
    operation,
    got: pick(operation, got),
    want: pick(operation, want),
    wrong: wrongAfterKind(operation),
  }));
}

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { count, diff, totals, missing, lint, ts, bench } = RECORDED;
  switch (scene) {
    case "switches":
      return ok(
        count.switchy.typeSwitches === OPERATIONS.length &&
          count.switchy.caseClauses === 2 * OPERATIONS.length &&
          count.comp.typeSwitches === 0,
      );
    case "newKind":
      return ok(
        diff.kindSwitchy.changed === 0 &&
          totals.kindSwitchy.wrongOps === 3 &&
          !wrongAfterKind("Weight") &&
          lint.kind === OPERATIONS.length &&
          diff.kindfixSwitchy.changed === OPERATIONS.length,
      );
    case "composite":
      return ok(
        diff.kindComp.changed === 0 &&
          diff.kindComp.filesChanged === 0 &&
          diff.kindComp.added === OPERATIONS.length + 1 &&
          missing.errors === 1,
      );
    case "newOp":
      return ok(
        diff.opSwitchy.changed === 0 && diff.opSwitchy.added === 1 && diff.opComp.added === 3,
      );
    case "safety":
      return ok(
        ts.transparent.errors === 0 && ts.safe.errors === 1 && ts.runtimeTransparent.length > 0,
      );
    case "deep":
      return ok(
        ts.firstFailingDepth === ts.maxRecursiveDepth + 1 &&
          ts.iterativeDepth > ts.firstFailingDepth &&
          bench.Recursive[100000] < bench.Iterative[100000],
      );
  }
}
