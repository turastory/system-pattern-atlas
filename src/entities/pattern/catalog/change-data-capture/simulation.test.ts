import { describe, expect, it } from "vitest";

import {
  frameAt,
  RESTART_MS,
  runScenario,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
  type Trace,
} from "@/entities/pattern/catalog/change-data-capture/simulation";

const base: SimulationParams = THUMBNAIL_SCENARIO.params;

/** Topic as "op key @ binlog position", with * for a replayed record. */
function topicOf(trace: Trace): string[] {
  return trace.final.topic.map(
    (record) => `${record.op}${record.key}@${record.pos}${record.replayed ? "*" : ""}`,
  );
}

describe("change data capture simulation", () => {
  it("snapshots the rows, then streams each commit once without a crash", () => {
    const trace = runScenario({ ...base, crashAtMs: null });
    expect(topicOf(trace)).toEqual([
      "r1@900",
      "r2@900",
      "r3@900",
      "u1@1000",
      "c4@1100",
      "d3@1200",
      "tombstone3@1200",
      "u4@1300",
      "u1@1400",
    ]);
    expect(trace.final.counters.replayed).toBe(0);
    expect(trace.final.consumer.replica).toEqual(trace.final.table);
    expect(trace.final.table.map((row) => [row.id, row.price])).toEqual([
      [1, 15],
      [2, 20],
      [4, 45],
    ]);
  });

  it("resends what came after the recorded offset when the connector crashes (thumbnail)", () => {
    const trace = runScenario(base);
    // Kafka Connect recorded position 1100 at 3 s; the delete at 1200 went out at 3.4 s.
    expect(frameAt(trace, 3_450).connector.recorded).toEqual({ snapshotDone: true, pos: 1100 });
    expect(frameAt(trace, 3_600).connector.phase).toBe("down");
    expect(frameAt(trace, 3_500 + RESTART_MS).connector.phase).toBe("streaming");
    expect(topicOf(trace).slice(5)).toEqual([
      "d3@1200",
      "tombstone3@1200",
      "d3@1200*",
      "tombstone3@1200*",
      "u4@1300",
      "u1@1400",
    ]);
    expect(trace.final.counters).toMatchObject({ produced: 11, replayed: 2, crashes: 1 });
    // The replica skips the replayed delete by binlog position and still matches the table.
    expect(trace.final.consumer.skipped).toBe(1);
    expect(trace.mismatched).toEqual([]);
    const still = frameAt(trace, THUMBNAIL_SCENARIO.stillAtMs);
    expect(still.topic.filter((record) => record.replayed)).toHaveLength(2);
    expect(still.consumer.offset).toBe(still.topic.length);
  });

  it("loses nothing and replays nothing when the offset was recorded right before the crash", () => {
    const trace = runScenario({ ...base, offsetFlushIntervalMs: 500, crashAtMs: 3_700 });
    expect(trace.final.counters.replayed).toBe(0);
    expect(trace.mismatched).toEqual([]);
  });

  it("starts an unfinished snapshot over after a crash", () => {
    const trace = runScenario({ ...base, crashAtMs: 500 });
    expect(topicOf(trace).slice(0, 5)).toEqual([
      "r1@900",
      "r2@900",
      "r1@900*",
      "r2@900*",
      "r3@900",
    ]);
    expect(trace.final.consumer.skipped).toBe(2);
    expect(trace.mismatched).toEqual([]);
  });

  it("misses rows nobody changed when snapshot.mode is no_data", () => {
    const trace = runScenario({ ...base, snapshotMode: "no_data", crashAtMs: null });
    expect(topicOf(trace)[0]).toBe("u1@1000");
    expect(trace.mismatched).toEqual([2]);
  });

  it("sends no tombstone when tombstones.on.delete is false", () => {
    const trace = runScenario({ ...base, tombstonesOnDelete: false, crashAtMs: null });
    expect(trace.final.counters.tombstones).toBe(0);
    expect(trace.final.topic.some((record) => record.op === "tombstone")).toBe(false);
    expect(trace.mismatched).toEqual([]);
  });

  it("rejects a flush interval that is not a whole number of ticks", () => {
    expect(() => runScenario({ ...base, offsetFlushIntervalMs: 1_234 })).toThrow(
      "offset.flush.interval.ms",
    );
  });
});
