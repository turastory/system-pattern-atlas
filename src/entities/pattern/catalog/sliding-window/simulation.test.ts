import { describe, expect, it } from "vitest";

import {
  BURST,
  BURST_SCHEDULE,
  EDGE_SCHEDULE,
  replay,
  SUB_WINDOWS,
  THUMBNAIL_SCENARIO,
  WINDOW,
} from "@/entities/pattern/catalog/sliding-window/simulation";
import { countedSpans, countText, Replay } from "@/entities/pattern/catalog/sliding-window/stage";

const run = (schedule = BURST_SCHEDULE) =>
  replay({ window: WINDOW, subWindows: SUB_WINDOWS, schedule }, 3000);

describe("sliding window simulation", () => {
  it("sends 25 requests in the burst run, 20 of them in the burst", () => {
    const sim = run();
    expect(sim.arrivals.length).toBe(25);
    expect(sim.tally("log", BURST.fromMs, BURST.toMs).sent).toBe(20);
  });

  it("thumbnail: the fixed window lets 18 of the burst through, 19 within 1 s; the log 9 and 10", () => {
    const sim = replay(THUMBNAIL_SCENARIO.base, THUMBNAIL_SCENARIO.runMs);
    expect(sim.tally("fixed", BURST.fromMs, BURST.toMs).allowed).toBe(18);
    expect(sim.peak("fixed")).toBe(19);
    expect(sim.tally("log", BURST.fromMs, BURST.toMs).allowed).toBe(9);
    expect(sim.peak("log")).toBe(10);
  });

  it("the counter lets 10 of the burst through and 11 within 1 s", () => {
    const sim = run();
    expect(sim.tally("counter", BURST.fromMs, BURST.toMs).allowed).toBe(10);
    expect(sim.peak("counter")).toBe(11);
  });

  it("edge run: the counter over-admits after a burst at the end of a window, the sub-window counter doesn't", () => {
    const sim = run(EDGE_SCHEDULE);
    expect(sim.peak("log")).toBe(10);
    expect(sim.peak("counter")).toBe(17);
    expect(sim.peak("sub")).toBe(10);
    expect(sim.peak("fixed")).toBe(20);
    expect(sim.tally("log", 1000, 2000).allowed).toBe(4);
    expect(sim.tally("sub", 1000, 2000).allowed).toBe(2);
  });

  it("shades what each limiter counts", () => {
    const sim = replay(THUMBNAIL_SCENARIO.base, 2300);
    expect(countedSpans(sim, "fixed")).toEqual([{ from: 2000, to: 2300, weight: 1 }]);
    expect(countedSpans(sim, "log")).toEqual([{ from: 1300, to: 2300, weight: 1 }]);
    const counter = countedSpans(sim, "counter");
    expect(counter[0]).toMatchObject({ from: 1000, to: 2000 });
    expect(counter[0]?.weight).toBeCloseTo(0.7);
    expect(countedSpans(sim, "sub")).toEqual([{ from: 1300, to: 2300, weight: 1 }]);
    expect(countText(sim, "log")).toBe("10/10");
  });

  it("replays forward and starts over for an earlier time", () => {
    const replayer = new Replay(THUMBNAIL_SCENARIO.base, THUMBNAIL_SCENARIO.runMs);
    expect(replayer.at(2300).arrivals.length).toBe(
      replay(THUMBNAIL_SCENARIO.base, 2300).arrivals.length,
    );
    expect(replayer.at(500).now).toBe(500);
    expect(replayer.at(9999).now).toBe(3000);
  });
});
