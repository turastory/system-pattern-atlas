// Values copied from the recorded Redis Cluster run in evidence/verify/hot-partition/results.tsv
// (research/verify/hot-partition/run.sh, 2026-12-05). Three masters with no replicas, each
// limited to 1 ms of CPU every 10 ms; 9,000 INCR a second for 15 s per scenario.
// verifiedRun.test.ts checks every value against that file.

export type Scenario = "uniform" | "hot" | "split";

export interface ScenarioResult {
  readonly scenario: Scenario;
  /** INCR calls each master counted (INFO commandstats), in master order; index 1 holds item:42. */
  readonly incrPerMaster: readonly [number, number, number];
  /** p50 and p99 in ms of the writes the scenario is about (all writes for uniform). */
  readonly p50Ms: number;
  readonly p99Ms: number;
}

export const REDIS_RUN = {
  date: "2026-12-05",
  image: "redis:7.4",
  version: "7.4.12",
  ratePerSecond: 9000,
  hotShare: 0.7,
  suffixes: 16,
  /** Master addresses in the order of incrPerMaster. */
  masters: ["172.20.0.2", "172.20.0.3", "172.20.0.4"],
  hotMaster: "172.20.0.3",
  /** How many of the 16 suffixed keys landed on each master, in master order. */
  suffixesPerMaster: [3, 5, 8],
  results: [
    { scenario: "uniform", incrPerMaster: [44832, 45101, 45067], p50Ms: 1.4, p99Ms: 826.5 },
    { scenario: "hot", incrPerMaster: [13454, 108126, 13420], p50Ms: 2628.4, p99Ms: 7441.7 },
    { scenario: "split", incrPerMaster: [31024, 43185, 60791], p50Ms: 1.2, p99Ms: 298.8 },
  ] satisfies readonly ScenarioResult[],
  /** In the hot scenario: other keys on the hot key's master, and keys on the other masters. */
  hotScenario: {
    coldOnHotMaster: { p50Ms: 2628.4, p99Ms: 7431.7 },
    coldElsewhere: { p50Ms: 0.9, p99Ms: 27 },
    /** Seconds from the first write until every write of the scenario had an answer. */
    elapsedSeconds: 21,
  },
} as const;
