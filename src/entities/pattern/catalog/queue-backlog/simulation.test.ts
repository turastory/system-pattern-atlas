import { describe, expect, it } from "vitest";

import {
  BURST_PARAMS,
  QueueBacklogRun,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
} from "@/entities/pattern/catalog/queue-backlog/simulation";

const steady: SimulationParams = {
  arrivalPerSecond: 50,
  serviceMs: 10,
  consumers: 1,
  order: "fifo",
  random: false,
  seed: 1,
  horizonMs: 5000,
};

describe("queue backlog simulation", () => {
  it("keeps the queue empty when evenly spaced arrivals stay under the processing rate", () => {
    const run = new QueueBacklogRun(steady);
    expect(run.peakQueue()).toBe(0);
    expect(run.totals().late).toBe(0);
  });

  it("satisfies Little's law on random arrivals", () => {
    for (const seed of [1, 2, 3]) {
      const run = new QueueBacklogRun({ ...steady, random: true, seed, arrivalPerSecond: 90 });
      const { inSystem, arrivalPerSecond, timeInSystemMs } = run.little(5000);
      expect(inSystem).toBeCloseTo((arrivalPerSecond * timeInSystemMs) / 1000, 0);
    }
  });

  it("waits longer as utilization nears 1", () => {
    const half = new QueueBacklogRun({ ...steady, random: true, seed: 2, horizonMs: 6000 });
    const busy = new QueueBacklogRun({
      ...steady,
      random: true,
      seed: 1,
      arrivalPerSecond: 90,
      horizonMs: 6000,
    });
    expect(busy.little(6000).timeInSystemMs).toBeGreaterThan(4 * half.little(6000).timeInSystemMs);
  });

  it("drains a burst only at the spare rate", () => {
    const run = new QueueBacklogRun(BURST_PARAMS);
    expect(run.peakQueue()).toBeGreaterThanOrEqual(200);
    expect(run.recoveredAt(2000)).toBe(11_950);
    const slack = new QueueBacklogRun({ ...BURST_PARAMS, arrivalPerSecond: 50 });
    expect(slack.recoveredAt(2000)).toBe(5_980);
  });

  it("finishes every message late between 2.5 s and 8 s with a 1 s deadline", () => {
    const run = new QueueBacklogRun(BURST_PARAMS);
    expect(run.outcomesBetween(2500, 8000)).toEqual({ onTime: 0, late: 550, dropped: 0 });
    expect(run.totals().late).toBe(559);
  });

  it("drops expired messages with a TTL and none finish late", () => {
    const run = new QueueBacklogRun({ ...BURST_PARAMS, ttlMs: 900 });
    expect(run.totals()).toMatchObject({ late: 0, dropped: 111 });
    expect(run.recoveredAt(2000)).toBe(6_400);
  });

  it("serves new messages first in lifo order", () => {
    const run = new QueueBacklogRun({ ...BURST_PARAMS, ttlMs: 900, order: "lifo" });
    expect(run.totals()).toMatchObject({ late: 0, dropped: 184 });
    expect(run.oldestAge(3000)).toBe(0);
    expect(run.recoveredAt(2000)).toBe(2_814);
  });

  it("recovers sooner after scaling out to 2 consumers", () => {
    const run = new QueueBacklogRun({ ...BURST_PARAMS, scaleOut: { atMs: 3000, consumers: 2 } });
    expect(run.processRate(3000)).toBe(200);
    expect(run.recoveredAt(2000)).toBe(4_489);
    expect(run.totals().late).toBe(220);
  });

  it("loops the burst on the card, still backed up at the reduced-motion frame", () => {
    const run = new QueueBacklogRun(THUMBNAIL_SCENARIO.params);
    expect(run.queueLength(THUMBNAIL_SCENARIO.stillAtMs)).toBeGreaterThan(100);
    expect(run.oldestAge(THUMBNAIL_SCENARIO.stillAtMs)).toBeGreaterThan(1000);
  });
});
