import type {
  BandKind,
  OpPhase,
  TimelineOp,
  TimelineScene,
} from "@/entities/pattern/catalog/split-brain/simulation";
import { FAINT, GRID, STATE, type Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** x of run time `at` on a timeline from `x0` to `x1`, clamped to the drawn window. */
export function timeX(scene: TimelineScene, at: number, x0: number, x1: number): number {
  const share = (at - scene.startMs) / (scene.endMs - scene.startMs);
  return x0 + Math.min(1, Math.max(0, share)) * (x1 - x0);
}

/** A running request stays ink; once answered it takes its recorded tone. */
export function opTone(op: TimelineOp, phase: OpPhase): Tone {
  return phase === "done" ? op.tone : "on";
}

/**
 * Bands on a lane: a master, a leader or a lease holder is the probe colour (blue), a member
 * with no leader is red, a cut or a stopped process is amber, a demoted replica is grey.
 */
export function bandTone(kind: BandKind): "probe" | "fail" | "block" | "idle" {
  if (kind === "master" || kind === "leader" || kind === "lease") return "probe";
  if (kind === "noLeader") return "fail";
  if (kind === "replica") return "idle";
  return "block";
}

/** Fill and stroke of a band; a demoted replica has no state colour. */
export function bandColors(kind: BandKind) {
  const tone = bandTone(kind);
  return tone === "idle" ? { tone, soft: GRID, strong: FAINT } : { tone, ...STATE[tone] };
}

/** Role bands are strips under the lane; a cut or a stop frames the lane. */
export function isStrip(kind: BandKind): boolean {
  return kind !== "cut" && kind !== "stopped";
}

/** Seconds shown at the end of the time axis, one decimal. */
export function spanLabel(scene: TimelineScene): string {
  return ((scene.endMs - scene.startMs) / 1000).toFixed(1);
}
