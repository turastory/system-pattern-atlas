import { describe, expect, it } from "vitest";

import {
  BASE_PARAMS,
  BURST,
  replay,
  rpsAt,
  SUSTAINED,
} from "@/entities/pattern/catalog/queue-based-load-leveling/simulation";

const SCALING = { targetBacklog: 10, maxConsumers: 4, evaluateEveryMs: 1000, startupMs: 1000 };

describe("load leveling simulation", () => {
  it("follows the load steps", () => {
    expect([rpsAt(BURST, 0), rpsAt(BURST, 2500), rpsAt(BURST, 4000)]).toEqual([20, 80, 20]);
  });

  it("fails what the service can't take during the burst when called directly", () => {
    const sim = replay({ ...BASE_PARAMS, mode: "direct" }, 9000);
    expect(sim.counters).toMatchObject({ offered: 300, failed: 80, maxQueue: 0 });
  });

  it("absorbs the same burst in the queue and drains it by 8 s", () => {
    const peak = replay({ ...BASE_PARAMS, mode: "queue" }, 4000);
    expect(peak.queue.length).toBe(80);
    const drained = replay({ ...BASE_PARAMS, mode: "queue" }, 8000);
    expect(drained.queue.length).toBe(0);
    expect(drained.counters).toMatchObject({ failed: 0, maxWaitMs: 2000 });
  });

  it("grows the queue without end under sustained overload", () => {
    const lengths = [3000, 6000, 9000].map(
      (ms) => replay({ ...BASE_PARAMS, mode: "queue", load: SUSTAINED }, ms).queue.length,
    );
    expect(lengths).toEqual([59, 119, 179]);
  });

  it("nacks past x-max-length and keeps the wait under 1 s", () => {
    const sim = replay({ ...BASE_PARAMS, mode: "queue", load: SUSTAINED, maxLength: 40 }, 9000);
    expect(sim.counters).toMatchObject({ maxQueue: 40, rejected: 140, maxWaitMs: 980 });
    expect(sim.rate("rejected")).toBe(20);
  });

  it("adds consumers up to the maximum and drains the backlog", () => {
    const sim = replay({ ...BASE_PARAMS, mode: "queue", load: SUSTAINED, scaling: SCALING }, 9000);
    expect(sim.slots.length).toBe(4);
    expect(sim.queue.length).toBe(0);
    expect(sim.peakRate("processed")).toBe(80);
    expect(
      replay({ ...BASE_PARAMS, mode: "queue", load: SUSTAINED, scaling: SCALING }, 6000).queue
        .length,
    ).toBe(0);
  });
});
