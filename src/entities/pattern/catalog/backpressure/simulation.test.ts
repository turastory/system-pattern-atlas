import { describe, expect, it } from "vitest";

import {
  BackpressureSimulation,
  BASE_PARAMS,
  replay,
  type Mode,
  type SimulationParams,
} from "@/entities/pattern/catalog/backpressure/simulation";

const run = (mode: Mode, extra: Partial<SimulationParams> = {}) =>
  replay({ ...BASE_PARAMS, mode, ...extra }, 6000);

describe("backpressure simulation", () => {
  it("lets an unbounded buffer grow by the difference of the rates", () => {
    const sim = run("unbounded");
    expect(sim.counters).toMatchObject({ produced: 600, consumed: 299, maxBuffer: 300 });
    expect(sim.buffer.length).toBe(300);
    expect(sim.lastWaitMs).toBe(3000);
  });

  it("holds the buffer at highWaterMark and slows the producer to the consumer's rate", () => {
    const sim = run("block");
    expect(sim.counters.maxBuffer).toBe(8);
    expect(sim.counters.dropped).toBe(0);
    expect(sim.rate("produced")).toBe(50);
    expect(sim.rate("consumed")).toBe(50);
  });

  it("drops what a source that can't wait sends into a full buffer", () => {
    const sim = run("drop");
    expect(sim.counters).toMatchObject({ produced: 600, dropped: 292, maxBuffer: 8 });
    expect(sim.rate("dropped")).toBe(50);
  });

  it("never has more than window items in flight or buffered under request(n)", () => {
    const sim = new BackpressureSimulation({ ...BASE_PARAMS, mode: "credit" });
    for (let t = 0; t < 600; t += 1) {
      sim.advance(10);
      const held = sim.inFlight + sim.buffer.length + (sim.working ? 1 : 0);
      expect(held).toBeLessThanOrEqual(BASE_PARAMS.window);
    }
    expect(sim.counters.maxBuffer).toBe(4);
    expect(sim.rate("consumed")).toBe(50);
  });

  it("caps throughput at window per round trip when the window is small", () => {
    const sim = run("credit", { window: 2 });
    expect(sim.creditCeiling).toBe(20);
    expect(sim.rate("consumed")).toBe(17);
    expect(sim.idlePercent).toBe(67);
  });

  it("replays the same run for the same params", () => {
    expect(run("credit").counters).toEqual(run("credit").counters);
  });
});
