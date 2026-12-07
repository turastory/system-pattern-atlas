/*
 * Timing shared by the chapter scenes and the card thumbnail: one beat per test cell, per stage
 * column, or per step of the mailer swap.
 */
import {
  SCENES,
  STAGES,
  type SceneId,
} from "@/entities/pattern/catalog/dependency-injection/simulation";
import { TESTS } from "@/entities/pattern/catalog/dependency-injection/recordedRuns";

export const SWAP_STEPS = 5;

export const beatMs = (id: SceneId): number => {
  const scene = SCENES[id];
  return scene.kind === "tests" ? 480 : scene.kind === "wiring" ? 600 : 1_000;
};

export const beatsOf = (id: SceneId): number => {
  const scene = SCENES[id];
  if (scene.kind === "tests") return scene.rows.length * TESTS.length;
  if (scene.kind === "wiring") return STAGES.length;
  return SWAP_STEPS;
};

export const playMs = (id: SceneId): number => beatsOf(id) * beatMs(id);

/** Beats finished at `ms`, and the share of the current beat. */
export function momentAt(id: SceneId, ms: number): { readonly done: number; readonly t: number } {
  const beat = beatMs(id);
  const done = Math.min(beatsOf(id), Math.floor(ms / beat));
  return { done, t: done >= beatsOf(id) ? 1 : (ms - done * beat) / beat };
}
