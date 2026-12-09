// Values copied from the recorded runs in evidence/verify/pacelc/results.tsv
// (research/verify/pacelc/run.sh, 2026-12-08, one machine, no Docker).
// The lab in research/verify/pacelc/lab replays the Go snippet's store inside go test on
// simulated milliseconds: constructed one-way delays with 0 to 20% jitter (mulberry32, seed 1),
// a write every 200 ms next to the leader and a read every 10 ms in the farthest region, for 20
// simulated seconds, no partition. recordedRuns.test.ts checks every value against that file and
// against simulation.ts, which replays the same runs with the TypeScript snippet.

import type { RunId } from "@/entities/pattern/catalog/pacelc/simulation";

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  mysqld: "8.0.34",
  writes: 100,
  reads: 2000,
} as const;

export interface RecordedRun {
  /** Latencies in ms, one decimal as recorded. */
  readonly write: {
    readonly min: number;
    readonly p50: number;
    readonly p99: number;
    readonly bound: number;
  };
  readonly read: {
    readonly min: number;
    readonly p50: number;
    readonly p99: number;
    readonly bound: number;
  };
  /** Reads that missed a write acknowledged before they began. */
  readonly stale: number;
}

/** Every recorded run, named as in results.tsv (run_<snake_case>). */
export const RUNS = {
  asyncNearest: {
    write: { min: 2.0, p50: 2.2, p99: 2.4, bound: 2.0 },
    read: { min: 2.0, p50: 2.2, p99: 2.4, bound: 2.0 },
    stale: 662,
  },
  asyncLeader: {
    write: { min: 2.0, p50: 2.2, p99: 2.4, bound: 2.0 },
    read: { min: 120.6, p50: 131.9, p99: 142.1, bound: 120.0 },
    stale: 0,
  },
  syncAllNearest: {
    write: { min: 123.1, p50: 132.3, p99: 144.9, bound: 122.0 },
    read: { min: 2.0, p50: 2.2, p99: 2.4, bound: 2.0 },
    stale: 0,
  },
  oneAckNearest: {
    write: { min: 32.7, p50: 35.1, p99: 37.6, bound: 32.0 },
    read: { min: 2.0, p50: 2.2, p99: 2.4, bound: 2.0 },
    stale: 264,
  },
  oneAckQuorumRead: {
    write: { min: 32.7, p50: 35.1, p99: 37.6, bound: 32.0 },
    read: { min: 100.2, p50: 109.9, p99: 118.4, bound: 100.0 },
    stale: 0,
  },
} as const satisfies Record<RunId, RecordedRun>;

/** A stale count as a percentage of the reads, one decimal. */
export function stalePercent(stale: number): string {
  return ((stale / RECORDED.reads) * 100).toFixed(1);
}
