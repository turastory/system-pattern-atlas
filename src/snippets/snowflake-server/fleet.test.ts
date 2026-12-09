import { describe, expect, it } from "vitest";

import {
  BASE,
  createRng,
  drift,
  driftMask,
  events,
  flatten,
  RECIPE_KEYS,
  run,
  STRATEGIES,
} from "@/snippets/snowflake-server/fleet";

const last = (strategy: (typeof STRATEGIES)[number]) => run(BASE, strategy).frames.at(-1)!;

describe("snowflake-server fleet", () => {
  it("replays the same run for the same seed and gives every strategy the same events", () => {
    for (const s of STRATEGIES) expect(run(BASE, s)).toEqual(run(BASE, s));
    expect(events(BASE)).toEqual(events(BASE));
    expect(createRng(1)()).toBe(createRng(1)());
  });

  it("drifts least where nobody changes a running server", () => {
    const cells = STRATEGIES.map((s) => last(s).cells);
    expect(cells).toEqual(cells.toSorted((a, b) => b - a));
    expect(last("hand").distinct).toBe(BASE.servers);
    expect([last("immutable").distinct, last("immutable").drifted]).toEqual([1, 0]);
  });

  it("leaves only keys outside the recipe after the recipe is re-applied", () => {
    const recipe = (1 << RECIPE_KEYS) - 1;
    for (const mask of last("sync").masks) expect(mask & recipe).toBe(0);
    expect(last("sync").cells).toBeGreaterThan(0);
  });

  it("rebuilds by hand in one step per recorded change, otherwise in one build", () => {
    const hand = run(BASE, "hand");
    expect(hand.rebuild).toMatchObject({ steps: hand.planned, isAutomated: false });
    expect(run(BASE, "immutable").rebuild.differs.every((n) => n === 0)).toBe(true);
    expect(run(BASE, "phoenix").rebuilt).toBe((BASE.servers * BASE.events) / BASE.rebuildEvery);
  });

  it("marks the keys that differ", () => {
    expect(driftMask([0, 1, 2], [0, 5, 2])).toBe(0b010);
  });
});

describe("drift check", () => {
  it("flattens nested objects and lists to dotted paths", () => {
    expect(flatten({ a: { b: [1, { c: 2 }] } })).toEqual({ "a.b.0": 1, "a.b.1.c": 2 });
  });

  it("separates changed fields, missing fields and fields outside the declared file", () => {
    const d = drift({ spec: { replicas: 6, paused: false } }, { spec: { replicas: 7, x: 1 } });
    expect(d.changed).toEqual([{ path: "spec.replicas", declared: 6, live: 7 }]);
    expect(d.missing).toEqual(["spec.paused"]);
    expect(d.outside).toEqual(["spec.x"]);
  });
});
