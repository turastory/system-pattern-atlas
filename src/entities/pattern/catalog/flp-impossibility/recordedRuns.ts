// Values copied from the recorded runs in evidence/verify/flp-impossibility/results.tsv
// (research/verify/flp-impossibility/run.sh, 2026-12-08, one machine, no Docker). The lab runs
// the three-process model of site/src/snippets/flp-impossibility inside go test.
// recordedRuns.test.ts checks every value against that file.

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  etcd: "v3.6.6",
  /** Inputs of processes p0, p1, p2 in every run below. */
  inputs: [0, 1, 1],
  /** Exhaustive exploration, rule Coordinator, one crash allowed, rounds 1 to 4. */
  explore: [
    { rounds: 1, states: 922, bivalent: 0, undecidedEnds: 74, longestUndecided: 6 },
    { rounds: 2, states: 7_763, bivalent: 157, undecidedEnds: 262, longestUndecided: 12 },
    { rounds: 3, states: 23_137, bivalent: 669, undecidedEnds: 304, longestUndecided: 18 },
    { rounds: 4, states: 45_019, bivalent: 2_089, undecidedEnds: 316, longestUndecided: 24 },
  ],
  /** Valence of every input vector (p0 p1 p2), 3 rounds: 1 only 0, 2 only 1, 3 bivalent. */
  initialValence: [
    ["000", 1],
    ["001", 1],
    ["010", 3],
    ["011", 3],
    ["100", 3],
    ["101", 3],
    ["110", 2],
    ["111", 2],
  ],
  /** The scheduler that keeps every configuration bivalent, 2 rounds of lookahead. */
  keepBivalent: {
    steps: 120,
    rounds: 20,
    crashes: 0,
    maxWait: 2,
    /** The first 18 steps: process and the bit set of senders it heard from. */
    first: [
      [0, 6],
      [1, 1],
      [2, 1],
      [0, 6],
      [1, 5],
      [2, 2],
      [0, 6],
      [1, 4],
      [2, 1],
      [0, 6],
      [1, 5],
      [2, 2],
      [0, 6],
      [1, 4],
      [2, 1],
      [0, 6],
      [1, 4],
      [2, 3],
    ],
  },
  /** From the configuration after those 120 steps, every process waits for every live one. */
  afterGst: {
    keep: { longestUndecided: 3, undecidedEnds: 0 },
    coordinator: { longestUndecided: 3, undecidedEnds: 0 },
    keepCrash: { longestUndecided: 18, undecidedEnds: 4 },
    coordinatorCrash: { longestUndecided: 8, undecidedEnds: 0 },
  },
  /** p2 crashed at the start, every process waits for every live one, 4 rounds. */
  timelyP2Crashed: {
    keep: { rootValence: 0, undecidedEnds: 1 },
    coordinator: { rootValence: 1, undecidedEnds: 0, longestUndecided: 6 },
  },
  /** Rule Coin against the split scheduler, seeds 1 to 1000: rounds until every process decided. */
  coin: {
    seeds: 1000,
    undecided: 0,
    mean: 4.762,
    p50: 4,
    p90: 9,
    p99: 15,
    max: 21,
    hist: [
      [2, 255],
      [3, 195],
      [4, 158],
      [5, 97],
      [6, 74],
      [7, 63],
      [8, 44],
      [9, 25],
      [10, 24],
      [11, 19],
      [12, 14],
      [13, 9],
      [14, 11],
      [15, 4],
      [16, 4],
      [18, 2],
      [19, 1],
      [21, 1],
    ],
  },
  /** Rule Keep against the same split scheduler. */
  keepSplit: { rounds: 50, decided: false },
  /** etcd v3.6.6 loading the snippet's etcd.conf.yml and four changed copies. */
  etcdConfig: {
    snippet: { heartbeatMs: 100, electionMs: 1000, valid: true },
    broken: [
      { name: "election_under_5_heartbeats", wrote: "election-timeout: 400", valid: false },
      { name: "election_over_max", wrote: "election-timeout: 60000", valid: false },
      { name: "heartbeat_zero", wrote: "heartbeat-interval: 0", valid: false },
      { name: "typo_key", wrote: "election-timout: 400", valid: true },
    ],
  },
} as const;
