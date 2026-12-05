import type {
  BandKind,
  TimelineScene,
} from "@/entities/pattern/catalog/leader-election/simulation";
import { STATE } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** x of run time `at` on a timeline from `x0` to `x1`, clamped to the drawn window. */
export function timeX(scene: TimelineScene, at: number, x0: number, x1: number): number {
  const share = (at - scene.startMs) / (scene.endMs - scene.startMs);
  return x0 + Math.min(1, Math.max(0, share)) * (x1 - x0);
}

/**
 * Leading is the probe colour (blue); no leader, or a candidate that still counts as leader
 * after it lost the slot, is red; a killed or stopped process is amber.
 */
export function bandTone(kind: BandKind): "probe" | "fail" | "block" {
  if (kind === "leader") return "probe";
  if (kind === "stale" || kind === "noLeader") return "fail";
  return "block";
}

export function bandColors(kind: BandKind) {
  const tone = bandTone(kind);
  return { tone, ...STATE[tone] };
}

/** Leading and stale leading are strips under the lane; a kill or a stop frames the lane. */
export function isStrip(kind: BandKind): boolean {
  return kind === "leader" || kind === "stale" || kind === "noLeader";
}

/** Seconds shown at the end of the time axis, one decimal. */
export function spanLabel(scene: TimelineScene): string {
  return ((scene.endMs - scene.startMs) / 1000).toFixed(1);
}
