import { describe, expect, it } from "vitest";

import {
  consistent,
  om1Run,
  outcomeOf,
  shownAt,
  signedRun,
  type SceneId,
} from "@/entities/pattern/catalog/byzantine-generals/simulation";

describe("byzantine-generals scenes", () => {
  it("lets lieutenant 2 talk lieutenant 1 into retreat with three generals", () => {
    const run = om1Run(3, 2);
    expect(run.sent).toHaveLength(4);
    expect(run.sent.at(-1)).toMatchObject({ from: 2, to: 1, order: "retreat", lie: true });
    expect(run.obeys.get(1)).toBe("retreat");
    expect(consistent(run)).toBe(false);
  });

  it("outvotes the liar with four generals", () => {
    const run = om1Run(4, 3);
    expect(run.sent).toHaveLength(9);
    expect([run.obeys.get(1), run.obeys.get(2)]).toEqual(["attack", "attack"]);
  });

  it("keeps signed orders consistent under a lying commander", () => {
    const run = signedRun();
    expect([run.obeys.get(1), run.obeys.get(2)]).toEqual(["retreat", "retreat"]);
  });

  it("shows round 1, then round 2", () => {
    const run = om1Run(4, 3);
    expect(shownAt(run, 0)).toBe(0);
    expect(shownAt(run, 0.3)).toBe(3);
    expect(shownAt(run, 0.9)).toBe(9);
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["three", "rules", "four", "messages", "signed", "comet"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
