/*
 * The scenes replay the recorded runs (recordedRuns.ts): which files of the shop lab import the
 * payment SDK, which files the SDK swap changed, and what the call through the adapter cost in
 * the benchmark. Nothing here is random; files light up in the order they are drawn.
 *
 * Thumbnail scenario (THUMBNAIL): an SDK box above two rows of file cells. The SDK is swapped.
 * Top row, checkout code calling the SDK directly: all five cells turn red. Bottom row, checkout
 * code calling its own Gateway interface: the four checkout cells stay green and only the narrow
 * adapter cell turns red. The viewer should notice that the swap stops at the adapter.
 */
import {
  CHECKOUT_FILES,
  linesChanged,
  RECORDED,
  type FileDiff,
  type Variant,
} from "@/entities/pattern/catalog/adapter/recordedRuns";

/** A file cell: its part of the code base and its lines changed by the swap. */
export interface SwapCell {
  readonly file: string;
  readonly part: "checkout" | "payments";
  readonly added: number;
  readonly removed: number;
}

const toCell = (file: string, diffs: readonly FileDiff[]): SwapCell => {
  const diff = diffs.find((item) => item.file === file);
  return {
    file,
    part: file.startsWith("checkout/") ? "checkout" : "payments",
    added: diff?.added ?? 0,
    removed: diff?.removed ?? 0,
  };
};

/** Checkout's files, then (adapted) the payments package's files, with the swap's diff. */
export function swapCells(variant: Variant): SwapCell[] {
  const diffs = RECORDED.swap[variant];
  if (variant === "direct") return CHECKOUT_FILES.map((file) => toCell(file, diffs));
  return [
    ...CHECKOUT_FILES.filter((file) => file !== "checkout/wire.go").map((file) =>
      toCell(file, diffs),
    ),
    ...diffs.map((diff) => toCell(diff.file, diffs)),
  ];
}

export const changed = (cell: SwapCell): boolean => cell.added + cell.removed > 0;

export interface SwapSummary {
  readonly files: number;
  readonly checkout: number;
  readonly added: number;
  readonly removed: number;
}

export function summaryOf(variant: Variant): SwapSummary {
  const cells = swapCells(variant).filter(changed);
  return {
    files: cells.length,
    checkout: cells.filter((cell) => cell.part === "checkout").length,
    ...linesChanged(RECORDED.swap[variant]),
  };
}

/** Extra time per call through the adapter, from the benchmark medians (ns). */
export function overheadNs(pair: "noop" | "charge"): number {
  const { bench } = RECORDED;
  const [direct, adapter] =
    pair === "noop"
      ? [bench.noopDirect.ns, bench.noopAdapter.ns]
      : [bench.chargeDirect.ns, bench.chargeAdapter.ns];
  return Math.round((adapter - direct) * 100) / 100;
}

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_000 } as const;

export type SceneId = "direct" | "swapDirect" | "adapter" | "bench" | "boundary";

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { bench } = RECORDED;
  switch (scene) {
    case "direct":
      return ok(RECORDED.sdkUse.direct.before.files === CHECKOUT_FILES.length);
    case "swapDirect":
      return ok(summaryOf("direct").checkout === CHECKOUT_FILES.length);
    case "adapter": {
      const summary = summaryOf("adapted");
      return ok(summary.checkout === 0 && summary.files > 0);
    }
    case "bench":
      return ok(
        overheadNs("noop") > 0 &&
          overheadNs("noop") < 1 &&
          bench.chargeAdapter.allocs === bench.chargeDirect.allocs &&
          bench.noopAdapter.allocs === 0,
      );
    case "boundary":
      return ok(
        RECORDED.depguard.directBefore === RECORDED.sdkUse.direct.before.files &&
          RECORDED.depguard.adaptedBefore === 0 &&
          RECORDED.depguard.adaptedAfter === 0,
      );
  }
}
