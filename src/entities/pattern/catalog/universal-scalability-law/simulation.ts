/**
 * The Universal Scalability Law over the recorded runs (recordedRuns.ts). Local runs on one
 * machine: one Go workload with 1 to 10 workers in three variants, free (nothing shared), lock
 * (one sync.Mutex) and coherent (the lock holder also reads and acknowledges every worker's
 * cache lines). The curves are the site snippet's usl.ts with the fitted coefficients.
 *
 * Thumbnail scenario (stage.ts THUMB, the coherent series):
 * - A plot of throughput over one worker against the number of workers, with the N times line.
 * - Measured dots appear from 1 to 10 workers: they rise, flatten at 4 and fall after it.
 * - The USL curve follows them and a mark sits on its peak.
 * - The viewer should notice that more workers end up doing less.
 */
import {
  RECORDED,
  type Series,
  type Variant,
} from "@/entities/pattern/catalog/universal-scalability-law/recordedRuns";
import { capacity, type Usl } from "@/snippets/universal-scalability-law/usl";

export type SceneId = "free" | "lock" | "coherent" | "extrapolate" | "cause";

export const WORKERS = RECORDED.workers;
export const MAX_WORKERS = WORKERS.at(-1)!;
export const series = (variant: Variant): Series => RECORDED.series[variant];

/** Modelled relative throughput at n workers. */
export const modelled = (model: Usl, n: number): number => capacity(n, model);

/** Relative throughput of a model at each recorded worker count. */
export const curveAt = (model: Usl): number[] => WORKERS.map((n) => modelled(model, n));

/** The worker count with the highest measured throughput. */
export function measuredPeak(variant: Variant): { n: number; relative: number } {
  const { relative } = series(variant);
  const top = Math.max(...relative);
  return { n: WORKERS[relative.indexOf(top)]!, relative: top };
}

/** Which recorded series and lines each chapter's plot draws. */
export const SCENES: Record<
  SceneId,
  {
    readonly variant: Variant;
    readonly lines: readonly ("ideal" | "amdahl" | "usl" | "head")[];
    /** Workers whose dots are drawn solid; the rest are hollow. */
    readonly solidUpTo: number;
  }
> = {
  free: { variant: "free", lines: ["ideal"], solidUpTo: MAX_WORKERS },
  lock: { variant: "lock", lines: ["ideal", "amdahl"], solidUpTo: MAX_WORKERS },
  coherent: { variant: "coherent", lines: ["amdahl", "usl"], solidUpTo: MAX_WORKERS },
  extrapolate: { variant: "lock", lines: ["head"], solidUpTo: 4 },
  cause: { variant: "lock", lines: ["usl"], solidUpTo: MAX_WORKERS },
};

/** Scene loop: dots appear over `playMs`, then the end holds. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_500 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 3_800,
  holdMs: 2_200,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: every dot and the peak mark. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
