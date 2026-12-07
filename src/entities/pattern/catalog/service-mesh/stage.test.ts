import { describe, expect, it } from "vitest";

import { SCENES, simulate } from "@/entities/pattern/catalog/service-mesh/simulation";
import {
  attemptsDone,
  momentAt,
  stepMsOf,
  stepsOf,
} from "@/entities/pattern/catalog/service-mesh/stage";

describe("service-mesh stage timing", () => {
  it("plays every scene in 3 to 9 s with the hold", () => {
    for (const scenario of Object.values(SCENES)) {
      const run = simulate(scenario);
      const length = stepsOf(run) * stepMsOf(run) + 1800;
      expect(length).toBeGreaterThanOrEqual(3000);
      expect(length).toBeLessThanOrEqual(9000);
    }
  });

  it("plays the intruder first, then the attempts", () => {
    const run = simulate(SCENES.mtls);
    expect(stepsOf(run)).toBe(run.attempts.length + 1);
    expect(momentAt(run, 0).current?.step).toBe(0);
    expect(attemptsDone(run, 1)).toBe(0);
    const end = momentAt(run, stepsOf(run) * stepMsOf(run));
    expect(attemptsDone(run, end.done)).toBe(run.attempts.length);
  });
});
