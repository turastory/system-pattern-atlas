import { describe, expect, it } from "vitest";

import {
  barShareAt,
  phaseAt,
  recorded,
  runTimeAt,
  SCENE_TIMING,
  SCENES,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
  timelineOf,
} from "@/entities/pattern/catalog/semi-sync-replication/simulation";
import { commit, MYSQL_DEFAULTS } from "@/snippets/semi-sync-replication/semiSync";

describe("the snippet's commit rule matches the recorded MySQL runs", () => {
  const settings = { ...MYSQL_DEFAULTS, timeoutMs: 2000 };

  it("waits out the timeout with both replicas paused, then stops waiting", () => {
    const first = commit(settings, true, [null, null]);
    expect(first).toMatchObject({ returnedAfterMs: 2000, operationalAfter: false });
    const recordedFirst = Number(
      recorded("mysql/timeout", "commit_ms", { value: undefined }).value,
    );
    expect(recordedFirst).toBeGreaterThanOrEqual(2000);
    expect(recordedFirst).toBeLessThan(2100);
    expect(commit(settings, false, [null, null]).returnedAfterMs).toBe(0);
    const timeline = timelineOf("timeout");
    for (const op of timeline.ops.slice(1)) expect(op.to - op.from).toBeLessThan(50);
    expect(
      recorded("mysql/timeout", "Rpl_semi_sync_source_status", { value: "OFF" }).tMs,
    ).toBeGreaterThan(timeline.ops[0]!.to);
  });

  it("waits for the second ack with wait_for_replica_count = 2 and one replica paused", () => {
    const two = { ...settings, waitForReplicaCount: 2 };
    expect(commit(two, true, [1, null])).toMatchObject({
      returnedAfterMs: 2000,
      acknowledged: false,
    });
    expect(commit(settings, true, [1, null])).toMatchObject({
      returnedAfterMs: 1,
      acknowledged: true,
    });
    expect(Number(recorded("mysql/wait-count/2", "commit_ms").value)).toBeGreaterThanOrEqual(2000);
    expect(Number(recorded("mysql/wait-count/1", "commit_ms").value)).toBeLessThan(50);
    expect(
      recorded("mysql/wait-count/2", "Rpl_semi_sync_source_status", { value: "OFF" }),
    ).toBeDefined();
  });

  it("adds the slowest awaited ack delay to each commit", () => {
    const base = Number(recorded("mysql/latency-delayed/async", "median_ms").value);
    const one = Number(recorded("mysql/latency-delayed/semisync-count-1", "median_ms").value);
    const two = Number(recorded("mysql/latency-delayed/semisync-count-2", "median_ms").value);
    // Acks leave r1 5 ms late and r2 10 ms late.
    expect(commit(settings, true, [5, 10]).returnedAfterMs).toBe(5);
    expect(commit({ ...settings, waitForReplicaCount: 2 }, true, [5, 10]).returnedAfterMs).toBe(10);
    expect(one - base).toBeGreaterThan(5);
    expect(one - base).toBeLessThan(10);
    expect(two - base).toBeGreaterThan(10);
    expect(two - base).toBeLessThan(15);
  });

  it("shows the row to other sessions before the ack only with AFTER_COMMIT", () => {
    expect(recorded("mysql/visibility/AFTER_COMMIT", "read_on_source").value).toBe("visible");
    expect(recorded("mysql/visibility/AFTER_SYNC", "read_on_source").value).toBe("not visible");
    const paused = [1500, 1500];
    expect(
      commit({ ...settings, waitPoint: "AFTER_COMMIT" }, true, paused).visibleAfterMs,
    ).toBeLessThan(500);
    expect(commit(settings, true, paused).visibleAfterMs).toBeGreaterThan(500);
  });
});

describe("semi-sync-replication scenes", () => {
  it("draws each timeline inside its window", () => {
    for (const scene of Object.values(SCENES)) {
      if (scene.kind !== "timeline") continue;
      for (const op of scene.ops) {
        expect(op.from, `${scene.id} ${op.id}`).toBeGreaterThanOrEqual(scene.startMs);
        expect(op.to, `${scene.id} ${op.id}`).toBeLessThanOrEqual(scene.endMs);
        expect(op.to).toBeGreaterThan(op.from);
      }
      for (const lane of [...scene.ops, ...scene.bands, ...scene.marks].map((item) => item.lane))
        expect(scene.lanes).toContain(lane);
    }
  });

  it("loses the acknowledged commits only without semisync", () => {
    expect(timelineOf("asyncCut").marks[0]).toMatchObject({ id: "ackedRows", value: "0" });
    const afterSync = timelineOf("afterSyncCut");
    expect(afterSync.ops[0]).toMatchObject({ result: "lost" });
    expect(afterSync.marks.map((mark) => mark.value)).toEqual(["0", "1"]);
  });

  it("orders the bars by how long each setting waits", () => {
    for (const id of ["mysqlDelayed", "pgDelayed"] as const) {
      const scene = SCENES[id];
      if (scene.kind !== "bars") throw new Error(id);
      const waits = scene.bars.map((bar) => bar.medianMs);
      expect(waits[0]).toBeLessThan(waits[1]!);
      expect(waits.at(-1)).toBe(Math.max(...waits));
    }
  });

  it("keeps the PostgreSQL commit waiting until the standby returns", () => {
    const hang = timelineOf("pgHang");
    const [write] = hang.ops;
    expect(write!.to).toBeGreaterThanOrEqual(hang.bands[0]!.to);
    expect(write!.to - write!.from).toBeGreaterThan(4900);
  });

  it("replays and holds the loop", () => {
    const scene = timelineOf("timeout");
    expect(runTimeAt(scene, 0)).toBe(scene.startMs);
    expect(runTimeAt(scene, SCENE_TIMING.playMs + 500)).toBe(scene.endMs);
    expect(phaseAt(scene.ops[0]!, scene.startMs)).toBe("pending");
    expect(phaseAt(scene.ops[0]!, scene.endMs)).toBe("done");
    expect(barShareAt(SCENE_TIMING.playMs)).toBe(1);
    const loop = (SCENE_TIMING.playMs + SCENE_TIMING.holdMs) / 1000;
    expect(loop).toBeGreaterThanOrEqual(3);
    expect(loop).toBeLessThanOrEqual(9);
  });

  it("loops the timeout run on the card and holds its end", () => {
    expect(THUMBNAIL_SCENE).toBe("timeout");
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(6200);
    expect(THUMBNAIL_SCENARIO.stillAtMs).toBeGreaterThan(THUMBNAIL_SCENARIO.playMs);
  });
});
