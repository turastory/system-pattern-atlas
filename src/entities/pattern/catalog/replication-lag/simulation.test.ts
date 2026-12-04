import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/replication-lag/recordedRuns";
import {
  catchUpSeconds,
  eventAt,
  peakOf,
  sampleAt,
  SCENE_IDS,
  sceneSpec,
  sceneStateAt,
  seriesOf,
  SPEED,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/replication-lag/simulation";

const value = (key: string) => RECORDED.values[key];

describe("replication lag recorded cases", () => {
  it("ran r1 without feedback and r2 with it, both with a 5 s streaming delay limit", () => {
    expect(value("postgresql/setup/r1/hot_standby_feedback")).toBe("off");
    expect(value("postgresql/setup/r2/hot_standby_feedback")).toBe("on");
    expect(value("postgresql/setup/r1/max_standby_streaming_delay")).toBe("5s");
    expect(value("mysql/setup/replica/replica_parallel_workers")).toBe("4");
  });

  it("keeps replay_lag at a few ms under steady commits", () => {
    expect(peakOf(seriesOf(RECORDED, "postgresql/steady/r1/replay_lag_ms"))).toBeLessThan(20);
  });

  it("shows NULL replay_lag on an idle primary while the standby's replay timestamp ages", () => {
    const lag = seriesOf(RECORDED, "postgresql/idle/r1/replay_lag_ms").samples;
    expect(lag.at(-1)?.v).toBeNull();
    const bytes = seriesOf(RECORDED, "postgresql/idle/r1/replay_bytes").samples;
    expect(bytes.every((sample) => sample.v === 0)).toBe(true);
    expect(peakOf(seriesOf(RECORDED, "postgresql/idle/r1/since_last_replay_ms"))).toBeGreaterThan(
      10_000,
    );
  });

  it("keeps MySQL's lag at 0 until the big transaction commits, then jumps", () => {
    const series = seriesOf(RECORDED, "mysql/big-tx/replica/seconds_behind_source");
    const begin = eventAt(RECORDED, "mysql/big-tx", "begin").t;
    const commit = eventAt(RECORDED, "mysql/big-tx", "commit").t;
    const during = series.samples.filter((sample) => sample.t > begin && sample.t < commit);
    expect(during.every((sample) => sample.v === 0)).toBe(true);
    expect(peakOf(series)).toBeGreaterThanOrEqual(5);
  });

  it("streams PostgreSQL WAL during the big transaction and catches up right after", () => {
    const commit = eventAt(RECORDED, "postgresql/big-tx", "commit").t;
    expect(peakOf(seriesOf(RECORDED, "postgresql/big-tx/r1/replay_bytes"))).toBeGreaterThan(1e6);
    expect(sampleAt(seriesOf(RECORDED, "postgresql/big-tx/r1/replay_bytes"), commit + 500)?.v).toBe(
      0,
    );
  });

  it("cancels the r1 query after about 5 s of stalled replay", () => {
    const vacuum = eventAt(RECORDED, "postgresql/conflict", "vacuum");
    expect(vacuum.note).toContain("50000 removed");
    const canceled = eventAt(RECORDED, "postgresql/conflict", "query-canceled");
    expect(canceled.note).toContain("conflict with recovery");
    expect(canceled.t - vacuum.t).toBeGreaterThan(5_000);
    expect(peakOf(seriesOf(RECORDED, "postgresql/conflict/r1/replay_lag_ms"))).toBeGreaterThan(
      4_500,
    );
  });

  it("keeps the dead rows instead with feedback on, and the query finishes", () => {
    expect(eventAt(RECORDED, "postgresql/feedback", "vacuum").note).toContain("0 removed");
    eventAt(RECORDED, "postgresql/feedback", "query-done");
    expect(eventAt(RECORDED, "postgresql/feedback", "vacuum-again").note).toContain(
      "50000 removed",
    );
    expect(peakOf(seriesOf(RECORDED, "postgresql/feedback/r2/replay_lag_ms"))).toBeLessThan(100);
  });

  it("catches up faster with more applier workers", () => {
    expect(catchUpSeconds(RECORDED, "1")).toBeGreaterThan(catchUpSeconds(RECORDED, "4"));
    expect(catchUpSeconds(RECORDED, "4")).toBeGreaterThan(catchUpSeconds(RECORDED, "16"));
  });

  it("draws every scene inside its axes and loops it in 3 to 9 s", () => {
    for (const id of SCENE_IDS) {
      const spec = sceneSpec(RECORDED, id);
      const loop = spec.spanMs / SPEED[id];
      expect(loop, id).toBeGreaterThanOrEqual(3_000);
      expect(loop, id).toBeLessThanOrEqual(9_000);
      const end = sceneStateAt(RECORDED, spec, spec.spanMs);
      for (const line of end.lines) {
        expect(line.started, `${id} ${line.line.key}`).toBe(true);
        for (const [t, v] of line.points) {
          expect(t).toBeLessThanOrEqual(spec.spanMs);
          if (v !== null) expect(v, `${id} ${t}`).toBeLessThanOrEqual(spec.max);
        }
      }
    }
  });

  it("shows nothing before a scene starts and the latest mark as it plays", () => {
    const spec = sceneSpec(RECORDED, "conflict");
    expect(sceneStateAt(RECORDED, spec, 0).lastMark).toBeNull();
    expect(sceneStateAt(RECORDED, spec, spec.spanMs).lastMark?.name).toBe("query-canceled");
  });

  it("loops the conflict case on the card", () => {
    expect(THUMBNAIL_SCENARIO.scene).toBe("conflict");
    expect(THUMBNAIL_SCENARIO.periodMs).toBeGreaterThan(THUMBNAIL_SCENARIO.stillAtMs);
  });
});
