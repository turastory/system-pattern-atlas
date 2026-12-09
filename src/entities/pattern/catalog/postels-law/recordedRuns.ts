// Values copied from the recorded runs in evidence/verify/postels-law/results.tsv
// (research/verify/postels-law/run.sh, 2026-12-09). An in-process Go model run inside go test on
// one machine (Apple M4 Pro), deterministic for its seeds. Senders write HTTP field sections with
// seeded mistakes; receivers read them with the site snippet's Parse (headers.go).
// recordedRuns.test.ts checks every value against that file.

export const RECORDED = {
  date: "2026-12-09",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  corpus: {
    seed: 1,
    size: 1000,
    p: 0.1,
    quirky: 312,
    strictOk: 688,
    lenientOk: 1000,
    byMistake: {
      "space-before-colon": 92,
      "obs-fold": 81,
      "bare-lf": 92,
      "conflicting-content-length": 99,
    },
    /** Messages where a first-wins and a last-wins reader got different Content-Length values. */
    disagree: 99,
  },
  world: {
    seed: 7,
    generations: 30,
    startSenders: 20,
    sendersPerGen: 10,
    receiversPerGen: 1,
    p: 0.1,
    senderTests: 3,
    receiverTests: 100,
  },
  /** Worlds by how many of the 3 starting receivers were strict. */
  worlds: {
    lenient: {
      strictAtStart: 0,
      quirky: [
        4, 8, 11, 12, 13, 17, 18, 19, 23, 27, 30, 31, 34, 34, 38, 39, 40, 42, 47, 50, 54, 56, 60,
        61, 63, 66, 67, 68, 72, 75,
      ],
      newTolerated: [
        3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3,
      ],
      senders: 320,
      receivers: 33,
      strictLeft: 0,
      breakage: 0.234,
      breakageBy: { "space-before-colon": 23, "obs-fold": 24, "bare-lf": 28 },
      seedsShareMean: 0.258,
      seedsShareMin: 0.156,
      seedsShareMax: 0.359,
    },
    oneStrict: {
      strictAtStart: 1,
      quirky: [
        2, 4, 6, 6, 6, 8, 8, 9, 10, 13, 15, 15, 16, 16, 18, 19, 19, 20, 23, 25, 28, 28, 30, 31, 33,
        35, 35, 36, 36, 38,
      ],
      newTolerated: [
        2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2,
      ],
      senders: 320,
      receivers: 33,
      strictLeft: 1,
      breakage: 0.119,
      breakageBy: { "space-before-colon": 21, "obs-fold": 17, "bare-lf": 0 },
      seedsShareMean: 0.095,
      seedsShareMin: 0.0,
      seedsShareMax: 0.216,
    },
    twoStrict: {
      strictAtStart: 2,
      quirky: [
        1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 5, 6, 6, 6, 6, 7,
      ],
      newTolerated: [
        1, 1, 1, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
      ],
      senders: 320,
      receivers: 33,
      strictLeft: 9,
      breakage: 0.022,
      breakageBy: { "space-before-colon": 7, "obs-fold": 0, "bare-lf": 0 },
      seedsShareMean: 0.016,
      seedsShareMin: 0.0,
      seedsShareMax: 0.122,
    },
    strict: {
      strictAtStart: 3,
      quirky: [
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
      ],
      newTolerated: [
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
      ],
      senders: 320,
      receivers: 33,
      strictLeft: 33,
      breakage: 0.0,
      breakageBy: { "space-before-colon": 0, "obs-fold": 0, "bare-lf": 0 },
      seedsShareMean: 0.0,
      seedsShareMin: 0.0,
      seedsShareMax: 0.0,
    },
  },
  kubeconform: "v0.8.0",
} as const;

export type WorldId = keyof typeof RECORDED.worlds;
export const WORLD_IDS: readonly WorldId[] = ["lenient", "oneStrict", "twoStrict", "strict"];
/** Row keys of the worlds in results.tsv. */
export const WORLD_KEYS: Record<WorldId, string> = {
  lenient: "lenient",
  oneStrict: "one_strict",
  twoStrict: "two_strict",
  strict: "strict",
};
