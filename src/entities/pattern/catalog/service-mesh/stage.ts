/*
 * Timing shared by the chapter scenes and the card thumbnail: one attempt at a time, each
 * travelling from the front app to back and its answer coming back.
 */
import type { MeshRun } from "@/entities/pattern/catalog/service-mesh/simulation";

/** A run plays in about this long, at most 650 ms per step. */
const PLAY_TARGET_MS = 6_000;

/** Steps of a run: the intruder's refused attempt (when there is one), then every attempt. */
export const stepsOf = (run: MeshRun): number =>
  run.attempts.length + (run.scenario.intruder ? 1 : 0);

export const stepMsOf = (run: MeshRun): number => Math.min(650, PLAY_TARGET_MS / stepsOf(run));

export interface MeshMoment {
  /** Steps finished. */
  readonly done: number;
  /** The step in flight and how far it has gone (0 to 1). */
  readonly current: { readonly step: number; readonly t: number } | null;
}

export function momentAt(run: MeshRun, ms: number): MeshMoment {
  const stepMs = stepMsOf(run);
  const total = stepsOf(run);
  const step = Math.floor(ms / stepMs);
  if (step >= total) return { done: total, current: null };
  return { done: step, current: { step, t: (ms - step * stepMs) / stepMs } };
}

/** Attempts (not counting the intruder) finished after `done` steps. */
export const attemptsDone = (run: MeshRun, done: number): number =>
  Math.max(0, done - (run.scenario.intruder ? 1 : 0));
