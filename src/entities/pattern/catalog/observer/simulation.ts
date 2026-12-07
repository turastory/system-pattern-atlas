/*
 * The scenes replay the recorded runs (recordedRuns.ts): which packages orders imports, which
 * files adding a fourth dependent touched, how many listeners a forgotten unsubscribe left
 * behind, how long a slow listener held emit(), and which listeners ran when one threw. Nothing
 * here is random; marks light up in the order they are drawn.
 *
 * Thumbnail scenario (THUMBNAIL): left, orders wired to three dependents it imports; right,
 * orders with a subscriber list. An invoice dependent joins on both sides. On the left orders
 * turns red (it had to change); on the right only the new subscriber appears and orders stays
 * blue. The viewer should notice that adding a subscriber leaves the subject untouched.
 */
import {
  linesChanged,
  RECORDED,
  type FileDiff,
  type Variant,
} from "@/entities/pattern/catalog/observer/recordedRuns";

export interface ChangeSummary {
  /** Files that existed before the change and were edited. */
  readonly existingFiles: number;
  /** Of those, files in the orders package (the subject). */
  readonly ordersFiles: number;
  readonly added: number;
  readonly removed: number;
}

const isNew = (diff: FileDiff) => diff.file.startsWith("invoice/");

export function summaryOf(variant: Variant): ChangeSummary {
  const existing = RECORDED.change[variant].filter((diff) => !isNew(diff));
  return {
    existingFiles: existing.length,
    ordersFiles: existing.filter((diff) => diff.file.startsWith("orders/")).length,
    ...linesChanged(existing),
  };
}

export const touchedFiles = (variant: Variant): readonly FileDiff[] =>
  RECORDED.change[variant].filter((diff) => !isNew(diff));

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_000 } as const;

export type SceneId = "direct" | "addDirect" | "observer" | "lapsed" | "slow" | "throws";

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { shape, depguard, lapsed, slow, throws } = RECORDED;
  switch (scene) {
    case "direct":
      return ok(shape.directBefore.deps.length === 3 && shape.directBefore.calls === 3);
    case "addDirect":
      return ok(summaryOf("direct").ordersFiles === 2 && shape.directAfter.deps.length === 4);
    case "observer": {
      const summary = summaryOf("observer");
      return ok(
        summary.ordersFiles === 0 &&
          shape.observerAfter.deps.length === 0 &&
          depguard.directBefore > 0 &&
          depguard.observerAfter === 0,
      );
    }
    case "lapsed":
      return ok(
        lapsed.forgotten.listeners === lapsed.mounts &&
          lapsed.forgotten.warnedAt === lapsed.maxListeners + 1 &&
          lapsed.off.listeners === 0,
      );
    case "slow":
      return ok(slow.sync.emitMs >= slow.workMs && slow.deferred.emitMs < 1);
    case "throws":
      return ok(
        throws.eventEmitter.called.length === 2 &&
          throws.eventTarget.called.length === 3 &&
          throws.subject.errors === 1,
      );
  }
}
