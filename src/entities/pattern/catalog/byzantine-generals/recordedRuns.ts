// Values copied from the recorded runs in evidence/verify/byzantine-generals/results.tsv
// (research/verify/byzantine-generals/run.sh, 2026-12-08, one machine, no Docker). The lab runs
// site/src/snippets/byzantine-generals and CometBFT's own types package inside go test.
// recordedRuns.test.ts checks every value against that file.

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  cometbft: "v0.38.17",
  /** OM(1) against every strategy of one traitor (any general), by number of generals. */
  om1: [
    { n: 3, strategies: 21, broken: 4, ic1Broken: 0, ic2Broken: 4 },
    { n: 4, strategies: 81, broken: 0, ic1Broken: 0, ic2Broken: 0 },
    { n: 5, strategies: 297, broken: 0, ic1Broken: 0, ic2Broken: 0 },
  ],
  /** Every pair of one-round decision rules for 3 generals against one faulty general. */
  oneRound: {
    byzantine: { strategies: 21, pairs: 262_144, passing: 0 },
    crash: { strategies: 16, pairs: 262_144, passing: 32 },
  },
  /** SM(1) against every strategy of one traitor. */
  sm1: [
    { n: 3, strategies: 24, broken: 0 },
    { n: 4, strategies: 88, broken: 0 },
  ],
  /** OM(2) with 7 generals and 2 traitors against seeded random strategies. */
  om2Sampled: [
    { traitors: "commander and lieutenant 3", strategies: 2000, broken: 0, slots: 31 },
    { traitors: "lieutenants 2 and 5", strategies: 2000, broken: 0, slots: 50 },
  ],
  /** Messages with no traitor: OM(m) with 3m+1 generals, and the paper's last-round product. */
  messages: [
    { m: 1, n: 4, measured: 9, lastRound: 6 },
    { m: 2, n: 7, measured: 156, lastRound: 120 },
    { m: 3, n: 10, measured: 3_609, lastRound: 3_024 },
  ],
  smMessages: [
    { n: 3, measured: 4 },
    { n: 4, measured: 9 },
  ],
  /** CometBFT v0.38.17 on the snippet's genesis.json. */
  comet: {
    validators: 4,
    totalPower: 40,
    neededOver: 26,
    prevotes: [
      { power: 10, majority: false },
      { power: 20, majority: false },
      { power: 30, majority: true },
      { power: 40, majority: true },
    ],
    equivocationDetected: true,
    broken: ["zero_power", "wrong_address", "empty_chain_id", "long_chain_id"],
  },
} as const;
