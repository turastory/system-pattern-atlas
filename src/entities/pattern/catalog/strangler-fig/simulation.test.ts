import { describe, expect, it } from "vitest";

import {
  driftAt,
  onNew,
  outcomeOf,
  SCENES,
  simulate,
  subtotalOf,
  totalOf,
  wrongAnswers,
  type SceneId,
} from "@/entities/pattern/catalog/strangler-fig/simulation";

describe("strangler-fig model", () => {
  it("pins the golden numbers of every scene", () => {
    const got = Object.fromEntries(
      (Object.keys(SCENES) as SceneId[]).map((id) => {
        const run = simulate(SCENES[id]);
        return [
          id,
          {
            served: run.served.length,
            onNew: onNew(run),
            wrong: wrongAnswers(run),
            drift: driftAt(run),
          },
        ];
      }),
    );
    expect(got).toEqual({
      bigbang: { served: 10, onNew: 10, wrong: 2, drift: 2 },
      facade: { served: 20, onNew: 4, wrong: 0, drift: 0 },
      shadow: { served: 8, onNew: 0, wrong: 5, drift: 0 },
      writes: { served: 21, onNew: 18, wrong: 1, drift: 4 },
      rollback: { served: 20, onNew: 16, wrong: 0, drift: 2 },
      done: { served: 10, onNew: 10, wrong: 0, drift: 0 },
    });
  });

  it("rounds the tax like the recorded runs' first example", () => {
    expect(subtotalOf(1)).toBe(1037);
    expect(totalOf(1037, true)).toBe(1141);
    expect(totalOf(1037, false)).toBe(1140);
  });

  it("ends every scene as its chapter says", () => {
    for (const id of Object.keys(SCENES) as SceneId[])
      expect(outcomeOf(id), id).not.toBe("unexpected");
  });
});
