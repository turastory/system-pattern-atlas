import { describe, expect, it } from "vitest";

import {
  CUSTOMERS,
  DEFAULT_PARAMS,
  replay,
  ShuffleShardingSimulation,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
} from "@/entities/pattern/catalog/shuffle-sharding/simulation";

const run = (change: Partial<SimulationParams>, ms = 6_500) =>
  replay({ ...DEFAULT_PARAMS, ...change }, ms);

describe("shuffle sharding simulation", () => {
  it("deals 28 customers the 28 different hands of 2 out of 8 workers", () => {
    const sim = new ShuffleShardingSimulation();
    expect(new Set(sim.hands.map((hand) => hand.join())).size).toBe(CUSTOMERS);
    expect(sim.hands[DEFAULT_PARAMS.poisonCustomer]).toEqual([2, 5]);
  });

  it("puts 7 customers on each fixed shard of 2 workers", () => {
    const sim = new ShuffleShardingSimulation({ ...DEFAULT_PARAMS, sharding: "fixed" });
    expect(sim.hands.slice(14, 21).every((hand) => hand.join() === "4,5")).toBe(true);
    expect(sim.hands[DEFAULT_PARAMS.poisonCustomer]).toEqual([4, 5]);
  });

  it("crashes the whole shared fleet one worker at a time without isolation", () => {
    const sim = run({ sharding: "none" });
    expect(sim.crashes.map((c) => c.at)).toEqual([1300, 1900, 2500, 3100, 3700, 4300, 4900, 5500]);
    // Retries keep everyone answered until the last worker falls.
    expect(run({ sharding: "none" }, 5_000).counts()).toEqual({
      ok: 0,
      retried: 28,
      partial: 0,
      down: 0,
    });
    expect(sim.counts()).toEqual({ ok: 0, retried: 0, partial: 0, down: 28 });
  });

  it("takes down one fixed shard, a quarter of the customers", () => {
    const sim = run({ sharding: "fixed" });
    expect(sim.crashes).toEqual([
      { at: 1300, worker: 4 },
      { at: 1900, worker: 5 },
    ]);
    expect(sim.counts()).toEqual({ ok: 21, retried: 0, partial: 0, down: 7 });
  });

  it("leaves 12 customers half failing when clients don't retry", () => {
    const sim = run({ isClientRetryEnabled: false });
    expect(sim.crashes.map((c) => c.worker)).toEqual([2, 5]);
    expect(sim.counts()).toEqual({ ok: 15, retried: 0, partial: 12, down: 1 });
    // A customer sharing one worker fails every other request.
    const sharing = sim.hands.findIndex((hand) => hand.join() === "2,3");
    expect(sim.outcomes[sharing]?.slice(-6).filter((o) => o === "failed")).toHaveLength(3);
  });

  it("isolates the poison customer alone when clients retry within the hand", () => {
    const sim = run({});
    expect(sim.counts()).toEqual({ ok: 15, retried: 12, partial: 0, down: 1 });
    expect(sim.customerState(DEFAULT_PARAMS.poisonCustomer)).toBe("down");
    // The poison request reaches nothing once both of its workers are down.
    expect(sim.shots).toHaveLength(2);
  });

  it("lets the poison customer reach every worker when crashed ones are replaced at once", () => {
    const sim = run({ replaceAfterMs: 300 });
    expect(sim.downCount()).toBe(8);
    expect(sim.crashes.at(-1)?.at).toBe(5500);
    expect(sim.counts()).toEqual({ ok: 0, retried: 0, partial: 0, down: 28 });
    // Until the last worker fell, the poison customer itself kept getting answers.
    expect(run({ replaceAfterMs: 300 }, 5_000).customerState(DEFAULT_PARAMS.poisonCustomer)).toBe(
      "retried",
    );
  });

  it("loops the thumbnail scenario: a red row against one red cell", () => {
    const fixed = replay(THUMBNAIL_SCENARIO.fixed, THUMBNAIL_SCENARIO.stillAtMs);
    const shuffle = replay(THUMBNAIL_SCENARIO.shuffle, THUMBNAIL_SCENARIO.stillAtMs);
    expect(fixed.counts().down).toBe(7);
    expect(shuffle.counts()).toEqual({ ok: 15, retried: 12, partial: 0, down: 1 });
  });
});
