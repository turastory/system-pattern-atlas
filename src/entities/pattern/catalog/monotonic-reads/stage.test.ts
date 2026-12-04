import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/monotonic-reads/recordedRuns";
import { runOf } from "@/entities/pattern/catalog/monotonic-reads/simulation";
import {
  plotX,
  plotY,
  readSteps,
  readTone,
  waitBars,
  writeSteps,
} from "@/entities/pattern/catalog/monotonic-reads/stage";

const row = { x: 0, w: 350, base: 80, step: 10, spanMs: 3_500 };

describe("monotonic reads stage helpers", () => {
  it("maps time and value onto the plot", () => {
    expect(plotX(row, 1_750)).toBe(175);
    expect(plotX(row, 9_000)).toBe(350);
    expect(plotY(row, 8)).toBe(0);
  });

  it("draws the primary staircase up to its last committed value", () => {
    const run = runOf(RECORDED, "round-robin");
    expect(writeSteps(run, row, 3_500).at(-1)).toEqual([350, plotY(row, 8)]);
  });

  it("draws the reader's staircase down where it went back", () => {
    const run = runOf(RECORDED, "round-robin");
    const ys = readSteps(run, row, 700).map((point) => point[1]);
    expect(ys).toEqual([plotY(row, 1), plotY(row, 1), plotY(row, 0), plotY(row, 0)]);
    expect(readTone(run.reads[1]!)).toBe("fail");
    expect(readTone(run.reads[0]!)).toBe("on");
  });

  it("draws one wait bar for the read that waited for the floor", () => {
    const run = runOf(RECORDED, "lsn-floor-failover");
    expect(waitBars(run, 3_500)).toEqual([
      { n: 5, from: run.reads[4]!.at, to: run.reads[4]!.doneAt },
    ]);
    expect(waitBars(runOf(RECORDED, "sticky-failover"), 3_500)).toEqual([]);
  });
});
