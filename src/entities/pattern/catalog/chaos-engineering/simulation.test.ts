import { describe, expect, it } from "vitest";

import { RUNS } from "@/entities/pattern/catalog/chaos-engineering/recordedRuns";
import {
  badInARow,
  checksAt,
  failedAt,
  outcomeOf,
  successPct,
  verdictOf,
  type SceneId,
} from "@/entities/pattern/catalog/chaos-engineering/simulation";

describe("chaos-engineering scenes", () => {
  it("gives every recorded run the verdict the lab printed", () => {
    for (const [name, run] of Object.entries(RUNS)) expect(verdictOf(run), name).toBe(run.verdict);
  });

  it("counts the monitor's bad checks up to the abort", () => {
    expect(badInARow()).toEqual([0, 1, 2, 3]);
    expect(checksAt(0)).toEqual({ done: 0, aborted: false });
    expect(checksAt(0.99)).toEqual({ done: 4, aborted: true });
  });

  it("rises to each run's recorded failures", () => {
    expect(failedAt(RUNS.blackholeBug5, 0)).toBe(0);
    expect(failedAt(RUNS.blackholeBug5, 1)).toBe(5668);
    expect(successPct(RUNS.blackholeBug5.control)).toBe(6);
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["steady", "disproved", "fixed", "radius", "abort", "workflow"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
