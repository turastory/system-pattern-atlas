// Summary of research/verify/duplicate-processing/results.tsv (run.sh, Kafka 4.1.1).
// simulation.test.ts recomputes it from results.tsv and compares.

export interface VerifiedScenario {
  readonly scenario: "poll-timeout" | "fits" | "crash";
  readonly config: {
    readonly maxPollRecords: number;
    readonly maxPollIntervalMs: number;
    readonly sessionTimeoutMs: number;
    readonly chargeMs: number;
    /** c1 halted after this many charges, before commitSync(); 0 for none. */
    readonly crashAfterCharges: number;
  };
  /** Wall time the consumers ran, from the first event to the last. */
  readonly ranForMs: number;
  /** Charges per order, o-1 to o-6. */
  readonly chargesPerOrder: readonly number[];
  readonly commits: number;
  /** commitSync() calls that threw CommitFailedException. */
  readonly commitFailures: number;
  /** Partition assignments after the first one. */
  readonly reassignments: number;
  /** From c1's halt to c2's assignment (crash scenario only). */
  readonly crashToTakeoverMs?: number;
}

export interface VerifiedData {
  readonly date: string;
  readonly image: string;
  readonly client: string;
  /** poll-timeout, fits and crash, in that order. */
  readonly scenarios: readonly [VerifiedScenario, VerifiedScenario, VerifiedScenario];
}

export const VERIFIED: VerifiedData = {
  date: "2026-12-01",
  image: "apache/kafka:4.1.1",
  client: "kafka-clients 4.1.1, group.protocol=classic (default), enable.auto.commit=false",
  scenarios: [
    {
      scenario: "poll-timeout",
      config: {
        maxPollRecords: 3,
        maxPollIntervalMs: 2_500,
        sessionTimeoutMs: 10_000,
        chargeMs: 1_000,
        crashAfterCharges: 0,
      },
      ranForMs: 18_718,
      chargesPerOrder: [7, 7, 7, 0, 0, 0],
      commits: 0,
      commitFailures: 7,
      reassignments: 6,
    },
    {
      scenario: "fits",
      config: {
        maxPollRecords: 2,
        maxPollIntervalMs: 2_500,
        sessionTimeoutMs: 10_000,
        chargeMs: 1_000,
        crashAfterCharges: 0,
      },
      ranForMs: 13_064,
      chargesPerOrder: [1, 1, 1, 1, 1, 1],
      commits: 3,
      commitFailures: 0,
      // c2 was assigned the partition once c1 stopped at the end of the run.
      reassignments: 1,
    },
    {
      scenario: "crash",
      config: {
        maxPollRecords: 3,
        maxPollIntervalMs: 300_000,
        sessionTimeoutMs: 6_000,
        chargeMs: 2_000,
        crashAfterCharges: 2,
      },
      ranForMs: 17_118,
      chargesPerOrder: [2, 2, 1, 0, 0, 0],
      commits: 1,
      commitFailures: 0,
      reassignments: 1,
      crashToTakeoverMs: 6_998,
    },
  ],
};
