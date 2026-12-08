// Values copied from the recorded runs in evidence/verify/property-based-testing/results.tsv
// (research/verify/property-based-testing/run.sh, 2026-12-08, one machine, no Docker). The lab has
// a run-length decoder that reads one digit per count and a cents split that rounds every share,
// both passing their example tests, checked with fast-check, Go's testing/quick and rapid.
// recordedRuns.test.ts checks every value against that file.

export const RECORDED = {
  date: "2026-12-08",
  node: "v24.21.0",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  fastCheck: "4.11.0",
  vitest: "5.1.1",
  rapid: "v1.3.0",
  examples: { tests: 10, pass: 10 },
  /** fast-check, seeds 1 to 100, 100 runs each, on the buggy decoder. */
  roundtrip: {
    seeds: 100,
    numRuns: 100,
    /** fc.string over a, b, c with the default size. */
    plain: { failedSeeds: 0 },
    /** The same with size "medium". */
    medium: {
      failedSeeds: 10,
      seedsThatFailed: [9, 16, 18, 22, 24, 48, 55, 69, 90, 97],
      runsToFailMedian: 61,
      runsToFailMin: 1,
      runsToFailMax: 97,
      firstSeed: 9,
      firstRuns: 22,
      firstRaw:
        "aaccbbababaaacbbcababcbaabaabaacaabcccaccabbbbbbbbbbabbbcaabcbccabbcabaaccacbabbbabaaaabbab",
      firstShrunk: "bbbbbbbbbb",
      firstShrinks: 9,
    },
    /** Texts built from runs of one letter, 1 to 20 long. */
    runs: {
      failedSeeds: 100,
      runsToFailMedian: 1,
      runsToFailMax: 4,
      shrinksMedian: 6,
      rawLenMedian: 47,
      firstRaw:
        "cccccccccccccccccccccccccaaaaaaaaaaaaaaaaaaaaaaaabbbbbbbbbbbbbbbbbcccccccbbbbbbbbbbbbbbbaaa",
      firstShrunk: "aaaaaaaaaa",
      firstShrinks: 6,
      shrunkToA: 99,
      shrunkToB: 1,
    },
    fixedFailedSeeds: 0,
  },
  /** fast-check on the buggy split, amounts 0 to 10,000,000 and 1 to 100 shares. */
  split: {
    failedSeeds: 100,
    shrinksMedian: 23,
    shrunkToOneInTwo: 81,
    distinct: 19,
    firstRaw: [7_411_368, 5],
    firstShrunk: [2_731, 2],
    firstShrinks: 22,
    fixedFailedSeeds: 0,
  },
  replay: { seed: 1, path: "0:1:0:1:2:2:5", numRuns: 1, counterexample: "aaaaaaaaaa" },
  unpinned: { runs: 5, distinctSeeds: 5 },
  /** Median of 9 runs, in milliseconds. */
  timeMs: { examples: 0.005, roundtrip: 0.345, split: 0.271 },
  /** Go testing/quick, seeds 1 to 100, 100 cases each; no shrinking. */
  quick: {
    plain: { failedSeeds: 9, countMedian: 52, lenMedian: 40, lenMin: 26 },
    runs: { failedSeeds: 100, countMedian: 1, lenMedian: 262, lenMin: 17 },
    split: { failedSeeds: 100, centsMedian: 4_886_457 },
  },
  /** Go rapid, seeds 1 to 20. */
  rapidRuns: { seeds: 20, failedSeeds: 20, shrunk: "aaaaaaaaaa" },
  rapidPlain: { seeds: 20, failedSeeds: 0 },
  rapidSplit: { seeds: 20, failedSeeds: 20, shrunk: "split 1/2 = [1 1]" },
  workflow: { actionlint: "v1.7.12", nightly: "seed=20261208 quickchecks=10000 PASS" },
} as const;
