import { describe, expect, it } from "vitest";

import {
  cacheOf,
  countUntil,
  p50,
  recorded,
  runRows,
  runTimeAt,
  SCENE_TIMING,
  staleUpToMs,
  THUMBNAIL_END_MS,
  THUMBNAIL_SCENARIO,
  WRITE_RUNS,
} from "@/entities/pattern/catalog/write-through/simulation";

const writes = (run: string) => runRows(run).filter((row) => row.metric === "write");

describe("write-through scenes", () => {
  it("reads only old values when the app writes PostgreSQL alone", () => {
    const scene = WRITE_RUNS.dbOnly;
    expect(scene.writes).toHaveLength(100);
    expect(scene.staleReads).toHaveLength(100);
    expect(recorded(scene.run, "reads").value).toBe("fresh 0, stale 100");
    expect(scene.outcome).toBe("stale");
  });

  it("reads every new value with write-through, at a higher write latency", () => {
    const scene = WRITE_RUNS.sync;
    expect(scene.staleReads).toEqual([]);
    expect(writes(scene.run).every((row) => cacheOf(row) === "set")).toBe(true);
    expect(Number(p50(scene.run))).toBeGreaterThan(Number(p50(WRITE_RUNS.dbOnly.run)));
    expect(recorded(scene.run, "rows_written").value).toBe("100");
  });

  it("leaves every key stale when failed SETs keep the old value", () => {
    const scene = WRITE_RUNS.oomKeep;
    expect(writes(scene.run).filter((row) => cacheOf(row) === "stale")).toHaveLength(40);
    expect(scene.staleReads).toHaveLength(40);
    const stale = runRows(scene.run).filter((row) => row.metric === "stale_keys");
    expect(stale.map((row) => row.value)).toEqual(["10", "10"]);
    expect(scene.outcomeValue).toBe(10);
  });

  it("reads fresh values when failed SETs delete the key", () => {
    const scene = WRITE_RUNS.oomDelete;
    expect(writes(scene.run).filter((row) => cacheOf(row) === "deleted")).toHaveLength(40);
    expect(scene.staleReads).toEqual([]);
    expect(scene.outcome).toBe("fresh");
  });

  it("ends a bypassing write's stale values within about one TTL", () => {
    const scene = WRITE_RUNS.bypassTtl;
    const fresh = runRows(scene.run).filter((row) => row.metric === "fresh_again");
    expect(fresh).toHaveLength(10);
    expect(staleUpToMs(scene.run)).toBe(Math.max(...fresh.map((row) => Number(row.value))));
    expect(staleUpToMs(scene.run)).toBeLessThan(1000 + 100);
    expect(scene.spans).toHaveLength(1);
  });

  it("plays each run over the loop and keeps marks inside it", () => {
    const scene = WRITE_RUNS.sync;
    expect(runTimeAt(scene, 0)).toBe(0);
    expect(runTimeAt(scene, SCENE_TIMING.playMs + 500)).toBe(scene.endMs);
    expect(countUntil(scene.writes, scene.endMs)).toBe(100);
    expect(THUMBNAIL_END_MS).toBeLessThan(scene.endMs);
    expect(THUMBNAIL_SCENARIO.stillAtMs).toBeGreaterThan(THUMBNAIL_SCENARIO.playMs);
    for (const run of Object.values(WRITE_RUNS))
      for (const tick of run.ticks) {
        expect(tick.at, run.id).toBeGreaterThan(0);
        expect(tick.at, run.id).toBeLessThanOrEqual(run.endMs);
      }
  });
});
