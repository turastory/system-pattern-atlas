// Values copied from the recorded runs in evidence/verify/amdahls-law/results.tsv
// (research/verify/amdahls-law/run.sh, 2026-12-08, one machine, no Docker). The site snippet's
// Job (amdahl.go) on 2^24 items: the first 0, 5, 20 or 50% of the items are a dependent chain on
// one goroutine, the rest is split over GOMAXPROCS goroutines. go test -bench with -cpu
// 1,2,4,8,10,12,14, 20 iterations per result, 10 results per benchmark. Other jobs were using the
// machine (load average 11.60 before, 19.16 after), so the fastest of the 10 results is the
// estimate (other processes only add time); the median is kept beside it. The serial fraction is
// fitted on 2, 4 and 8 CPUs with the snippet's FitSerial. recordedRuns.test.ts checks every value
// against that file.

export type Fraction = "0.00" | "0.05" | "0.20" | "0.50";

export interface Measured {
  /** GOMAXPROCS of the run. */
  readonly cpu: number;
  /** Fastest of the 10 results, in ms. */
  readonly bestMs: number;
  /** T(1) / T(cpu) from the fastest results. */
  readonly speedup: number;
  /** Amdahl's prediction with the fitted s. */
  readonly predFit: number;
  /** (speedup - predFit) / predFit in percent. */
  readonly errFitPct: number;
  /** Amdahl's prediction with the chain's measured share of the one-CPU time. */
  readonly predShare: number;
  readonly medianMs: number;
  readonly medianSpeedup: number;
}

export interface Fit {
  /** Fastest one-CPU time in ms. */
  readonly t1Ms: number;
  /** The chain alone over the whole Job on one CPU: the serial share of the one-CPU time. */
  readonly share: number;
  /** s fitted on 2, 4 and 8 CPUs. */
  readonly fitS: number;
  /** 1 / fitS, rounded to one decimal. */
  readonly limit: number;
}

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  perfCores: 10,
  efficiencyCores: 4,
  loadBefore: "11.60 10.46 9.90",
  loadAfter: "19.16 15.43 12.10",
  items: 16_777_216,
  fitCpus: [2, 4, 8],
  kubeconform: "v0.8.0",
  fits: {
    "0.00": { t1Ms: 12.01, share: 0, fitS: 0.0616, limit: 16.2 },
    "0.05": { t1Ms: 14.81, share: 0.2001, fitS: 0.2545, limit: 3.9 },
    "0.20": { t1Ms: 21.72, share: 0.5472, fitS: 0.6218, limit: 1.6 },
    "0.50": { t1Ms: 36.17, share: 0.8339, fitS: 0.8679, limit: 1.2 },
  } satisfies Record<Fraction, Fit>,
  runs: {
    "0.00": [
      {
        cpu: 1,
        bestMs: 12.01,
        speedup: 1,
        predFit: 1,
        errFitPct: 0,
        predShare: 1,
        medianMs: 12.36,
        medianSpeedup: 1,
      },
      {
        cpu: 2,
        bestMs: 6.47,
        speedup: 1.856,
        predFit: 1.884,
        errFitPct: -1.5,
        predShare: 2,
        medianMs: 6.78,
        medianSpeedup: 1.822,
      },
      {
        cpu: 4,
        bestMs: 3.33,
        speedup: 3.607,
        predFit: 3.376,
        errFitPct: 6.8,
        predShare: 4,
        medianMs: 3.72,
        medianSpeedup: 3.326,
      },
      {
        cpu: 8,
        bestMs: 2.29,
        speedup: 5.249,
        predFit: 5.59,
        errFitPct: -6.1,
        predShare: 8,
        medianMs: 2.84,
        medianSpeedup: 4.353,
      },
      {
        cpu: 10,
        bestMs: 2.33,
        speedup: 5.15,
        predFit: 6.434,
        errFitPct: -20,
        predShare: 10,
        medianMs: 2.54,
        medianSpeedup: 4.86,
      },
      {
        cpu: 12,
        bestMs: 2.53,
        speedup: 4.748,
        predFit: 7.154,
        errFitPct: -33.6,
        predShare: 12,
        medianMs: 2.88,
        medianSpeedup: 4.286,
      },
      {
        cpu: 14,
        bestMs: 2.6,
        speedup: 4.629,
        predFit: 7.775,
        errFitPct: -40.5,
        predShare: 14,
        medianMs: 2.93,
        medianSpeedup: 4.212,
      },
    ],
    "0.05": [
      {
        cpu: 1,
        bestMs: 14.81,
        speedup: 1,
        predFit: 1,
        errFitPct: 0,
        predShare: 1,
        medianMs: 15.51,
        medianSpeedup: 1,
      },
      {
        cpu: 2,
        bestMs: 8.96,
        speedup: 1.653,
        predFit: 1.594,
        errFitPct: 3.7,
        predShare: 1.666,
        medianMs: 9.98,
        medianSpeedup: 1.554,
      },
      {
        cpu: 4,
        bestMs: 6.03,
        speedup: 2.455,
        predFit: 2.268,
        errFitPct: 8.2,
        predShare: 2.499,
        medianMs: 6.51,
        medianSpeedup: 2.382,
      },
      {
        cpu: 8,
        bestMs: 5.76,
        speedup: 2.57,
        predFit: 2.876,
        errFitPct: -10.6,
        predShare: 3.332,
        medianMs: 6.28,
        medianSpeedup: 2.469,
      },
      {
        cpu: 10,
        bestMs: 5.48,
        speedup: 2.705,
        predFit: 3.039,
        errFitPct: -11,
        predShare: 3.57,
        medianMs: 5.9,
        medianSpeedup: 2.629,
      },
      {
        cpu: 12,
        bestMs: 5.28,
        speedup: 2.806,
        predFit: 3.158,
        errFitPct: -11.1,
        predShare: 3.748,
        medianMs: 5.66,
        medianSpeedup: 2.74,
      },
      {
        cpu: 14,
        bestMs: 4.94,
        speedup: 2.999,
        predFit: 3.249,
        errFitPct: -7.7,
        predShare: 3.887,
        medianMs: 5.34,
        medianSpeedup: 2.906,
      },
    ],
    "0.20": [
      {
        cpu: 1,
        bestMs: 21.72,
        speedup: 1,
        predFit: 1,
        errFitPct: 0,
        predShare: 1,
        medianMs: 22.08,
        medianSpeedup: 1,
      },
      {
        cpu: 2,
        bestMs: 18.06,
        speedup: 1.202,
        predFit: 1.233,
        errFitPct: -2.5,
        predShare: 1.293,
        medianMs: 20.84,
        medianSpeedup: 1.06,
      },
      {
        cpu: 4,
        bestMs: 15.2,
        speedup: 1.429,
        predFit: 1.396,
        errFitPct: 2.4,
        predShare: 1.514,
        medianMs: 15.99,
        medianSpeedup: 1.381,
      },
      {
        cpu: 8,
        bestMs: 14.58,
        speedup: 1.489,
        predFit: 1.495,
        errFitPct: -0.3,
        predShare: 1.656,
        medianMs: 17,
        medianSpeedup: 1.299,
      },
      {
        cpu: 10,
        bestMs: 13.89,
        speedup: 1.564,
        predFit: 1.516,
        errFitPct: 3.2,
        predShare: 1.688,
        medianMs: 14.41,
        medianSpeedup: 1.532,
      },
      {
        cpu: 12,
        bestMs: 13.54,
        speedup: 1.604,
        predFit: 1.531,
        errFitPct: 4.8,
        predShare: 1.71,
        medianMs: 14.58,
        medianSpeedup: 1.514,
      },
      {
        cpu: 14,
        bestMs: 13.46,
        speedup: 1.614,
        predFit: 1.541,
        errFitPct: 4.7,
        predShare: 1.726,
        medianMs: 13.83,
        medianSpeedup: 1.596,
      },
    ],
    "0.50": [
      {
        cpu: 1,
        bestMs: 36.17,
        speedup: 1,
        predFit: 1,
        errFitPct: 0,
        predShare: 1,
        medianMs: 37.25,
        medianSpeedup: 1,
      },
      {
        cpu: 2,
        bestMs: 33.58,
        speedup: 1.077,
        predFit: 1.071,
        errFitPct: 0.6,
        predShare: 1.091,
        medianMs: 34.28,
        medianSpeedup: 1.087,
      },
      {
        cpu: 4,
        bestMs: 32.83,
        speedup: 1.102,
        predFit: 1.11,
        errFitPct: -0.7,
        predShare: 1.142,
        medianMs: 34.2,
        medianSpeedup: 1.089,
      },
      {
        cpu: 8,
        bestMs: 31.89,
        speedup: 1.134,
        predFit: 1.131,
        errFitPct: 0.3,
        predShare: 1.17,
        medianMs: 32.41,
        medianSpeedup: 1.149,
      },
      {
        cpu: 10,
        bestMs: 32.02,
        speedup: 1.13,
        predFit: 1.135,
        errFitPct: -0.5,
        predShare: 1.176,
        medianMs: 33.39,
        medianSpeedup: 1.116,
      },
      {
        cpu: 12,
        bestMs: 31.22,
        speedup: 1.159,
        predFit: 1.138,
        errFitPct: 1.8,
        predShare: 1.18,
        medianMs: 32.35,
        medianSpeedup: 1.151,
      },
      {
        cpu: 14,
        bestMs: 30.9,
        speedup: 1.17,
        predFit: 1.14,
        errFitPct: 2.7,
        predShare: 1.182,
        medianMs: 31.63,
        medianSpeedup: 1.177,
      },
    ],
  } satisfies Record<Fraction, readonly Measured[]>,
} as const;
