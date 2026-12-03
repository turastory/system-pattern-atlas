import { describe, expect, it } from "vitest";

import { BASE_PARAMS, replay } from "@/entities/pattern/catalog/hedged-requests/simulation";
import {
  copyMarks,
  latencyBars,
  replicaState,
} from "@/entities/pattern/catalog/hedged-requests/stage";

describe("hedged requests stage", () => {
  it("marks first sends grey and hedges blue, lined up at their replica", () => {
    const sim = replay(BASE_PARAMS, 1300);
    const marks = copyMarks(sim);
    expect(marks.some((mark) => mark.tone === "probe")).toBe(true);
    const waitingOnB = marks.filter((mark) => mark.replica === "B" && mark.phase === "wait");
    expect(waitingOnB.map((mark) => mark.slot)).toEqual(waitingOnB.map((_, index) => index));
  });

  it("draws a read still waiting as an open bar and a read a hedge answered in blue", () => {
    const sim = replay(BASE_PARAMS, 2800);
    const bars = latencyBars(sim);
    expect(bars.filter((bar) => !bar.done).every((bar) => bar.tone === "idle")).toBe(true);
    expect(bars.filter((bar) => bar.tone === "probe").every((bar) => bar.hedged)).toBe(true);
  });

  it("names a paused replica and a slowed one", () => {
    expect(replicaState(replay(BASE_PARAMS, 1000), "B")).toBe("paused");
    const slow = replay(
      { ...BASE_PARAMS, pauses: [], slowdowns: [{ fromMs: 0, toMs: 500, factor: 4 }] },
      100,
    );
    expect(replicaState(slow, "A")).toBe("slow");
  });
});
