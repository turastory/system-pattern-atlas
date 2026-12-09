// Values copied from the recorded runs in evidence/verify/gustafsons-law/results.tsv
// (research/verify/gustafsons-law/run.sh, 2026-12-08). Local runs on one machine, an Apple M4 Pro
// (10 performance and 4 efficiency cores) that other jobs were also using (load average about 11.5
// to 13). A Go fork-join job: a serial step of 700,000 xorshift rounds, then parallel units of
// 7,000 rounds split evenly over the workers. Fixed size: 840 units at every worker count. Scaled
// size: 840 units per worker, also run on one worker. go test -bench, 10 runs per benchmark, five
// repeats, medians. recordedRuns.test.ts checks every value against that file.

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  performanceCores: 10,
  loadBefore: 11.52,
  loadAfter: 13.02,
  samples: 5,
  job: { serialRounds: 700_000, unitRounds: 7_000, unitsPerWorker: 840 },
  workers: [1, 2, 4, 6, 8],
  fixed: {
    /** Serial share of the one-worker run. */
    serialFraction: 0.1057,
    wallMs: [10.25, 5.68, 3.62, 2.71, 2.55],
    speedup: [1.0, 1.81, 2.83, 3.78, 4.02],
    amdahl: [1.0, 1.81, 3.04, 3.92, 4.6],
    amdahlErrorPct: [0.0, 0.2, 7.3, 3.9, 14.4],
    amdahlCeiling: 9.5,
  },
  scaled: {
    /** The scaled job on one worker. */
    wallOneMs: [10.08, 19.16, 37.73, 56.09, 74.64],
    /** The scaled job on as many workers as it was sized for. */
    wallNMs: [10.08, 10.14, 10.36, 10.69, 12.97],
    /** s', the serial share measured on the n-worker run. */
    serialFractionN: [0.108, 0.1066, 0.1048, 0.106, 0.0867],
    speedup: [1.0, 1.89, 3.64, 5.25, 5.75],
    gustafson: [1.0, 1.89, 3.69, 5.47, 7.39],
    gustafsonErrorPct: [0.0, 0.2, 1.2, 4.3, 28.5],
    /** Amdahl's law with the fixed-size job's serial share. */
    amdahlSameS: [1.0, 1.81, 3.04, 3.92, 4.6],
    /** Serial share of the scaled job run on one worker, measured and converted from s'. */
    serialFractionOneMeasured: [0.108, 0.0569, 0.0294, 0.0211, 0.0146],
    serialFractionOneConverted: [0.108, 0.0563, 0.0284, 0.0194, 0.0117],
    /** Wall time of the one-worker job over the scaled job's wall time on n workers. */
    weakEfficiency: [1.0, 0.99, 0.97, 0.94, 0.78],
  },
  kubeconform: "v0.8.0",
} as const;
