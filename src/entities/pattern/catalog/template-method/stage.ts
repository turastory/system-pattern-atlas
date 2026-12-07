/*
 * Timing shared by the chapter scenes and the card thumbnail: one beat per frame of the scene.
 */
import { framesOf, type SceneId } from "@/entities/pattern/catalog/template-method/simulation";

const BEAT_MS: Record<SceneId, number> = { copied: 900, fix: 750, fragile: 1_200, go: 1_000 };

export const HOLD_MS = 1_800;

export const beatMs = (id: SceneId): number => BEAT_MS[id];
export const beatsOf = (id: SceneId): number => framesOf(id).length;
export const playMs = (id: SceneId): number => beatsOf(id) * beatMs(id);

/** Index of the frame shown at `ms`; the last frame holds once the run ends. */
export function frameAt(id: SceneId, ms: number): number {
  return Math.min(beatsOf(id) - 1, Math.max(0, Math.floor(ms / beatMs(id))));
}
