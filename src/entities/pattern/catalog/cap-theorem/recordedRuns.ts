// Values copied from the recorded runs in evidence/verify/cap-theorem/results.tsv
// (research/verify/cap-theorem/run.sh, 2026-12-08, one machine, no Docker).
// The lab in research/verify/cap-theorem/lab runs the Go snippet's counter on three replicas
// inside go test, on a tick counter: 300 requests from a mulberry32 generator (seed 1), with
// replica r3 cut off for ticks 100 to 199. recordedRuns.test.ts checks every value against that
// file and against simulation.ts, which replays the same workload with the TypeScript snippet.

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  mysqld: "8.0.34",
} as const;

export interface RecordedRun {
  readonly requests: number;
  readonly answered: number;
  readonly minority: {
    readonly requests: number;
    readonly answered: number;
    readonly stale: number;
  };
  readonly majority: {
    readonly requests: number;
    readonly answered: number;
    readonly stale: number;
  };
  readonly acked: number;
  readonly staleReads: number;
  readonly staleAfterHeal: number;
  readonly final: number;
  readonly lost: number;
}

/** Every recorded run, named as in results.tsv (run_<snake_case>). */
export const RUNS = {
  noPartitionCp: {
    requests: 300,
    answered: 300,
    minority: { requests: 0, answered: 0, stale: 0 },
    majority: { requests: 0, answered: 0, stale: 0 },
    acked: 160,
    staleReads: 0,
    staleAfterHeal: 0,
    final: 160,
    lost: 0,
  },
  noPartitionLww: {
    requests: 300,
    answered: 300,
    minority: { requests: 0, answered: 0, stale: 0 },
    majority: { requests: 0, answered: 0, stale: 0 },
    acked: 160,
    staleReads: 0,
    staleAfterHeal: 0,
    final: 160,
    lost: 0,
  },
  noPartitionMerge: {
    requests: 300,
    answered: 300,
    minority: { requests: 0, answered: 0, stale: 0 },
    majority: { requests: 0, answered: 0, stale: 0 },
    acked: 160,
    staleReads: 0,
    staleAfterHeal: 0,
    final: 160,
    lost: 0,
  },
  partitionCp: {
    requests: 300,
    answered: 277,
    minority: { requests: 23, answered: 0, stale: 0 },
    majority: { requests: 77, answered: 77, stale: 0 },
    acked: 147,
    staleReads: 0,
    staleAfterHeal: 0,
    final: 147,
    lost: 0,
  },
  partitionLww: {
    requests: 300,
    answered: 300,
    minority: { requests: 23, answered: 23, stale: 10 },
    majority: { requests: 77, answered: 77, stale: 37 },
    acked: 160,
    staleReads: 91,
    staleAfterHeal: 44,
    final: 147,
    lost: 13,
  },
  partitionMerge: {
    requests: 300,
    answered: 300,
    minority: { requests: 23, answered: 23, stale: 10 },
    majority: { requests: 77, answered: 77, stale: 37 },
    acked: 160,
    staleReads: 47,
    staleAfterHeal: 0,
    final: 160,
    lost: 0,
  },
} as const satisfies Record<string, RecordedRun>;

/** Stale reads while the partition lasted: both sides. */
export function staleDuringPartition(run: RecordedRun): number {
  return run.minority.stale + run.majority.stale;
}
