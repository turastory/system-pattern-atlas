import { describe, expect, it } from "vitest";

import {
  BEHIND_RUNS,
  flushMarks,
  lag,
  p50,
  parseFlushNote,
  pendingAt,
  recorded,
  runRows,
  runTimeAt,
  SCENE_TIMING,
  THUMBNAIL_END_MS,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/write-behind/simulation";

describe("write-behind scenes", () => {
  it("writes one row per write when every write waits for PostgreSQL", () => {
    const scene = BEHIND_RUNS.through;
    expect(scene.acks).toHaveLength(200);
    expect(scene.rowsWritten).toBe(200);
    expect(scene.statements).toBe(200);
    expect(scene.queue.every((point) => point.pending === 0)).toBe(true);
    expect(recorded(scene.run, "db_reads").value).toBe("fresh 200, stale 0");
  });

  it("acknowledges faster and coalesces writes in a buffer", () => {
    const scene = BEHIND_RUNS.buffer;
    expect(Number(p50(scene.run))).toBeLessThan(Number(p50(BEHIND_RUNS.through.run)));
    expect(scene.rowsWritten).toBeLessThan(scene.acks.length);
    expect(scene.flushes.reduce((sum, flush) => sum + flush.rows, 0)).toBe(scene.rowsWritten);
    expect(scene.statements).toBe(scene.flushes.length);
    expect(recorded(scene.run, "db_reads").value).toBe("fresh 0, stale 200");
    expect(lag(scene.run).max).toBeLessThan(600);
    expect(scene.lost).toBe(0);
  });

  it("loses the acknowledged writes after the last flush when the app is killed", () => {
    const scene = BEHIND_RUNS.kill;
    const last = scene.flushes[scene.flushes.length - 1]!;
    expect(scene.killedAt).toBeGreaterThan(last.at);
    expect(scene.lost).toBe(scene.acks.length - last.upto);
    expect(pendingAt(scene.acks, scene.flushes, scene.endMs)).toBe(scene.lost);
    expect(recorded(scene.run, "newer_than_db").value).toBe("10");
  });

  it("loses nothing when the queue is a Redis stream and the app restarts", () => {
    const scene = BEHIND_RUNS.stream;
    expect(scene.lost).toBe(0);
    expect(scene.restartedAt).toBeGreaterThan(scene.killedAt!);
    expect(recorded(scene.run, "queue").value).toBe("pending 0, lag 14");
    const entries = scene.flushes.reduce((sum, flush) => sum + (flush.entries ?? 0), 0);
    expect(entries).toBe(201);
    const beforeKill = scene.acks.filter((ack) => ack.at < scene.killedAt!);
    const restartedFrom = Number(
      /v(\d+)\.\./.exec(recorded(scene.run, "event", "app", "restarted").note)![1],
    );
    expect(restartedFrom).toBe(beforeKill.length + 1);
    expect(pendingAt(scene.acks, scene.flushes, scene.endMs)).toBe(0);
  });

  it("parses flush notes and merges close flushes", () => {
    expect(parseFlushNote("upto v63, entries 29")).toEqual({ upto: 63, entries: 29 });
    expect(parseFlushNote("upto v34")).toEqual({ upto: 34 });
    expect(
      flushMarks([
        { at: 0, rows: 10, upto: 1 },
        { at: 20, rows: 2, upto: 2 },
        { at: 500, rows: 10, upto: 3 },
      ]),
    ).toEqual([
      { at: 0, rows: 12 },
      { at: 500, rows: 10 },
    ]);
  });

  it("plays each run over the loop and ends the thumbnail after a flush", () => {
    for (const scene of Object.values(BEHIND_RUNS)) {
      expect(runTimeAt(scene, SCENE_TIMING.playMs + 1)).toBe(scene.endMs);
      for (const ack of scene.acks) expect(ack.at, scene.id).toBeGreaterThan(0);
      expect(runRows(scene.run).length).toBeGreaterThan(0);
    }
    expect(THUMBNAIL_END_MS).toBeLessThan(BEHIND_RUNS.buffer.endMs);
    const { acks, flushes } = BEHIND_RUNS.buffer;
    expect(pendingAt(acks, flushes, THUMBNAIL_END_MS)).toBeLessThan(
      pendingAt(acks, flushes, flushes[2]!.at - 1) / 2,
    );
    expect(THUMBNAIL_SCENARIO.stillAtMs).toBeGreaterThan(THUMBNAIL_SCENARIO.playMs);
  });
});
