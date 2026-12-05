import type { BandKind, TimelineScene } from "@/entities/pattern/catalog/lease/simulation";
import { STATE } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** x of run time `at` on a timeline from `x0` to `x1`, clamped to the drawn window. */
export function timeX(scene: TimelineScene, at: number, x0: number, x1: number): number {
  const share = (at - scene.startMs) / (scene.endMs - scene.startMs);
  return x0 + Math.min(1, Math.max(0, share)) * (x1 - x0);
}

/**
 * A held lease or a live key is the probe colour (blue); acting as holder after the lease ended
 * is red; a stalled or dropping network is amber.
 */
export function bandTone(kind: BandKind): "probe" | "fail" | "block" {
  if (kind === "lease" || kind === "key") return "probe";
  if (kind === "stale") return "fail";
  return "block";
}

export function bandColors(kind: BandKind) {
  const tone = bandTone(kind);
  return { tone, ...STATE[tone] };
}

/** Holding is a strip under the lane; network trouble frames the lane. */
export function isStrip(kind: BandKind): boolean {
  return kind === "lease" || kind === "key" || kind === "stale";
}

/** Seconds shown at the end of the time axis, one decimal. */
export function spanLabel(scene: TimelineScene): string {
  return ((scene.endMs - scene.startMs) / 1000).toFixed(1);
}
