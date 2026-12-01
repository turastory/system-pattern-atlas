import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  inFlightAt,
  outcomeTable,
  READ_REPAIRS,
  REPLICATION_DELAYS_MS,
  run,
  seriesUntil,
  stateAt,
  THUMBNAIL_SCENARIO,
  type Params,
} from "@/entities/pattern/catalog/eventual-consistency/simulation";

const at = (params: Partial<Params>): Params => ({ ...DEFAULT_PARAMS, ...params });

/** Compact read log: time, client, replicas asked, value, then S stale / N non-monotonic / R missed own write. */
function log(params: Params): string {
  return run(params)
    .reads.map(
      (read) =>
        `${read.at}${read.client}:${read.contacted.join("")}=${read.value}` +
        `${read.stale ? "S" : ""}${read.nonMonotonic ? "N" : ""}${read.missedOwnWrite ? "R" : ""}`,
    )
    .join(" ");
}

describe("eventual consistency simulation", () => {
  it("pins every consistency pair at 600 ms with blocking read repair", () => {
    expect(
      outcomeTable(600, "BLOCKING").map((row) => ({
        pair: `${row.writeConsistency}/${row.readConsistency}`,
        overlapping: row.overlapping,
        firstAckAt: row.firstAckAt,
        convergedAt: row.convergedAt,
        ...row.counters,
      })),
    ).toEqual([
      {
        pair: "ONE/ONE",
        overlapping: false,
        firstAckAt: 300,
        convergedAt: 3_100,
        reads: 26,
        staleReads: 9,
        nonMonotonicReads: 2,
        missedOwnWrites: 1,
        linearizabilityViolations: 9,
        repairs: 0,
      },
      {
        pair: "ONE/QUORUM",
        overlapping: false,
        firstAckAt: 300,
        convergedAt: 2_100,
        reads: 26,
        staleReads: 1,
        nonMonotonicReads: 0,
        missedOwnWrites: 0,
        linearizabilityViolations: 1,
        repairs: 4,
      },
      {
        pair: "QUORUM/ONE",
        overlapping: false,
        firstAckAt: 900,
        convergedAt: 3_100,
        reads: 26,
        staleReads: 2,
        nonMonotonicReads: 2,
        missedOwnWrites: 1,
        linearizabilityViolations: 5,
        repairs: 0,
      },
      {
        pair: "QUORUM/QUORUM",
        overlapping: true,
        firstAckAt: 900,
        convergedAt: 2_100,
        reads: 26,
        staleReads: 0,
        nonMonotonicReads: 0,
        missedOwnWrites: 0,
        linearizabilityViolations: 0,
        repairs: 3,
      },
    ]);
  });

  it("keeps QUORUM/QUORUM free of anomalies at every delay while read repair blocks", () => {
    for (const replicationDelayMs of REPLICATION_DELAYS_MS) {
      const row = outcomeTable(replicationDelayMs, "BLOCKING").find(
        (entry) => entry.writeConsistency === "QUORUM" && entry.readConsistency === "QUORUM",
      );
      expect(row?.counters).toMatchObject({
        staleReads: 0,
        nonMonotonicReads: 0,
        missedOwnWrites: 0,
        linearizabilityViolations: 0,
      });
    }
  });

  it("lets quorum reads go back in time without read repair, though none is stale", () => {
    // R + W > N alone: a read during the write sees v1 on r1, a later read asks r2 and r3.
    const trace = run(
      at({
        writeConsistency: "QUORUM",
        readConsistency: "QUORUM",
        replicationDelayMs: 1_200,
        readRepair: "NONE",
      }),
    );
    expect(trace.final.counters).toMatchObject({
      staleReads: 0,
      nonMonotonicReads: 4,
      linearizabilityViolations: 4,
      repairs: 0,
    });
    const back = trace.reads.find((read) => read.nonMonotonic);
    expect(back).toMatchObject({ at: 1_200, client: "B", contacted: ["r2", "r3"], value: "v0" });
    // The write was not acknowledged yet (ack at 1500), so the read is not stale, only going back.
    expect(trace.writes[0]?.ackAt).toBe(1_500);
  });

  it("shows stale reads, a step back and a missed own write at ONE/ONE", () => {
    expect(log(at({}))).toBe(
      "150A:r1=v0 300B:r2=v0S 400writer:r3=v0SR 450A:r2=v0S 600B:r3=v0S 750A:r3=v0S " +
        "900B:r1=v1 1050A:r1=v1 1200B:r2=v1 1350A:r2=v1 1500B:r3=v1 1650A:r3=v1 1800B:r1=v1 " +
        "1950A:r1=v2 2000writer:r1=v2 2100B:r2=v1S 2250A:r2=v1SN 2400B:r3=v1S 2550A:r3=v1SN " +
        "2700B:r1=v2 2850A:r1=v2 3000B:r2=v2 3150A:r2=v2 3300B:r3=v2 3450A:r3=v2 3600B:r1=v2",
    );
  });

  it("does not give read your writes with QUORUM writes and ONE reads", () => {
    const writerReads = run(at({ writeConsistency: "QUORUM" })).reads.filter(
      (read) => read.client === "writer",
    );
    expect(writerReads[0]).toMatchObject({
      at: 1_000,
      contacted: ["r3"],
      value: "v0",
      missedOwnWrite: true,
    });
  });

  it("delivers the replication messages at the same times whatever the consistency level", () => {
    for (const readRepair of READ_REPAIRS) {
      const lastApply = outcomeTable(600, readRepair).map(
        (row) =>
          run(
            at({
              writeConsistency: row.writeConsistency,
              readConsistency: row.readConsistency,
              readRepair,
            }),
          ).lastApplyAt,
      );
      expect(new Set(lastApply)).toEqual(new Set([3_100]));
    }
    // Without read repair, nothing else moves data, so convergence waits for r3.
    expect(outcomeTable(600, "NONE").map((row) => row.convergedAt)).toEqual([
      3_100, 3_100, 3_100, 3_100,
    ]);
  });

  it("gives the stage the state per tick", () => {
    const trace = run(at({}));
    expect(stateAt(trace, 0).state.phase).toBe("idle");
    const mid = stateAt(trace, 1_000).state;
    expect(mid.phase).toBe("replicating");
    expect([mid.replicas.r1.value, mid.replicas.r2.value, mid.replicas.r3.value]).toEqual([
      "v1",
      "v1",
      "v0",
    ]);
    expect(mid.acked).toEqual(["v1"]);
    expect(inFlightAt(trace, 1_000)).toEqual([
      { value: "v1", to: "r3", sentAt: 200, arrivesAt: 1_500 },
    ]);
    expect(stateAt(trace, trace.endsAt).state.phase).toBe("converged");
    expect(seriesUntil(trace, 500).writer.map((read) => read.value)).toEqual(["v0"]);
  });

  it("replays the thumbnail lanes", () => {
    const [eventual, quorum] = THUMBNAIL_SCENARIO.lanes.map((lane) => run(lane));
    const stepsBack = (trace: ReturnType<typeof run>) =>
      trace.reads.filter((read) => read.nonMonotonic || read.missedOwnWrite).length;
    expect(stepsBack(eventual!)).toBe(3);
    expect(stepsBack(quorum!)).toBe(0);
    for (const trace of [eventual!, quorum!]) {
      expect(trace.endsAt).toBeLessThanOrEqual(THUMBNAIL_SCENARIO.stillAtMs);
      expect(stateAt(trace, THUMBNAIL_SCENARIO.stillAtMs).state.phase).toBe("converged");
    }
    expect(THUMBNAIL_SCENARIO.stillAtMs).toBeLessThan(THUMBNAIL_SCENARIO.periodMs);
  });

  it("is deterministic", () => {
    expect(run(at({ replicationDelayMs: 1_200 }))).toEqual(run(at({ replicationDelayMs: 1_200 })));
  });
});
