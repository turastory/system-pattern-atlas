/*
 * The scenes draw Amdahl's predictions with the snippet's functions (snippets/amdahls-law/
 * amdahl.ts) and replay the recorded runs (recordedRuns.ts): the snippet's Go Job on 1 to 14
 * GOMAXPROCS. The curves and scaled scenes are model results, not measurements.
 *
 * Thumbnail scenario (THUMBNAIL): Amdahl's curve for s = 0.2 rises from 1 and bends toward its
 * dashed limit of 5 as processors go from 1 to 16, while the ideal diagonal keeps climbing. The
 * viewer should notice the curve flattening under the limit line.
 */
import { fitSerial, limit, speedup, type Point } from "@/snippets/amdahls-law/amdahl";

import {
  RECORDED,
  type Fraction,
  type Measured,
} from "@/entities/pattern/catalog/amdahls-law/recordedRuns";

/** Serial fractions drawn in the model chapters. */
export const MODEL_FRACTIONS = [0.05, 0.2, 0.5] as const;
/** Processor counts of the model curves. */
export const MODEL_N = Array.from({ length: 16 }, (_, index) => index + 1);

export const curve = (s: number, ns: readonly number[] = MODEL_N): readonly Point[] =>
  ns.map((n) => ({ n, speedup: speedup(s, n) }));

/** Gustafson's scaled speedup N + (1 - N) s', with s' the serial share on the parallel system. */
export const scaledSpeedup = (s: number, n: number): number => n + (1 - n) * s;

export const runsOf = (fraction: Fraction): readonly Measured[] => RECORDED.runs[fraction];
export const fitOf = (fraction: Fraction) => RECORDED.fits[fraction];

/** Measured speedups on the CPUs the fit used. */
export const fitPoints = (fraction: Fraction): readonly Point[] =>
  runsOf(fraction)
    .filter((run) => (RECORDED.fitCpus as readonly number[]).includes(run.cpu))
    .map((run) => ({ n: run.cpu, speedup: run.speedup }));

/** The serial fraction refitted here from the recorded speedups with the TypeScript snippet. */
export const refit = (fraction: Fraction): number => fitSerial(fitPoints(fraction));

export const runAt = (fraction: Fraction, cpu: number): Measured | undefined =>
  runsOf(fraction).find((run) => run.cpu === cpu);

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_000, s: 0.2 } as const;

export type SceneId = "curves" | "fit" | "returns" | "flatten" | "scaled";

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  switch (scene) {
    case "curves":
      return ok(MODEL_FRACTIONS.every((s) => curve(s).every((point) => point.speedup < limit(s))));
    case "fit": {
      const { share, fitS } = fitOf("0.05");
      return ok(share > 0.15 && fitS > 0.15 && Math.abs(refit("0.05") - fitS) < 1e-3);
    }
    case "returns": {
      const four = runAt("0.20", 4);
      const eight = runAt("0.20", 8);
      return ok(!!four && !!eight && eight.speedup - four.speedup < 0.5 && eight.speedup < 2);
    }
    case "flatten": {
      const eight = runAt("0.00", 8);
      const last = runAt("0.00", 14);
      return ok(!!eight && !!last && eight.speedup < 8 && last.speedup < 14 * 0.75);
    }
    case "scaled":
      return ok(scaledSpeedup(0.05, 16) > speedup(0.05, 16) * 1.5);
  }
}
