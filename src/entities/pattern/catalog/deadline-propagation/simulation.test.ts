import { describe, expect, it } from "vitest";

import {
  DeadlineSimulation,
  HEALTHY,
  replayThumbnail,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
} from "@/entities/pattern/catalog/deadline-propagation/simulation";
import { parseGrpcTimeout } from "@/snippets/deadline-propagation/deadline";

const base: SimulationParams = THUMBNAIL_SCENARIO.base;
const SLOW = { slowFactor: 10 };

function run(params: Partial<SimulationParams>, ms: number, fault = HEALTHY) {
  const simulation = new DeadlineSimulation({ ...base, ...params });
  simulation.advance(ms, fault);
  return simulation;
}

describe("deadline propagation simulation", () => {
  it("answers every request in time when the chain is healthy, with or without propagation", () => {
    for (const propagate of [false, true]) {
      const simulation = run({ propagate }, 10_000);
      expect(simulation.client).toEqual({ success: 197, timedOut: 0, lateReplies: 0 });
      expect(simulation.wastedMs).toBe(0);
    }
  });

  it("forwards less time at every hop: what is left minus reserveMs", () => {
    const simulation = new DeadlineSimulation({ ...base, propagate: true });
    const sent = new Map<number, number[]>();
    for (let tick = 0; tick < 200; tick++) {
      simulation.advance(10);
      for (const call of simulation.calls) {
        if (call.stage !== "transit" || call.header === null) continue;
        sent.set(call.hop, [...(sent.get(call.hop) ?? []), parseGrpcTimeout(call.header)]);
      }
    }
    expect(Math.max(...sent.get(0)!)).toBe(600);
    expect(Math.max(...sent.get(1)!)).toBeLessThanOrEqual(600 - 20 - 20);
    expect(Math.max(...sent.get(2)!)).toBeLessThanOrEqual(600 - 2 * (20 + 20));
  });

  describe("thumbnail: C slows down 10x from 2 s to 5 s", () => {
    it("without propagation, C spends its workers on requests the client gave up on", () => {
      const simulation = replayThumbnail(false, 5000);
      expect(simulation.client).toEqual({ success: 43, timedOut: 46, lateReplies: 22 });
      expect(simulation.hopCounters[2]).toMatchObject({ wastedMs: 8170, dropped: 0, cancelled: 0 });
      expect(simulation.queues[2]).toHaveLength(30);
    });

    it("with propagation, C stops work at the deadline and wastes none", () => {
      const simulation = replayThumbnail(true, 5000);
      expect(simulation.client).toEqual({ success: 43, timedOut: 46, lateReplies: 1 });
      expect(simulation.hopCounters[2]).toMatchObject({ wastedMs: 0, cancelled: 45 });
      expect(simulation.queues[2]).toHaveLength(6);
    });

    it("recovers once C is fast again, a little sooner with propagation", () => {
      expect(replayThumbnail(false, 8000).client.success).toBe(101);
      expect(replayThumbnail(true, 8000).client.success).toBe(108);
      expect(replayThumbnail(false, 8000).wastedMs).toBe(10_290);
      expect(replayThumbnail(true, 8000).wastedMs).toBe(0);
    });
  });

  it("does not call the next hop when the budget is spent", () => {
    const simulation = run({ propagate: true, timeoutMs: 40 }, 2000);
    expect(simulation.hopCounters[0]).toMatchObject({ completed: 40, dropped: 40 });
    expect(simulation.hopCounters[1]?.completed).toBe(0);
    expect(simulation.hopCounters[2]?.completed).toBe(0);
  });

  describe("clock skew at C", () => {
    it("drops every request when C's clock is 600 ms ahead and the deadline is absolute", () => {
      const simulation = run({ propagate: true, header: "absolute", clockSkewMs: 600 }, 10_000);
      expect(simulation.client.success).toBe(0);
      expect(simulation.hopCounters[2]).toMatchObject({ completed: 0, dropped: 199 });
    });

    it("is unaffected when the deadline travels as grpc-timeout", () => {
      const simulation = run({ propagate: true, clockSkewMs: 600 }, 10_000);
      expect(simulation.client).toEqual({ success: 197, timedOut: 0, lateReplies: 0 });
    });

    it("keeps working past the deadline when C's clock is behind and the deadline is absolute", () => {
      const behind = run({ propagate: true, header: "absolute", clockSkewMs: -300 }, 5000, SLOW);
      const relative = run({ propagate: true, clockSkewMs: -300 }, 5000, SLOW);
      expect(behind.hopCounters[2]!.wastedMs).toBeGreaterThan(0);
      expect(relative.hopCounters[2]!.wastedMs).toBe(0);
    });
  });
});
