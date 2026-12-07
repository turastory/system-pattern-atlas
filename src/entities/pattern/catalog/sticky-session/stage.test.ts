import { describe, expect, it } from "vitest";

import { SCENES, simulate } from "@/entities/pattern/catalog/sticky-session/simulation";
import { momentAt, paceOf, playMs } from "@/entities/pattern/catalog/sticky-session/stage";

describe("sticky-session stage timing", () => {
  it("plays every scene in 3 to 9 s with the hold", () => {
    for (const scenario of Object.values(SCENES)) {
      const run = simulate(scenario);
      const length = playMs(run, paceOf(run)) + 1800;
      expect(length).toBeGreaterThanOrEqual(3000);
      expect(length).toBeLessThanOrEqual(9000);
    }
  });

  it("pauses at the event and then carries on with round 2", () => {
    const run = simulate(SCENES.remove);
    const pace = paceOf(run);
    const event = (run.eventAt ?? 0) * pace.stepMs;
    expect(momentAt(run, pace, event - 1).afterEvent).toBe(false);
    expect(momentAt(run, pace, event + 10)).toEqual({
      done: run.eventAt,
      current: null,
      afterEvent: true,
    });
    const resumed = momentAt(run, pace, event + pace.pauseMs + 1);
    expect(resumed.current?.index).toBe(run.eventAt);
    expect(momentAt(run, pace, playMs(run, pace)).done).toBe(run.steps.length);
  });
});
