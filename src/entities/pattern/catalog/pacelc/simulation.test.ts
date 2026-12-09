import { describe, expect, it } from "vitest";

import { runTimeAt, SCENE_END_MS, SCENES } from "@/entities/pattern/catalog/pacelc/simulation";

const latency = (op: { invokedAt: number; respondedAt?: number; ackedAt?: number }) =>
  (op.respondedAt ?? op.ackedAt ?? 0) - op.invokedAt;

describe("pacelc scenes", () => {
  it("replicates each write to B after 15 ms and to C after 60 ms", () => {
    expect(SCENES.replicate.writes.map((write) => write.appliedAt)).toEqual([
      [1, 16, 61],
      [151, 166, 211],
    ]);
    expect(SCENES.replicate.reads).toEqual([]);
  });

  it("reads the near replica in 2 ms and misses half the writes asynchronously", () => {
    const run = SCENES.asyncNearest;
    expect(run.writes.map(latency)).toEqual([2, 2]);
    expect(run.reads.map(latency)).toEqual([2, 2, 2, 2]);
    expect(run.reads.map((read) => read.stale)).toEqual([true, false, true, false]);
  });

  it("reads fresh from the leader in 120 ms", () => {
    const run = SCENES.asyncLeader;
    expect(run.reads.map(latency)).toEqual([120, 120, 120, 120]);
    expect(run.reads.some((read) => read.stale)).toBe(false);
  });

  it("waits 122 ms per write when every follower must apply it, then reads fresh nearby", () => {
    const run = SCENES.syncAllNearest;
    expect(run.writes.map(latency)).toEqual([122, 122]);
    expect(run.reads.map(latency)).toEqual([2, 2, 2, 2]);
    expect(run.reads.some((read) => read.stale)).toBe(false);
  });

  it("waits for one follower and reads two replicas, with no stale read", () => {
    const run = SCENES.quorum;
    expect(run.writes.map(latency)).toEqual([32, 32]);
    expect(run.reads.map(latency)).toEqual([100, 100, 100, 100]);
    expect(run.reads.map((read) => read.version)).toEqual([1, 1, 2, 2]);
    expect(run.reads.some((read) => read.stale)).toBe(false);
  });

  it("fits every scene in the drawn window", () => {
    for (const run of Object.values(SCENES)) {
      for (const read of run.reads) expect(read.respondedAt).toBeLessThanOrEqual(SCENE_END_MS);
      for (const write of run.writes) expect(write.ackedAt).toBeLessThanOrEqual(SCENE_END_MS);
    }
    expect(runTimeAt(0)).toBe(0);
    expect(runTimeAt(1e9)).toBe(SCENE_END_MS);
  });
});
