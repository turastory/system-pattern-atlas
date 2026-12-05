import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/active-passive/recordedRuns";
import {
  failoverOf,
  outcomeOf,
  STANDBY_KINDS,
  timelineAt,
} from "@/entities/pattern/catalog/active-passive/simulation";

describe("active-passive recorded failovers", () => {
  it("detects after three missed probes and writes again after the promotion", () => {
    for (const kind of STANDBY_KINDS) {
      const run = failoverOf(RECORDED, kind);
      const misses = run.probes.filter((probe) => !probe.ok && probe.at <= run.detectedAt);
      expect(misses).toHaveLength(3);
      expect(run.probes.filter((probe) => probe.ok).every((probe) => probe.at < 100)).toBe(true);
      expect(run.detectedAt).toBeLessThan(run.promotedAt);
      expect(run.promotedAt).toBeLessThan(run.firstWriteAt);
    }
  });

  it("loses the writes after the backup on cold and none on the streaming standbys", () => {
    const cold = failoverOf(RECORDED, "cold");
    expect(cold.lost).toBeGreaterThan(0);
    expect(cold.lost).toBeLessThan(cold.acked);
    expect(failoverOf(RECORDED, "warm").lost).toBe(0);
    expect(failoverOf(RECORDED, "hot").lost).toBe(0);
  });

  it("gives the quarter-CPU warm standby less throughput than the hot one", () => {
    const warm = failoverOf(RECORDED, "warm");
    const hot = failoverOf(RECORDED, "hot");
    expect(warm.standbyCpus).toBe(0.25);
    expect(hot.standbyCpus).toBe(1);
    expect(warm.tpsAfter).toBeLessThan(warm.tpsBefore / 2);
    expect(hot.tpsAfter).toBeGreaterThan(warm.tpsAfter * 2);
  });

  it("steps through kill, misses, detection, promotion and writing", () => {
    const run = failoverOf(RECORDED, "hot");
    expect(timelineAt(run, -100).step).toBe("steady");
    expect(timelineAt(run, 10).primaryDown).toBe(true);
    expect(timelineAt(run, run.detectedAt).step).toBe("detected");
    expect(timelineAt(run, run.promotedAt).step).toBe("promoted");
    expect(timelineAt(run, run.firstWriteAt).step).toBe("writing");
  });

  it("ends the loss and capacity scenes as recorded", () => {
    expect(outcomeOf(RECORDED, "loss")).toBe("only-cold-lost");
    expect(outcomeOf(RECORDED, "capacity")).toBe("short-capacity");
  });
});
