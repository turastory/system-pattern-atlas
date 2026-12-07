import { describe, expect, it } from "vitest";

import { SCENES, simulate } from "@/entities/pattern/catalog/strangler-fig/simulation";
import {
  legsOf,
  momentAt,
  packetsAt,
  stepMsOf,
} from "@/entities/pattern/catalog/strangler-fig/stage";

describe("strangler-fig stage timing", () => {
  it("plays every scene in 3 to 9 s with the hold", () => {
    for (const scenario of Object.values(SCENES)) {
      const run = simulate(scenario);
      const length = run.served.length * stepMsOf(run) + 1800;
      expect(length).toBeGreaterThanOrEqual(3000);
      expect(length).toBeLessThanOrEqual(9000);
    }
  });

  it("ends with every request done", () => {
    const run = simulate(SCENES.facade);
    expect(momentAt(run, 0)).toEqual({ done: 0, current: { step: 0, t: 0 } });
    expect(momentAt(run, run.served.length * stepMsOf(run))).toEqual({
      done: run.served.length,
      current: null,
    });
  });
});

describe("strangler-fig packet legs", () => {
  const anchors = {
    clientOut: [1, 0],
    facadeIn: [2, 0],
    facadeOut: [3, 0],
    legacy: [4, -1],
    modern: [4, 1],
  } as const;

  it("goes through the facade, or straight to the new system without one", () => {
    const facade = simulate(SCENES.facade);
    const [first] = facade.served;
    const bigbang = simulate(SCENES.bigbang);
    const [direct] = bigbang.served;
    if (!first || !direct) throw new Error("missing requests");
    expect(legsOf(facade, first, anchors)).toEqual([
      [[anchors.clientOut, anchors.facadeIn]],
      [[anchors.facadeOut, anchors.legacy]],
    ]);
    expect(legsOf(bigbang, direct, anchors)).toEqual([[[anchors.clientOut, anchors.modern]]]);
  });

  it("sends a shadowed read's copy alongside the last leg", () => {
    const shadow = simulate(SCENES.shadow);
    const [read] = shadow.served;
    if (!read) throw new Error("missing request");
    const slots = legsOf(shadow, read, anchors);
    expect(packetsAt(slots, 0.9).map(({ leg }) => leg[1])).toEqual([
      anchors.legacy,
      anchors.modern,
    ]);
  });
});
