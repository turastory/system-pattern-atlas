import type { VersionId } from "@/snippets/expand-contract/expandContract";
import { FAINT, INK, PAPER, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads
 * THUMB_PHASES instead of the recorded runs so the catalog does not load them; stage.test.ts
 * checks it against recordedRuns.ts (ec/phases).
 */

/** ec/phases, ms rounded: when the expand ran, each slot's deploys, the backfill and the drop. */
export const THUMB_PHASES = {
  expandMs: 999,
  backfill: { fromMs: 3_505, toMs: 3_679 },
  dropMs: 10_207,
  endMs: 11_218,
  deploys: [
    { atMs: 1_505, to: "v2" },
    { atMs: 2_005, to: "v2" },
    { atMs: 2_505, to: "v2" },
    { atMs: 3_005, to: "v2" },
    { atMs: 4_187, to: "v3" },
    { atMs: 4_687, to: "v3" },
    { atMs: 5_187, to: "v3" },
    { atMs: 5_687, to: "v3" },
    { atMs: 8_190, to: "v4" },
    { atMs: 8_690, to: "v4" },
    { atMs: 9_191, to: "v4" },
    { atMs: 9_691, to: "v4" },
  ] as readonly { atMs: number; to: VersionId }[],
} as const;

/** v1 grey, v2 and v3 blue (light, strong), v4 ink: the old app to the new one. */
export const VERSION_COLOR: Record<VersionId, string> = {
  v1: FAINT,
  v2: STATE.probe.soft,
  v3: STATE.probe.strong,
  v4: INK,
};
/** Text on a version segment. */
export const VERSION_INK: Record<VersionId, string> = {
  v1: INK,
  v2: STATE.probe.ink,
  v3: PAPER,
  v4: PAPER,
};
export const FAILED = STATE.fail.strong;
export const WAITING = STATE.block.strong;
export const APPLIED = STATE.probe.strong;

/** Whole numbers with thousands separators. */
export function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/** Bytes as megabytes with one decimal: 1354160 becomes "1.4". */
export function mb(bytes: number): string {
  return (bytes / 1_000_000).toFixed(1);
}

/** x of run time `at` on an axis from `x0` to `x1` over [fromMs, toMs], clamped. */
export function timeX(fromMs: number, toMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, (at - fromMs) / (toMs - fromMs))) * (x1 - x0);
}
