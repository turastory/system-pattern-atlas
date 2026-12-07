/*
 * The scenes replay the recorded runs (recordedRuns.ts): the switches on the policy name, the
 * files the exponential policy touched with and without strategies, how the config picks a
 * policy by name, and the benchmark of the three ways to call it. Nothing here is random; cells
 * light up in the order they are drawn.
 *
 * Thumbnail scenario (THUMBNAIL): left, three functions that switch on the policy name; right, a
 * registry of policy types. The exponential policy arrives. On the left every function gains a
 * red case; on the right one new blue type joins and the registry gets one red line. The viewer
 * should notice that the new policy lands in one place on the right.
 */
import {
  linesChanged,
  RECORDED,
  type FileDiff,
  type Variant,
} from "@/entities/pattern/catalog/strategy/recordedRuns";

export interface ChangeSummary {
  readonly existingFiles: number;
  readonly existingCode: number;
  readonly existingTests: number;
  readonly newFiles: number;
  readonly added: number;
  readonly removed: number;
}

const isTest = (diff: FileDiff) => diff.file.endsWith("_test.go");

export function summaryOf(variant: Variant): ChangeSummary {
  const diffs = RECORDED.change[variant];
  const existing = diffs.filter((diff) => !diff.isNew);
  return {
    existingFiles: existing.length,
    existingCode: existing.filter((diff) => !isTest(diff)).length,
    existingTests: existing.filter(isTest).length,
    newFiles: diffs.length - existing.length,
    ...linesChanged(diffs),
  };
}

/** The file name without its folder, as the scenes print it. */
export const baseName = (file: string) => file.slice(file.lastIndexOf("/") + 1);

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_000 } as const;

export type SceneId = "switch" | "addSwitch" | "strategy" | "registry" | "bench";

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { shape, grpc, bench } = RECORDED;
  switch (scene) {
    case "switch":
      return ok(shape.switchBefore.switches === 3 && shape.switchBefore.cases === 6);
    case "addSwitch": {
      const summary = summaryOf("switch");
      return ok(summary.newFiles === 0 && summary.existingFiles === 7);
    }
    case "strategy": {
      const summary = summaryOf("strategy");
      return ok(summary.existingFiles === 1 && summary.existingTests === 0);
    }
    case "registry":
      return ok(
        grpc.pageConfig === "ok" &&
          !grpc.registered.least_request_experimental &&
          grpc.registered.round_robin &&
          grpc.leastRequestAfterImport,
      );
    case "bench": {
      const medians = [bench.switch, bench.interface, bench.func].map((row) => row.medianNs);
      return ok(
        Math.max(...medians) - Math.min(...medians) < 1 &&
          [bench.switch, bench.interface, bench.func].every((row) => row.allocs === 0),
      );
    }
  }
}
