// Values copied from the recorded runs in evidence/verify/universal-scalability-law/results.tsv
// (research/verify/universal-scalability-law/run.sh, 2026-12-08). Local runs on one machine, an
// Apple M4 Pro (10 performance and 4 efficiency cores) that other jobs were also using (load
// average about 12 to 13). One Go workload in three variants, go test -bench at 1 to 10 workers,
// five repeats each, medians. The fits are the site snippet's usl.Fit and usl.FitAmdahl.
// recordedRuns.test.ts checks every value against that file.

export type Variant = "free" | "lock" | "coherent";

export interface Fit {
  readonly alpha: number;
  readonly beta: number;
  /** Workers at the modelled peak; null when beta is 0. */
  readonly peak: number | null;
  /** Mean absolute percent error over the ten points. */
  readonly mapePct: number;
}

export interface Series {
  /** Operations per second at 1 to 10 workers (median of five). */
  readonly opsPerS: readonly number[];
  /** Throughput over one worker, as recorded (two decimals). */
  readonly relative: readonly number[];
  /** Spread of the five samples, (max - min) / median, in percent. */
  readonly spreadPct: readonly number[];
  readonly usl: Fit;
  readonly amdahl: { readonly alpha: number; readonly ceiling: number; readonly mapePct: number };
  /** The USL fitted on 1 to 4 workers only, and its worst error at 5 to 10. */
  readonly head: Omit<Fit, "mapePct"> & { readonly maxErrorLaterPct: number };
}

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  performanceCores: 10,
  efficiencyCores: 4,
  loadBefore: 12.69,
  samples: 5,
  workers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  series: {
    free: {
      opsPerS: [80978, 161108, 241429, 322789, 399521, 479846, 557103, 623053, 707214, 775194],
      relative: [1.0, 1.99, 2.98, 3.99, 4.93, 5.93, 6.88, 7.69, 8.73, 9.57],
      spreadPct: [109.8, 81.6, 43.4, 28.5, 44.2, 15.1, 3.5, 18.4, 16.7, 34.1],
      usl: { alpha: 0.0007, beta: 0.00042, peak: 48.8, mapePct: 0.4 },
      amdahl: { alpha: 0.0041, ceiling: 242.8, mapePct: 0.5 },
      head: { alpha: 0.002, beta: 0, peak: null, maxErrorLaterPct: 2.6 },
    },
    lock: {
      opsPerS: [68818, 134084, 189753, 258866, 269107, 250313, 246914, 251762, 247831, 244738],
      relative: [1.0, 1.95, 2.76, 3.76, 3.91, 3.64, 3.59, 3.66, 3.6, 3.56],
      spreadPct: [96.2, 64.2, 155.2, 292.5, 71.5, 14.1, 9.0, 14.0, 6.8, 31.3],
      usl: { alpha: 0, beta: 0.02053, peak: 7.0, mapePct: 3.9 },
      amdahl: { alpha: 0.1652, ceiling: 6.1, mapePct: 11.6 },
      head: { alpha: 0.028, beta: 0, peak: null, maxErrorLaterPct: 124.5 },
    },
    coherent: {
      opsPerS: [68432, 123747, 176585, 180766, 180213, 175871, 163720, 167898, 168294, 160154],
      relative: [1.0, 1.81, 2.58, 2.64, 2.63, 2.57, 2.39, 2.45, 2.46, 2.34],
      spreadPct: [21.4, 34.4, 224.8, 125.4, 101.9, 14.4, 42.6, 18.8, 33.7, 40.2],
      usl: { alpha: 0.0892, beta: 0.02811, peak: 5.7, mapePct: 3.9 },
      amdahl: { alpha: 0.317, ceiling: 3.2, mapePct: 11.0 },
      head: { alpha: 0, beta: 0.03999, peak: 5.0, maxErrorLaterPct: 9.2 },
    },
  } satisfies Record<Variant, Series>,
  kubeconform: "v0.8.0",
} as const;
