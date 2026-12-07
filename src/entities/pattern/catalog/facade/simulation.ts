/*
 * The scenes replay the recorded runs (recordedRuns.ts): how four order clients reach the
 * subsystems, which files the shipping API change touched, which imports the depguard rule
 * flagged, and how the facade and the price preview's dependencies grew. Nothing here is random;
 * cells light up in the order they are drawn.
 *
 * Thumbnail scenario (THUMBNAIL): left, four clients wired to four subsystems; right, the same
 * clients wired to one facade in front of them. The shipping box changes. On the left all four
 * clients turn red; on the right only the facade does. The viewer should notice that the change
 * stops at the facade.
 */
import {
  CLIENTS,
  linesChanged,
  RECORDED,
  type Client,
  type Variant,
} from "@/entities/pattern/catalog/facade/recordedRuns";

/** A client's code and test files with the lines the shipping change added and removed. */
export interface ClientChange {
  readonly client: Client;
  readonly code: { readonly added: number; readonly removed: number };
  readonly test: { readonly added: number; readonly removed: number };
}

const diffOf = (variant: Variant, file: string) => {
  const diff = RECORDED.change[variant].find((item) => item.file === file);
  return { added: diff?.added ?? 0, removed: diff?.removed ?? 0 };
};

export function clientChanges(variant: Variant): ClientChange[] {
  return CLIENTS.map((client) => ({
    client,
    code: diffOf(variant, `clients/${client}/${client}.go`),
    test: diffOf(variant, `clients/${client}/${client}_test.go`),
  }));
}

/** The facade's own files with their diff (zero on the direct side). */
export const facadeChange = (variant: Variant) => ({
  code: diffOf(variant, "orders/orders.go"),
  test: diffOf(variant, "orders/orders_test.go"),
});

export interface ChangeSummary {
  /** Changed files outside the subsystems that changed (inventory, shipping). */
  readonly callerFiles: number;
  readonly clientFiles: number;
  readonly added: number;
  readonly removed: number;
}

export function summaryOf(variant: Variant): ChangeSummary {
  const callers = RECORDED.change[variant].filter(
    (diff) => !diff.file.startsWith("inventory/") && !diff.file.startsWith("shipping/"),
  );
  return {
    callerFiles: callers.length,
    clientFiles: callers.filter((diff) => diff.file.startsWith("clients/")).length,
    ...linesChanged(callers),
  };
}

export const touched = (diff: { added: number; removed: number }) => diff.added + diff.removed > 0;

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_000 } as const;

export type SceneId = "direct" | "changeDirect" | "facade" | "bypass" | "grown";

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { shape, depguard, previewDeps } = RECORDED;
  switch (scene) {
    case "direct":
      return ok(shape.directBefore.imports === CLIENTS.length * 4);
    case "changeDirect":
      return ok(summaryOf("direct").clientFiles === CLIENTS.length * 2);
    case "facade": {
      const summary = summaryOf("facade");
      return ok(summary.clientFiles === 0 && summary.callerFiles === 2);
    }
    case "bypass":
      return ok(
        previewDeps.facadeBefore.length === 1 &&
          depguard.directBefore.files === CLIENTS.length &&
          depguard.facadeBefore.issues === 0,
      );
    case "grown":
      return ok(
        shape.facadeGrown.methods > shape.facadeBefore.methods &&
          previewDeps.facadeGrown.length > previewDeps.facadeBefore.length,
      );
  }
}
