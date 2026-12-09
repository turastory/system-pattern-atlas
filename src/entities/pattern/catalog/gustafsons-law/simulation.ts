/**
 * Gustafson's law over the recorded runs (recordedRuns.ts). Local runs on one machine: a Go
 * fork-join job with a serial step and parallel units, at a fixed size (strong scaling) and at a
 * size grown with the workers (weak scaling). The lines are the site snippet's speedup.ts.
 *
 * Thumbnail scenario (stage.ts THUMB):
 * - A plot of speedup against workers, 1 to 8.
 * - Dots appear in pairs: the fixed-size job flattens along Amdahl's curve while the scaled job
 *   climbs along Gustafson's line.
 * - The viewer should notice that the same machine looks far more parallel once the problem
 *   grows with it.
 */
import { RECORDED } from "@/entities/pattern/catalog/gustafsons-law/recordedRuns";
import { amdahlSpeedup, scaledSpeedup } from "@/snippets/gustafsons-law/speedup";

export type SceneId = "fixed" | "scaled" | "law" | "same-job";

export const WORKERS = RECORDED.workers;
export const MAX_WORKERS = WORKERS.at(-1)!;
export const FIXED = RECORDED.fixed;
export const SCALED = RECORDED.scaled;

/** Amdahl's curve for the fixed job's serial share. */
export const amdahlAt = (n: number): number => amdahlSpeedup(FIXED.serialFraction, n);

/** Gustafson's line for the mean s' of the scaled runs up to 6 workers. */
export const gustafsonAt = (n: number): number => scaledSpeedup(meanSerialFractionN, n);

const upToSix = SCALED.serialFractionN.slice(0, WORKERS.indexOf(6) + 1);
export const meanSerialFractionN = upToSix.reduce((sum, s) => sum + s, 0) / upToSix.length;

/** Serial milliseconds of the scaled job on n workers: s' times its wall time. */
export const scaledSerialMs = (index: number): number =>
  SCALED.serialFractionN[index]! * SCALED.wallNMs[index]!;

/** The worker count the same-job chapter compares. */
export const SAME_JOB_WORKERS = 6;

/** Scene loop: rows or dots appear over `playMs`, then the end holds. */
export const SCENE_TIMING = { playMs: 4_600, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 3_600,
  holdMs: 2_200,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: every dot and both lines. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
