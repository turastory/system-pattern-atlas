import { describe, expect, it } from "vitest";

import { experimentOf, frameAt, RUNS, THUMB } from "@/entities/pattern/catalog/game-day/simulation";

describe("game-day recorded experiments", () => {
  it("reads every run with its alert, actions and verdict", () => {
    expect(RUNS.map((run) => experimentOf(run).verdict)).toEqual([
      "pass",
      "fail",
      "aborted",
      "pass",
    ]);
    const kill = experimentOf("gd/kill");
    expect(kill.seconds).toBe(120);
    expect(kill.actions.map((action) => action.kind)).toEqual(["inject", "runbook"]);
    expect(kill.alertSpans.map((span) => span.state)).toEqual(["pending", "firing"]);
    expect(kill.withinS).toBe(60);
  });

  it("keeps the burst's alert pending to the end of the run", () => {
    const burst = experimentOf("gd/burst");
    expect(burst.alertSpans).toEqual([{ from: 26.952, to: 180, state: "pending" }]);
    expect(burst.detectS).toBeNull();
  });

  it("clips the alert spans and counts failures from the injection", () => {
    const rerun = experimentOf("gd/rerun");
    const early = frameAt(rerun, 50);
    expect(early.pending).toBe(true);
    expect(early.firing).toBe(false);
    expect(early.spans.every((span) => span.to <= 50)).toBe(true);
    const late = frameAt(rerun, 100);
    expect(late.firing).toBe(true);
    expect(late.last?.kind).toBe("firing");
    expect(frameAt(rerun, 19).failed).toBe(0);
    expect(frameAt(rerun, rerun.seconds).failed).toBe(rerun.failed);
  });

  it("loops the thumbnail over both burst runs in full", () => {
    const lastSecond = (THUMB.stillAtMs / 1000) * THUMB.secondsPerSecond;
    for (const run of THUMB.runs)
      expect(lastSecond).toBeGreaterThanOrEqual(experimentOf(run).seconds);
  });
});
